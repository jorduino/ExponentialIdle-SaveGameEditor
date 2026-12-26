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

/** Total cost of permanent levels, by the formula on the wiki. */
const starCost = levels => site.PERMANENT_VARIABLES.reduce((total, { price }, i) => {
	for (let l = 0; l < levels[i]; l++) total += Math.floor(price * l * Math.exp(price * l / 200) + 1);
	return total;
}, 0);

test('permanent levels are at least as good as those of the original star calculator', () => {
	// Results of https://github.com/1ekf/ExidleStars: log10(log10(f(t))), stars, level of the exponent upgrade, permanent levels
	const results = [
		[2500, 20000, 0, [1, 0, 0, 17, 0, 0, 50, 56, 0, 0, 0, 0, 0, 0, 1, 25, 37, 3, 3]],
		[13759, 2861922, 3, [0, 61, 0, 0, 0, 0, 0, 0, 0, 36, 43, 0, 0, 4, 20, 85, 88, 49, 99]],
		[20000, 5000000, 24, [0, 0, 0, 31, 0, 0, 0, 0, 0, 0, 0, 0, 17, 151, 34, 81, 83, 75, 107]],
		[3368, 24631040, 0, [11, 0, 7124, 0, 0, 0, 0, 31, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 4]],
		[364, 253761, 0, [0, 0, 0, 0, 0, 0, 1025, 0, 0, 0, 0, 0, 0, 9, 0, 0, 0, 0, 0]],
	];
	for (const [logF, stars, exponentLevel, expected] of results) {
		const { levels, used } = site.optimalPermanentLevels(logF, stars, exponentLevel);
		const variables = site.variableState(logF, exponentLevel);
		assert.equal(starCost(levels), used);
		assert.ok(used <= stars);
		assert.ok(site.evaluatePower(variables, levels).total >= site.evaluatePower(variables, expected).total - 1e-8, `ee${logF}`);
	}
});

test('permanent levels are the best ones', () => {
	for (const logF of [12, 60, 300, 1500, 12000]) {
		const stars = 60;
		const variables = site.variableState(logF, 0);
		const { weights } = site.evaluatePower(variables, variables.map(() => 0));
		const power = (level, i) => 2 ** (Math.log2(level) + weights[i] + site.doublings(level));
		// Exact answer: the best gain for every number of stars, adding one variable at a time
		let best = Array(stars + 1).fill(0);
		variables.forEach(({ level }, i) => {
			const previous = best;
			best = previous.map((_, budget) => {
				let most = 0;
				for (let levels = 0, cost = 0; cost <= budget; levels++) {
					most = Math.max(most, previous[budget - cost] + power(level + levels, i) - power(level, i));
					cost = starCost(variables.map((_, j) => (j === i ? levels + 1 : 0)));
				}
				return most;
			});
		});
		const { levels } = site.optimalPermanentLevels(logF, stars);
		const gain = levels.reduce((total, count, i) => total + power(variables[i].level + count, i) - power(variables[i].level, i), 0);
		assert.ok(Math.abs(gain / best[stars] - 1) < 1e-6, `ee${logF}: ${gain} instead of ${best[stars]}`);
	}
});

test('Auto Stars spends the free stars and keeps permanently used ones', async () => {
	const save = await sampleSave({
		FunctionValue: JSON.stringify({ Sign: 1, Exponent: 2494, Depth: 2 }),
		StarsTapAmount2: big(20235), StarsTickAmount2: big(0), StarsMinigameAmount2: big(0), StarsPermanentUsedAmount2: big(235), UpgradeLevel3002: '0',
	});
	for (const { key } of site.numberedKeys(save, 'AchievementUnlocked')) save[key] = 'false';
	for (const { key } of site.numberedKeys(save, 'VariableIsAvailable')) save[key] = 'true';
	await site.optimizeStars(save);
	assert.equal(save.StarBonusLevel4017, '37');
	assert.equal(save.VariableFreeLevel17, '37');
	assert.equal(site.bigToNumber(JSON.parse(save.StarsUsedAmount2)), 20000);
	assert.equal(save.StarsPermanentUsedAmount2, big(235));
	await assert.rejects(site.optimizeStars({ ...save, StarsTapAmount2: big(240) }), site.UserError);
});

test('Auto Stars pays for the other things in the star shop first', async () => {
	const shop = { 1000: 16, 2000: 1, 2001: 1, 2002: 1, 2003: 1, 2004: 3, 2005: 1, 3000: 1 };
	const save = await sampleSave({
		FunctionValue: JSON.stringify({ Sign: 1, Exponent: 2494, Depth: 2 }),
		StarsTapAmount2: big(143790), StarsTickAmount2: big(0), StarsMinigameAmount2: big(0), StarsPermanentUsedAmount2: big(235), UpgradeLevel3002: '0',
		...Object.fromEntries(Object.entries(shop).map(([id, level]) => [`StarBonusLevel${id}`, String(level)])),
	});
	for (const { key } of site.numberedKeys(save, 'AchievementUnlocked')) save[key] = 'false';
	for (const { key } of site.numberedKeys(save, 'VariableIsAvailable')) save[key] = 'true';
	assert.equal(site.starShopCost(save), 123555); // the price of everything in the game
	await site.optimizeStars(save);
	assert.equal(save.StarBonusLevel4017, '37'); // as with 20000 stars and an empty shop
	assert.equal(site.bigToNumber(JSON.parse(save.StarsUsedAmount2)), 143555);
	for (const [id, level] of Object.entries(shop)) assert.equal(save[`StarBonusLevel${id}`], String(level));
	await assert.rejects(site.optimizeStars({ ...save, StarsTapAmount2: big(123800) }), site.UserError);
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
	Object.assign(save, { AchievementUnlocked8: 'true', AchievementUnlocked105: 'true', AchievementUnlocked127: 'true', AchievementUnlocked999: 'true' });
	assert.equal(site.totalStars(save), 1106 + 5 + 100000 + 1000000); // 999 is not in the list of rewards
});
