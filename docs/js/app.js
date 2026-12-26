const VERSION = '2.3.0';
const { createApp, reactive, watch } = Vue;

const VARIABLE_SYMBOLS = ['x', 'y', 'z', 's', 'u', 'v', 'w', 'α', 'β', 'γ', 'δ', 'ε', 'ζ', 'η', 'θ', 'ι', 'κ', 'λ', 'ν', 'ξ'];

const onOff = enabled => (enabled ? 1 : 0);
// Each of these settings has a matching star bonus level that has to change with it.
const STAR_BONUSES = [
	{ key: 'AutomationBuyAllButton', text: 'StarBonusBuyAll', id: 2000, level: onOff },
	{ key: 'AutomationVariablesEnable', text: 'StarBonusAutoVar', id: 2001, level: onOff },
	{ key: 'AutomationUpgradesEnable', text: 'StarBonusAutoUp', id: 2002, level: onOff },
	{ key: 'AutomationPrestigeEnable', text: 'StarBonusAutoPrest', id: 2003, level: onOff },
	{ key: 'AutomationSupremacyEnable', text: 'StarBonusAutoSup', id: 2005, level: onOff },
	{
		key: 'AutomationRate', text: 'StarBonusAutoRate', titleArg: '2x', id: 2004, help: '. Length of time in milliseconds between upgrades.',
		level: ms => (ms <= 625 ? 3 : ms <= 1250 ? 2 : ms <= 2500 ? 1 : 0),
	},
	{ key: 'TimeAccelerationEnabled', text: 'StarBonusAccButton', id: 3000, level: onOff },
];

const THEORY_NAMES = [
	'RecurrenceRelations', 'DifferentialCalculus', 'LinearAlgebra', 'Polynomials', 'LogisticFunction',
	'IntegralCalculus', 'NumericalMethods', 'ChaosTheory', 'ConvergenceTest',
];

const theoryName = id => (THEORY_NAMES[id] ? t(`Theory${THEORY_NAMES[id]}Name`) : t('StudentsResearchTheoriesTitle', id + 1));

/* ---------- Translations ---------- */

function defaultLanguage() {
	const wanted = [localStorage.getItem('lang'), ...navigator.languages.flatMap(lang => [lang, lang.toLowerCase(), lang.split('-')[0]])];
	return wanted.find(lang => Object.hasOwn(TRANSLATIONS, lang ?? '')) ?? 'en';
}

const i18n = reactive({ language: defaultLanguage() });
watch(() => i18n.language, language => localStorage.setItem('lang', language));

const findText = key => TRANSLATIONS[i18n.language][key] ?? TRANSLATIONS.en[key];

/** Returns a translated text, with {0}, {1}... replaced by the arguments. */
function t(key, ...args) {
	return (findText(key) ?? key).replace(/{(\d+).*?}/g, (match, i) => args[i] ?? match);
}

/* ---------- Messages ---------- */

const toasts = reactive([]);
let lastToastId = 0;

function closeToast(id) {
	const index = toasts.findIndex(toast => toast.id === id);
	if (index >= 0) toasts.splice(index, 1);
}

function showToast(message, color = 'info') {
	const id = ++lastToastId;
	// A new message replaces the previous one, so that they don't cover the page. Warnings stay until they time out.
	const kept = toasts.filter(toast => toast.color === 'warning' && toast.message !== message);
	toasts.splice(0, toasts.length, ...kept, { id, message, color });
	setTimeout(closeToast, 10_000, id);
}

function showError(error) {
	console.error(error);
	showToast(error instanceof UserError ? error.message : `Something went wrong: ${error.message}`, 'danger');
}

/* ---------- Clipboard ----------
 * Just try it and handle the failure. Asking for permission first fails on iPhones, which don't know that question.
 */

async function readClipboard() {
	let text;
	try {
		text = await navigator.clipboard.readText();
	} catch (e) {
		console.debug(e);
		throw new UserError('Your browser did not allow reading the clipboard. Paste your save into the text box instead.');
	}
	if (!text.trim()) throw new UserError('No save data found in clipboard');
	return text;
}

async function writeClipboard(text) {
	try {
		await navigator.clipboard.writeText(text);
		return true;
	} catch (e) {
		console.debug(e);
		return false;
	}
}

/* ---------- Components ---------- */

const app = createApp({
	template: '#app-template',
	data: () => ({ version: VERSION, i18n, toasts, menuOpen: false, page: '' }),
	created() {
		const showPage = () => {
			this.page = { '#/faq': 'faq-page', '#/acknowledgments': 'acknowledgments-page' }[location.hash] ?? 'editor-page';
		};
		showPage();
		addEventListener('hashchange', showPage);
	},
	methods: { closeToast },
});

