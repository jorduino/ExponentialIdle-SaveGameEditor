// The quick actions. Each one takes a loaded save, changes it, and returns a message.

/** These only spend what the player already has, so they don't mark a save as edited. */
const isOptimizer = action => action === optimizeStars || action === optimizeStudents;

const getValue = (save, key) => JSON.parse(save[key]);
const setValue = (save, key, value) => { save[key] = JSON.stringify(value); };

function addOfflineWeek(save) {
	const time = new Date(getValue(save, 'SessionSessionClosedTimeUtc'));
	time.setUTCDate(time.getUTCDate() - 7);
	setValue(save, 'SessionSessionClosedTimeUtc', time);
	return `Game will now calculate offline progress since ${time.toLocaleString()}.`;
}

/* ---------- Students ----------
 * Formulas from https://conicgames.github.io/exponentialidle/students.html by Niedzielan, Milla and AfuroZamurai.
 */

const THEORY_COSTS = [20, 5, 5, 5, 5, 5, 5, 5, 40];
const THEORY_MULTIPLIER_COST = 10; // per level of research 103, "income of all theories"
const PHI_RESEARCH_IDS = [0, 1, 2, 3, 4, 5];
const PHI_EXPONENT_ID = 101; // costs 2 per level, 6 levels
const PHI_MAX_LEVELS = [Infinity, Infinity, Infinity, 8, 8, 8];

/** Total cost of a phi research at a level: 1, 1, 2, 2, 3, 3... */
const phiResearchCost = level => Math.floor((level + 1) ** 2 / 4);

function studentBoosts(save) {
	const log = key => Math.max(0, bigLog10(getValue(save, key)) || 0);
	const logPlus = (logValue, n) => (logValue > 15 ? logValue : Math.log10(10 ** logValue + n)); // log10(x + n)
	const logF = bigLogLog10(getValue(save, 'FunctionValue'));
	const logDb = logPlus(logF * 0.8 - Math.log10(4e6), 10);
	const logDpsi = logPlus(Math.log10(2) * (logF / 25 - 1), 9.5);
	return [
		log('TimeDelta') + log('TimeDeltaMultiplier'),
		0.7 * logPlus(log('TimeValue'), 1),
		Math.log10(1 + totalStars(save)),
		Math.sqrt(logDb) / 10,
		logPlus(logF, 1) / 1300,
		(logDpsi / 225) * Math.sqrt(logDpsi),
	];
}

/** Finds the levels with the highest phi for a number of students. Exact, not greedy. */
function distributeStudents(boosts, students) {
	let best = { phi: -1 };
	// gains[s] is the best phi from spending at most s students on researches so far.
	let gains = new Array(students + 1).fill(0);
	const choices = boosts.map((boost, i) => {
		const chosen = new Array(students + 1).fill(0);
		const next = gains.map((_, s) => {
			let bestGain = -1;
			for (let level = 0; level <= PHI_MAX_LEVELS[i] && phiResearchCost(level) <= s; level++) {
				const gain = gains[s - phiResearchCost(level)] + level * boost;
				if (gain > bestGain) {
					bestGain = gain;
					chosen[s] = level;
				}
			}
			return bestGain;
		});
		gains = next;
		return chosen;
	});
	for (let exponentLevel = 0; exponentLevel <= 6 && exponentLevel * 2 <= students; exponentLevel++) {
		const phi = (1 + exponentLevel / 10) * gains[students - exponentLevel * 2];
		if (phi > best.phi) best = { phi, exponentLevel };
	}
	let left = students - best.exponentLevel * 2;
	const levels = [];
	for (let i = boosts.length - 1; i >= 0; i--) {
		levels[i] = choices[i][left];
		left -= phiResearchCost(levels[i]);
	}
	return { levels, exponentLevel: best.exponentLevel, phi: best.phi, used: students - left };
}

function optimizeStudents(save) {
	const logF = bigLogLog10(getValue(save, 'FunctionValue'));
	if (!(logF >= 1)) throw new UserError('Unable to calculate optimal students, f(t) too small. Must be greater than ee1');

	const theories = numberedKeys(save, 'Theory').filter(({ key }) => isTheoryUnlocked(getValue(save, key))).length;
	const reserved = THEORY_COSTS.slice(0, theories).reduce((total, cost) => total + cost, 0)
		+ getValue(save, 'ResearchBoughtLevel103') * THEORY_MULTIPLIER_COST;
	const available = Math.floor(bigToNumber(getValue(save, 'StudentsAmount'))) - reserved;
	if (available <= 0) {
		throw new UserError('No free students: all of them are used by theories and the theory income research.');
	}
	if (available > 5000) throw new UserError('Unable to calculate optimal students, there are too many of them.');

	const { levels, exponentLevel, used } = distributeStudents(studentBoosts(save), available);
	PHI_RESEARCH_IDS.forEach(id => setValue(save, `ResearchBoughtLevel${id}`, levels[id]));
	setValue(save, `ResearchBoughtLevel${PHI_EXPONENT_ID}`, exponentLevel);
	setValue(save, 'StudentsUsedAmount', makeBig(1, reserved + used, 0));
	return `Optimized ${used} students.`;
}

