const test = require('node:test');
const assert = require('node:assert/strict');
const site = require('./load.js');
const encodedSaves = require('./saves.json');

const THEORY = 'L1;C6.79e109|2.00e5|;U0 264 1|1 79 0|;P0 1|;I0 3|1 1|;Y;T1.00e209;A0;M6;B1.00e209;S6.63e109 6.48e109 0;O-1|1;';
const big = n => JSON.stringify(site.makeBig(1, n, 0));

/** The bundled saves have no purchase, so add one. */
async function sampleSave(changes = {}) {
	return { ...JSON.parse(await site.decrypt(encodedSaves[0])), SessionRemoveAdsPurchased: 'true', ...changes };
}

test('exporting a save changes nothing except the edited flag', async () => {
	for (const encoded of encodedSaves) {
		const save = { ...JSON.parse(await site.decrypt(encoded)), SessionDonate1Purchased: 'true', Unknown: '"é \\u0022 ✓"' };
		assert.deepEqual(await site.loadSave(await site.exportSave(save, true)), { ...save, SessionEdited: 'true' });
		for (const SessionEdited of ['true', 'false']) {
			assert.deepEqual(await site.loadSave(await site.exportSave({ ...save, SessionEdited }, false)), { ...save, SessionEdited });
		}
	}
});

test('a purchase is required', async () => {
	await assert.rejects(site.loadSave(encodedSaves[0]), /support the creator/);
	for (const key of ['SessionRemoveAdsPurchased', 'SessionDonate1Purchased', 'SessionDonate2Purchased', 'SessionDonate3Purchased']) {
		const save = await sampleSave({ SessionRemoveAdsPurchased: 'false', [key]: 'true' });
		assert.ok(await site.loadSave(await site.exportSave(save)));
	}
});

test('text that is not a save is rejected with a clear message', async () => {
	for (const text of ['hello', '!!', 'AAAAAAAAAAA=', encodedSaves[0].slice(0, -40)]) {
		await assert.rejects(site.loadSave(text), /Unable to read this save/);
	}
});

test('big numbers can be read and written', () => {
	const cases = {
		0: [0, 0, 0], 65: [1, 65, 0], '-2.5': [-1, 2.5, 0], '1e3': [1, 1000, 0], '1e300': [1, 294, 1], 'ee13758.5': [1, 13752.5, 2], 'eeee1412': [1, 1406, 4],
	};
	for (const [text, [Sign, Exponent, Depth]] of Object.entries(cases)) {
		const number = site.parseBig(text);
		assert.deepEqual({ ...number }, { Sign, Exponent, Depth }, text);
		assert.deepEqual(site.parseBig(site.formatBig(number)), number, text);
	}
	for (const text of ['', 'abc', '1.2.3', 'e', '5ee3', '-']) assert.equal(site.parseBig(text), null, text);
	assert.equal(site.formatBig(site.parseBig('9.99999e50')), '1.0000e51');
});

test('editing a theory keeps every other section', () => {
	assert.equal(site.withTheoryListItem(THEORY, 'U', 1, 1, '80'), THEORY.replace('1 79 0', '1 80 0'));
	assert.equal(site.withTheorySection(THEORY, 'S', '5'), THEORY.replace('S6.63e109 6.48e109 0', 'S5'));
	assert.equal(site.theoryList(THEORY, 'C').length, 2);
});

test('students are optimized around theories and the theory income research', async () => {
	const save = await sampleSave({
		FunctionValue: '{"Sign":1,"Exponent":13752.5,"Depth":2}', StudentsAmount: big(100), ResearchBoughtLevel103: '1',
	});
	for (let i = 0; i < 9; i++) save[`Theory${i}`] = JSON.stringify(i < 8 ? THEORY : THEORY.replace('L1', 'L0'));
	site.optimizeStudents(save); // 100 students - 55 for eight theories - 10 for the research = 35
	const spent = [0, 1, 2, 3, 4, 5].reduce((sum, id) => sum + site.phiResearchCost(site.getValue(save, `ResearchBoughtLevel${id}`)), 0)
		+ 2 * site.getValue(save, 'ResearchBoughtLevel101');
	assert.equal(spent, 35);
	assert.equal(site.bigToNumber(site.getValue(save, 'StudentsUsedAmount')), 100);
	assert.equal(save.ResearchBoughtLevel103, '1');

	save.StudentsAmount = big(65);
	assert.throws(() => site.optimizeStudents(save), /No free students/);
});

test('the student distribution is the best one', () => {
	const boosts = [6.8, 5.9, 6.2, 1.05, 10.6, 5.3];
	const students = 14;
	let best = 0;
	const search = (i, left, gain) => {
		if (i === 6) {
			best = Math.max(best, (1 + Math.min(6, Math.floor(left / 2)) / 10) * gain);
			return;
		}
		for (let level = 0; site.phiResearchCost(level) <= left && level <= 8; level++) search(i + 1, left - site.phiResearchCost(level), gain + level * boosts[i]);
	};
	search(0, students, 0);
	assert.ok(Math.abs(site.distributeStudents(boosts, students).phi - best) < 1e-9);
});

test('star calculator output is parsed', () => {
	const rows = Array.from({ length: 19 }, (_, i) => `{y, NumberForm[${i}, Infinity, NumberSigns -> {-, +}], 0, 1}`).join(', ');
	const result = site.parseStarResult(`LP size\nstars used: 4993\nstars left: 7\nGrid[{{variable}, ${rows}}]\n`);
	assert.equal(result.used, 4993);
	assert.deepEqual([...result.levels], Array.from({ length: 19 }, (_, i) => i));
	assert.throws(() => site.parseStarResult('Error: Timeout'));
});

test('an offline week moves the closing time back seven days', async () => {
	const save = await sampleSave({ SessionSessionClosedTimeUtc: '"2026-12-26T01:44:13.783777Z"' });
	site.addOfflineWeek(save);
	assert.equal(save.SessionSessionClosedTimeUtc, '"2026-12-19T01:44:13.783Z"');
});

test('achievement stars count towards the total', async () => {
	const save = await sampleSave({ StarsTapAmount2: big(6), StarsTickAmount2: big(1000), StarsMinigameAmount2: big(100) });
	for (const { key } of site.numberedKeys(save, 'AchievementUnlocked')) save[key] = 'false';
	assert.equal(site.totalStars(save), 1106);
	Object.assign(save, { AchievementUnlocked8: 'true', AchievementUnlocked105: 'true', AchievementUnlocked127: 'true' });
	assert.equal(site.totalStars(save), 1106 + 5 + 100000); // 127 is newer than the list of rewards
});