app.component('icon', {
	props: { name: String },
	template: '<svg class="icon" aria-hidden="true"><use :href="\'#\' + name"></use></svg>',
});

app.component('card', {
	template: '#card-template',
	data: () => ({ open: false, opened: false }),
	methods: {
		toggle() {
			this.open = !this.open;
			this.opened = true;
		},
	},
});

let lastInputId = 0;

app.component('value-input', {
	template: '#value-input-template',
	inject: ['editor'],
	props: { text: String }, // JSON text
	emits: ['update:text'],
	data: () => ({ id: `input-${++lastInputId}`, draft: '', invalid: false }),
	computed: {
		description() { return describeValue(this.text); },
		kind() { return this.description.kind; },
		value() { return this.description.value; },
	},
	watch: {
		text: { immediate: true, handler() { this.resetDraft(); } },
		'editor.restores'() { this.resetDraft(); },
	},
	methods: {
		childText,
		resetDraft() {
			this.invalid = false;
			if (this.kind === 'big') this.draft = formatBig(this.value);
			else if (this.kind === 'date') this.draft = new Date(this.value).toISOString().slice(0, -1);
			else this.draft = String(this.value);
		},
		parseDraft() {
			const draft = this.draft.trim();
			if (this.kind === 'string') return draft;
			if (!draft) return null;
			if (this.kind === 'big') return parseBig(draft);
			const value = this.kind === 'date' ? new Date(`${draft}Z`) : Number(draft);
			return Number.isFinite(value.valueOf()) ? value : null;
		},
		commit() {
			const value = this.parseDraft();
			this.invalid = value === null;
			if (this.invalid) return;
			this.emitValue(value);
			this.$nextTick(this.resetDraft); // show the value the way it was understood
		},
		emitValue(value) { this.$emit('update:text', JSON.stringify(value)); },
		setChild(key, text) {
			const copy = Array.isArray(this.value) ? [...this.value] : { ...this.value };
			copy[key] = childFromText(copy[key], text);
			this.emitValue(copy);
		},
		addItem() {
			const last = this.value.at(-1);
			this.emitValue([...this.value, last ?? '']);
		},
		removeItem(index) { this.emitValue(this.value.filter((_, i) => i !== index)); },
	},
});

/** A value-input for one key of the loaded save. */
app.component('field', {
	inject: ['editor'],
	props: { name: String, label: String, help: String },
	emits: ['change'],
	template: `
		<value-input v-if="editor.save[name] !== undefined" :text="editor.save[name]" @update:text="update">
			<template #label>{{ label }}</template>
			<template v-if="help" #help>{{ help }}</template>
		</value-input>`,
	methods: {
		update(text) {
			this.editor.save[this.name] = text;
			this.$emit('change', JSON.parse(text));
		},
	},
});

app.component('theory-card', {
	template: '#theory-card-template',
	props: { id: Number, theory: String },
	emits: ['update:theory'],
	computed: {
		name() { return theoryName(this.id); },
		lists() {
			const upgrades = t('MainPageUpgrades');
			return [
				{ id: 'U', label: upgrades },
				{ id: 'P', label: `${t('TheoryPanelPermanent')} ${upgrades}` },
				{ id: 'I', label: `${t('PublicationPopupMilestones')} ${upgrades}` },
			];
		},
	},
	methods: {
		theoryList, theorySection, isTheoryUnlocked,
		bigText: text => JSON.stringify(parseBig(text ?? '0') ?? makeBig(0, 0, 0)),
		bigFromText: text => formatBig(JSON.parse(text), 3),
		setSection(id, data) { this.$emit('update:theory', withTheorySection(this.theory, id, data)); },
		setItem(id, index, field, value) { this.$emit('update:theory', withTheoryListItem(this.theory, id, index, field, value)); },
	},
});

/* ---------- Theory simulation ---------- */

const bigText = log => formatBig(log < 6 ? makeBig(1, 10 ** log, 0) : makeBig(1, log - 6, 1), 2);
const shortNumber = n => (n < 1000 ? n.toFixed(2) : bigText(log10(n)));
const percent = part => `${Math.round(part * 100)}%`;

function duration(seconds) {
	if (seconds < 595) { // short enough for the seconds to matter
		const tens = Math.max(1, Math.round(seconds / 10));
		return [[Math.floor(tens / 6), 'min'], [tens % 6 * 10, 's']].filter(([amount]) => amount > 0).map(([amount, unit]) => `${amount} ${unit}`).join(' ');
	}
	const minutes = Math.round(seconds / 60);
	const parts = [[Math.floor(minutes / 1440), 'd'], [Math.floor(minutes / 60) % 24, 'h'], [minutes % 60, 'min']].filter(([amount]) => amount > 0);
	return parts.slice(0, 2).map(([amount, unit]) => `${amount} ${unit}`).join(' ');
}