/* ---------- Stars ---------- */

// Stars rewarded by each achievement, from https://exponential-idle.fandom.com/wiki/Achievements and the game itself.
// The save only stores which achievements are unlocked. Achievements missing here count as 0 stars:
// 33-36 and 39 don't exist in the game.
const ACHIEVEMENT_STARS = {
	0: 1, 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1, 7: 1, 8: 5, 9: 2, 10: 3, 11: 4, 12: 2, 13: 3,
	14: 5, 15: 1, 16: 1, 17: 1, 18: 1, 19: 2, 20: 3, 21: 5, 22: 1, 23: 2, 24: 1, 25: 1, 26: 1, 27: 3,
	28: 1, 29: 3, 30: 5, 31: 1, 32: 1, 37: 1, 38: 2, 40: 1, 41: 1, 42: 2, 43: 1, 44: 1, 45: 2, 46: 3,
	47: 1, 48: 1, 49: 2, 50: 2, 51: 3, 52: 1, 53: 1, 54: 2, 55: 10, 56: 20, 57: 100, 58: 1, 59: 2, 60: 5,
	61: 8, 62: 10, 63: 10, 64: 10, 65: 10, 66: 10, 67: 10, 68: 10, 69: 5, 70: 10, 71: 10, 72: 50, 73: 500, 74: 30,
	75: 50, 76: 100, 77: 100, 78: 1, 79: 5, 80: 5, 81: 5, 82: 5, 83: 5, 84: 5, 85: 5, 86: 5, 87: 5, 88: 5,
	89: 5, 90: 1, 91: 5000, 92: 10000, 93: 250000, 94: 500000, 95: 1000000, 96: 5000, 97: 10000, 98: 25000, 99: 50000, 100: 100000, 101: 10000, 102: 10000,
	103: 10000, 104: 10000, 105: 100000, 106: 100000, 107: 100000, 108: 100000, 109: 100000, 110: 100000, 111: 100000, 112: 100000, 113: 5, 114: 1, 115: 3, 116: 6,
	117: 2, 118: 6, 119: 12, 120: 10, 121: 25, 122: 75, 123: 125,
	124: 1000000, 125: 1000000, 126: 1000000, 127: 1000000, // custom theories
};

function achievementStars(save) {
	return numberedKeys(save, 'AchievementUnlocked')
		.filter(({ key }) => getValue(save, key))
		.reduce((total, { id }) => total + (ACHIEVEMENT_STARS[id] ?? 0), 0);
}

function totalStars(save) {
	return ['StarsTapAmount2', 'StarsTickAmount2', 'StarsMinigameAmount2']
		.reduce((total, key) => total + bigToNumber(getValue(save, key)), achievementStars(save));
}

// What each level of the other things in the star shop costs, by the id in StarBonusLevel. Permanent levels (4001 and up) are in stars.js.
const STAR_SHOP_COSTS = {
	1000: level => 15 * (1 + level ** 2), // one more variable
	2000: () => 15, // buy all button
	2001: () => 200, // auto variables
	2002: () => 200, // auto upgrades
	2003: () => 500, // auto prestige
	2004: level => 500 + 750 * level, // automation rate
	2005: () => 100000, // auto supremacy
	3000: () => 50, // acceleration button
};

/** The stars in everything that Auto Stars leaves alone. */
function starShopCost(save) {
	return Object.entries(STAR_SHOP_COSTS).reduce((total, [id, cost]) => {
		const levels = save[`StarBonusLevel${id}`] ? getValue(save, `StarBonusLevel${id}`) : 0;
		return total + Array.from({ length: levels }, (_, level) => cost(level)).reduce((sum, price) => sum + price, 0);
	}, 0);
}

const unlockableVariables = save => numberedKeys(save, 'VariableIsAvailable').slice(4); // x, y, z and s are always available

async function optimizeStars(save) {
	if (!unlockableVariables(save).every(({ key }) => getValue(save, key))) {
		throw new UserError('Unable to calculate optimal stars, all variables must be unlocked');
	}
	const logF = bigLogLog10(getValue(save, 'FunctionValue'));
	if (!(logF >= 10)) throw new UserError('Unable to calculate optimal stars, f(t) too small. Must be greater than ee10');
	const shopCost = starShopCost(save);
	const available = Math.floor(totalStars(save) - bigToNumber(getValue(save, 'StarsPermanentUsedAmount2')) - shopCost);
	if (available <= 50) throw new UserError('Unable to calculate optimal stars, available stars too small. Must have more than 50 free');

	await new Promise(resolve => setTimeout(resolve, 50)); // let the page show that it is busy, because this can take a few seconds
	const { levels, used } = optimalPermanentLevels(logF, available, Math.min(24, getValue(save, 'UpgradeLevel3002')));
	levels.forEach((level, i) => {
		setValue(save, `VariableFreeLevel${i + 1}`, level);
		setValue(save, `StarBonusLevel${4001 + i}`, level);
	});
	setValue(save, 'StarsUsedAmount2', makeBig(1, shopCost + used, 0));
	return 'Updated all permanent variable levels.';
}
