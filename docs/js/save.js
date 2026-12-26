// A loaded save is a flat object of { key: JSON text }, exactly as the game stores it, for example
//   { "SaveVersion": "149", "FunctionValue": "{\"Sign\":1,\"Exponent\":5,\"Depth\":0}" }
// Edits replace only the value being edited, so anything this editor doesn't know about is kept as is.

const KNOWN_SAVE_VERSIONS = [120, 121, 123, 138, 143, 149];
const PURCHASE_KEYS = ['SessionRemoveAdsPurchased', 'SessionDonate1Purchased', 'SessionDonate2Purchased', 'SessionDonate3Purchased'];

/** An error whose message is meant to be shown to the user. */
class UserError extends Error {}

async function loadSave(encoded) {
	let save;
	try {
		save = JSON.parse(await decrypt(encoded));
	} catch (e) {
		console.debug(e);
	}
	if (typeof save?.SaveVersion !== 'string') {
		throw new UserError('Unable to read this save. Make sure you copied all of it.');
	}
	if (!PURCHASE_KEYS.some(key => save[key] === 'true')) {
		throw new UserError('Please support the creator and purchase the Permanent Ad Reward or one of the Donation options to use this app.');
	}
	return save;
}

/** Edited saves are flagged, so the game can keep its leaderboard fair. A flag that is already set is never removed. */
function exportSave(save, isEdited) {
	const json = JSON.stringify(isEdited ? { ...save, SessionEdited: 'true' } : save);
	return encrypt(json.replace(/[^\x00-\x7f]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')));
}

/* ---------- Big numbers ----------
 * Depth 0 is the plain value, depth 1 is 10^(Exponent + 6), depth 2 is 10^10^(Exponent + 6), and so on.
 */

function makeBig(sign, exponent, depth) {
	while (depth > 0 && exponent < 0) {
		exponent = 10 ** (exponent + 6);
		depth--;
		if (depth > 0) exponent -= 6;
	}
	while (exponent >= 1e6 && isFinite(exponent)) {
		exponent = Math.log10(depth > 0 ? exponent + 6 : exponent) - 6;
		depth++;
	}
	if (!isFinite(exponent)) return null;
	const isZero = depth === 0 && exponent === 0;
	return { Sign: isZero ? 0 : sign, Exponent: exponent, Depth: depth };
}

/** Accepts 123.4, 1.5e300, ee13758.5, eee12... Returns null if the text isn't a number. */
function parseBig(text) {
	const match = /^([+-]?)(\d+\.?\d*|\.\d+)?(?:(e+)([+-]?(?:\d+\.?\d*|\.\d+)))?$/i.exec(text.trim());
	if (!match || (match[2] === undefined && !match[3])) return null;
	const sign = match[1] === '-' ? -1 : 1;
	const mantissa = match[2] === undefined ? 1 : parseFloat(match[2]);
	if (!match[3]) return makeBig(sign, mantissa, 0);
	const power = parseFloat(match[4]);
	if (match[3].length > 1) return mantissa === 1 ? makeBig(sign, power - 6, match[3].length) : null;
	if (mantissa === 0) return makeBig(0, 0, 0);
	const log = power + Math.log10(mantissa);
	return log < 6 ? makeBig(sign, mantissa * 10 ** power, 0) : makeBig(sign, log - 6, 1);
}

function formatBig({ Sign, Exponent, Depth }, decimals = 4) {
	const sign = Sign < 0 ? '-' : '';
	const short = n => {
		if (Number.isInteger(n)) return String(n);
		return n < 10 ** -decimals ? n.toExponential(decimals) : n.toFixed(decimals);
	};
	if (Depth === 0) return sign + short(Exponent);
	if (Depth > 1) return sign + 'e'.repeat(Depth) + short(Exponent + 6);
	let power = Math.floor(Exponent + 6);
	let mantissa = (10 ** (Exponent + 6 - power)).toFixed(decimals);
	if (parseFloat(mantissa) >= 10) {
		mantissa = (1).toFixed(decimals);
		power++;
	}
	return `${sign}${mantissa}e${power}`;
}

const isBig = value => value !== null && typeof value === 'object' && 'Sign' in value && 'Exponent' in value && 'Depth' in value;
const bigToNumber = b => b.Sign * (b.Depth === 0 ? b.Exponent : b.Depth === 1 ? 10 ** (b.Exponent + 6) : Infinity);
/** log10 of a positive big number. */
const bigLog10 = b => (b.Depth === 0 ? Math.log10(b.Exponent) : b.Depth === 1 ? b.Exponent + 6 : b.Depth === 2 ? 10 ** (b.Exponent + 6) : Infinity);
/** log10(log10()) of a big number: the number after the "ee". */
const bigLogLog10 = b => (b.Depth === 2 ? b.Exponent + 6 : b.Depth > 2 ? Infinity : Math.log10(bigLog10(b)));

/* ---------- Value types ---------- */

const ISO_DATE = /^\d{4}-[01]\d-[0-3]\dT[0-2]\d:[0-5]\d:[0-5]\d(\.\d+)?([+-][0-2]\d:[0-5]\d|Z)$/;

/** Works out which kind of input a piece of JSON text needs. */
function describeValue(text) {
	const value = JSON.parse(text);
	if (value === null) return { kind: 'null', value };
	if (Array.isArray(value)) return { kind: 'array', value };
	if (isBig(value)) return { kind: 'big', value };
	if (typeof value === 'string' && ISO_DATE.test(value)) return { kind: 'date', value };
	return { kind: typeof value, value };
}

// Items inside an object are either plain JSON values or, again, JSON text in a string.
function isJsonText(value) {
	if (typeof value !== 'string') return false;
	try {
		JSON.parse(value);
		return true;
	} catch {
		return false;
	}
}
const childText = child => (isJsonText(child) ? child : JSON.stringify(child));
const childFromText = (oldChild, text) => (isJsonText(oldChild) ? text : JSON.parse(text));

/* ---------- Theories ----------
 * A theory is stored as "L1;C6.79e109|;U0 264 1|1 79 1|;P0 1|;I0 3|;Y;T1.00e209;A0;M6;B1.00e209;S...;O1|1;"
 * L unlocked, C currencies, U upgrades, P permanent upgrades, I milestone upgrades, M milestones,
 * B last publication, S state. Sections that aren't edited are kept untouched.
 */

const theorySection = (theory, id) => theory.split(';').find(part => part[0] === id)?.slice(1);

function withTheorySection(theory, id, data) {
	return theory.split(';').map(part => (part[0] === id ? id + data : part)).join(';');
}

/** Lists like "0 264 1|1 79 1|" become [['0', '264', '1'], ['1', '79', '1']]. */
const theoryList = (theory, id) => (theorySection(theory, id) ?? '').split('|').filter(Boolean).map(item => item.split(' '));

function withTheoryListItem(theory, id, index, field, value) {
	const items = theorySection(theory, id).split('|');
	const fields = items[index].split(' ');
	fields[field] = value;
	items[index] = fields.join(' ');
	return withTheorySection(theory, id, items.join('|'));
}

const isTheoryUnlocked = theory => theorySection(theory, 'L') === '1';

/* ---------- Grouping keys for display ---------- */

const KEY_GROUPS = [
	'Achievements', 'Achievement', 'Automation', 'BuyAmounts', 'Function', 'Minigames', 'Options', 'PrestigeCurrency', 'Prestige',
	'Researches', 'Research', 'Rewards', 'SdkConnection', 'Session', 'StarBonus', 'Stars', 'Statistics', 'Story', 'Students',
	'Theories', 'Theory', 'Time', 'Upgrade', 'Variable',
];

/** Returns [[group, [key, ...]], ...]. A key without a known group is its own group. */
function groupKeys(keys) {
	const groups = new Map();
	for (const key of keys) {
		const group = KEY_GROUPS.find(name => key.startsWith(name) && key !== name) ?? key;
		if (!groups.has(group)) groups.set(group, []);
		groups.get(group).push(key);
	}
	return [...groups];
}

/** "SessionClosedTimeUtc" becomes "Session Closed Time UTC". */
function keyToWords(key) {
	return key.split(/([A-Z][a-z]+)/).filter(Boolean).map(word => (/^(ids?|utc|ui|dt)$/i.test(word) ? word.toUpperCase() : word)).join(' ');
}

/** The numbered keys starting with prefix, in numeric order: [{ key, id }, ...]. */
function numberedKeys(save, prefix) {
	return Object.keys(save)
		.filter(key => key.startsWith(prefix) && /^\d+$/.test(key.slice(prefix.length)))
		.map(key => ({ key, id: Number(key.slice(prefix.length)) }))
		.sort((a, b) => a.id - b.id);
}