const simulationResults = reactive({}); // kept when the card is gone, by simulationKey()
const simulationKey = ({ id, tau, extraBonus }) => `${id} ${tau} ${extraBonus}`;

app.component('theory-simulation', {
	template: '#theory-simulation-template',
	props: { inputs: Array }, // see simulationInputs()
	data: () => ({ isActive: false, openId: null, round: 0 }),
	computed: {
		rows() {
			const rows = this.inputs.map(input => {
				const result = simulationResults[simulationKey(input)];
				return { ...input, name: theoryName(input.id), isDone: result !== undefined, shown: (this.isActive && result?.active) || result?.idle };
			});
			return rows.sort((a, b) => (b.shown?.run.rate ?? -1) - (a.shown?.run.rate ?? -1) || a.id - b.id);
		},
	},
	watch: {
		inputs: { immediate: true, handler(now, before) { if (JSON.stringify(now) !== JSON.stringify(before)) this.simulate(); } },
	},
	unmounted() { this.round++; },
	methods: {
		bigText, shortNumber, percent, duration,
		async simulate() {
			const round = ++this.round;
			for (const input of this.inputs) {
				const key = simulationKey(input);
				if (simulationResults[key] !== undefined) continue;
				const result = await finishSlowly(simulateTheory(input), () => this.round === round);
				if (result === undefined) return; // another save, or the card is gone
				simulationResults[key] = Object.freeze(result);
			}
		},
		/** What the opened row says. */
		details({ id, tau, shown: { plan, run } }) {
			const theory = THEORIES[id];
			const { off, late, hand, cycle } = plan;
			const available = availableUpgrades(theory, plan.milestones);
			const names = isWanted => available.filter(isWanted).map(i => theory.upgrades[i].name).join(', ');
			const isByHand = i => hand && theory.upgrades[i].isSlow;
			const milestoneTexts = levels => theory.milestones.map(({ text }, i) => (levels[i] ? `${levels[i]} × ${text}` : '')).filter(Boolean);
			return {
				milestones: milestoneTexts(plan.milestones),
				cycle: cycle?.map(({ seconds, milestones }) => ({ seconds, milestones: milestoneTexts(milestones) })),
				hand,
				auto: names(i => !off.has(i) && !isByHand(i)),
				byHand: names(i => !off.has(i) && isByHand(i)),
				off: names(i => off.has(i)),
				late: late && {
					from: late.from, tau: bigText(late.from === 1 ? tau : tauAt({ theory, tau }, late.from)),
					off: names(i => late.off.has(i) && !off.has(i)), on: names(i => off.has(i) && !late.off.has(i)),
				},
				maximum: id === 4 && (plan.milestones[1] ? `c₂ × c₃${['', '^1.05', '^1.1'][plan.milestones[2]]}` : 'c₂'),
				near: bigText(Math.max(0, tau - NEAR)),
				isNewMilestone: !cycle && milestonesAt(theory, run.tau) > milestonesAt(theory, tau),
				stopAt: run.stopAt,
				tau: bigText(run.tau),
			};
		},
	},
});

app.component('editor-page', {
	template: '#editor-page-template',
	provide() { return { editor: this }; },
	data: () => ({
		encoded: '', // the text in the box
		save: null, // the loaded save, see save.js
		busy: false,
		original: null, // the save as it was loaded: { encoded, json }
		unedited: '', // JSON of the loaded save with only optimizers applied; anything else counts as edited
		restores: 0, // counts restores, so that inputs know when to drop what was typed
		exported: '', // the loaded save as it is in the text box, to notice later edits
		showImportHelp: false,
		showQuickHelp: false,
	}),
	computed: {
		/** When the save was made. Unlike the closing time, this isn't changed by "+1 Offline Week". */
		saveTime() {
			const time = new Date(this.save.LastTimeUtc ? getValue(this.save, 'LastTimeUtc') : NaN);
			return isNaN(time) ? 'unknown date' : time.toLocaleString(i18n.language, { dateStyle: 'medium', timeStyle: 'short' });
		},
		isChanged() { return JSON.stringify(this.save) !== this.original.json; },
		saveProgress() { return formatBig(getValue(this.save, 'FunctionValue'), 2); },
		unlockedVariables() { return unlockableVariables(this.save).filter(({ key }) => getValue(this.save, key)).length; },
	},
	methods: {
		getValue, setValue, numberedKeys, groupKeys, keyToWords, simulationInputs,
		achievementText: (type, id) => findText(`Achievement${type}${id}`) ?? '',

		async load() {
			const encoded = this.encoded;
			if (!encoded.trim()) {
				this.save = null;
				return false;
			}
			try {
				const save = await loadSave(encoded);
				if (encoded !== this.encoded) return false; // the text changed while loading
				this.save = null; // start with fresh inputs
				await this.$nextTick();
				this.save = save;
				this.exported = JSON.stringify(save);
				this.original = { encoded, json: this.exported };
				this.unedited = this.exported;
				this.warnAboutVersion(save);
				return true;
			} catch (e) {
				if (encoded !== this.encoded) return false;
				this.save = null;
				this.encoded = '';
				showError(e);
				return false;
			}
		},
		warnAboutVersion(save) {
			const version = getValue(save, 'SaveVersion');
			if (!KNOWN_SAVE_VERSIONS.includes(version)) {
				showToast(`Save version ${version} has not been tested with this editor. Keep a backup of your save!`, 'warning');
			}
		},
		async paste() {
			try {
				this.encoded = await readClipboard();
				if (await this.load()) showToast('Save game loaded from clipboard.');
			} catch (e) {
				this.$refs.input.focus();
				showError(e);
			}
		},
		/** Puts the loaded save, with all edits, in the text box. Returns whether that worked. */
		async updateText() {
			if (this.$refs.form?.querySelector('.is-invalid')) {
				showToast('One or more inputs are not valid and have been marked.', 'danger');
				return false;
			}
			const json = JSON.stringify(this.save);
			if (json !== this.exported) {
				this.encoded = await exportSave(this.save, json !== this.unedited);
				this.exported = json;
			}
			return true;
		},
		/** Undoes everything since the save was loaded. */
		restore() {
			Object.assign(this.save, JSON.parse(this.original.json));
			this.encoded = this.original.encoded;
			this.exported = this.original.json;
			this.unedited = this.original.json;
			this.restores++;
			showToast('Restored the save as it was when you loaded it.');
		},
		async store() {
			if (await this.updateText()) showToast('Changes saved. Copy the text and import it in the game.');
		},
		async copy() {
			if (!await this.updateText()) return;
			if (await writeClipboard(this.encoded)) {
				showToast('Save game copied to clipboard.');
			} else {
				await this.$nextTick();
				this.$refs.input.select();
				showToast('Your browser did not allow copying. Copy the selected text instead.', 'danger');
			}
		},
		async run(action) {
			this.busy = true;
			try {
				await action();
			} catch (e) {
				showError(e);
			} finally {
				this.busy = false;
			}
		},
		/** Runs an action on a copy, because the save can be edited or replaced while the action is waiting. */
		async apply(action) {
			const save = this.save;
			const before = { ...save };
			const after = { ...save };
			const message = await action(after);
			if (this.save !== save) throw new UserError('Another save was loaded in the meantime, so nothing was changed.');
			if (isOptimizer(action) && JSON.stringify(before) === this.unedited) this.unedited = JSON.stringify(after);
			for (const key of Object.keys(after)) {
				if (after[key] !== before[key]) save[key] = after[key];
			}
			return message;
		},
		/** Changes the save in the text box, or the one in the clipboard if the box is empty, and copies the result. */
		quickAction(action) {
			return this.run(async () => {
				if (!this.save) {
					if (!this.encoded.trim()) this.encoded = await readClipboard();
					if (!await this.load()) return;
				}
				if (!await this.updateText()) return;
				const message = await this.apply(action);
				await this.updateText();
				const copied = await writeClipboard(this.encoded);
				showToast(`${message} ${copied ? 'The changed save is in your clipboard.' : 'Tap "Copy" to copy the changed save.'}`);
			});
		},
		editorAction(action) {
			return this.run(async () => showToast(await this.apply(action)));
		},
		setUnlockedVariables(count) {
			const variables = unlockableVariables(this.save);
			if (!Number.isInteger(count) || count < 0 || count > variables.length) {
				showToast(`Enter a number from 0 to ${variables.length}.`, 'danger');
				return;
			}
			variables.forEach(({ key }, i) => setValue(this.save, key, i < count));
			setValue(this.save, 'StarBonusLevel1000', count);
		},
		setTheory(key, theory) {
			setValue(this.save, key, theory);
			const unlocked = numberedKeys(this.save, 'Theory').filter(item => isTheoryUnlocked(getValue(this.save, item.key))).length;
			setValue(this.save, 'ResearchesMaxUnlockedTheories', Math.max(unlocked, getValue(this.save, 'ResearchesMaxUnlockedTheories')));
		},
	},
});

app.component('faq-page', { template: '#faq-page-template' });
app.component('acknowledgments-page', { template: '#acknowledgments-page-template' });

Object.assign(app.config.globalProperties, { t, TRANSLATIONS, STAR_BONUSES, VARIABLE_SYMBOLS });
// Not component methods, because Vue wraps those in new functions, which isOptimizer() would not recognize.
Object.assign(app.config.globalProperties, { addOfflineWeek, optimizeStars, optimizeStudents });
app.config.errorHandler = showError;
app.mount('#app');
