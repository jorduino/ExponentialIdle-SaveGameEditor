const test = require('node:test');
const assert = require('node:assert/strict');
const site = require('./load.js');

const big = n => JSON.stringify(site.makeBig(1, n, 0));
const near = (actual, expected, part = 1e-6) => assert.ok(Math.abs(actual - expected) <= Math.abs(expected) * part, `${actual} instead of ${expected}`);
const none = theory => theory.milestones.map(() => 0);
const extraBonus = Math.log10(65 / 20); // one level of research 9 with 65 students

test('upgrades have the prices and values of the game', () => {
	const play = site.startPlay(site.THEORIES[0], 0, none(site.THEORIES[0]), 0);
	assert.equal(site.nextPrice(play, 0), -Infinity); // the first one is free
	assert.ok(site.buy(play, 0));
	near(10 ** site.nextPrice(play, 0), 5);
	play.rho[0] = Math.log10(5 + 10 + 20 + 39);
	assert.ok(site.buy(play, 0));
	assert.equal(play.levels[0], 4);
	near(10 ** play.rho[0], 39);
	const { value } = play.theory.upgrades[0];
	for (const [level, expected] of [[1, 1], [10, 10], [11, 12], [20, 30], [21, 34], [29, 66]]) near(10 ** value(level), expected);
	assert.equal(value(0), -Infinity);
	near(10 ** play.theory.upgrades[2].value(0), 1); // c₁ starts at 1
});

test('buying never spends more than there is', () => {
	for (const theory of site.THEORIES) {
		const play = site.startPlay(theory, 0, theory.milestones.map(({ max }) => max), 0);
		for (const amount of [1, 5.3, 80, 444.4]) {
			play.rho = play.rho.map(() => amount);
			site.buyAll(play, theory.upgrades.map((_, i) => i));
			assert.ok(play.rho.every(left => left <= amount));
			theory.upgrades.forEach((item, i) => assert.ok(site.nextPrice(play, i) >= play.rho[item.rho] - 1e-6));
		}
	}
});

test('milestones and publication bonuses', () => {
	assert.deepEqual(site.THEORIES.map(theory => site.milestonesAt(theory, 1e4)), [6, 10, 7, 7, 6, 6, 7, 11]);
	assert.equal(site.milestonesAt(site.THEORIES[0], 24.9), 0);
	assert.equal(site.milestonesAt(site.THEORIES[7], 40), 2);
	assert.deepEqual(site.milestonePlans(site.THEORIES[4], 1), [[0, 1, 0], [1, 0, 0]]); // the exponent of c₃ needs c₃
	near(10 ** site.publicationBonus(site.THEORIES[0], 100), 10 ** 16.4 / 3);
	assert.equal(site.publicationBonus(site.THEORIES[1], 5), 0);
});

test('q of theory 5 follows the logistic equation, also in long steps', () => {
	const theory = site.THEORIES[4];
	const run = steps => {
		const play = site.startPlay(theory, 0, none(theory), 0);
		play.v = [0, 0, Math.log10(20), Math.log10(200), 0];
		for (let i = 0; i < steps; i++) site.passTime(play, 60 / steps);
		return 10 ** play.q;
	};
	near(run(1), 200 / (1 + 199 * Math.exp(-6)));
	near(run(600), run(1));
});

test('q of theory 4 grows with the square root of time', () => {
	const theory = site.THEORIES[3];
	const play = site.startPlay(theory, 0, none(theory), 0);
	play.v = play.v.map(() => 0);
	site.passTime(play, 1000);
	near(10 ** play.q, Math.sqrt(4 + 2000) - 1);
});

test('the integral of theory 6 pays off exactly', () => {
	const theory = site.THEORIES[5];
	const play = site.startPlay(theory, 0, none(theory), 0);
	play.v = [0, 0, 0, 0, Math.log10(3), 0, Math.log10(4), 0, 0]; // ∫(3 + 4q)dq = 3q + 2q²
	site.passTime(play, 10);
	near(10 ** play.rho[0], 230);
});

// For comparison, the community's theory simulator gives 45 for theory 2 and 0.286 for theory 3, both active.
test('simulated theories stay as good as they are', () => {
	const rate = (id, tau, kind) => site.finish(site.simulateTheory({ id, tau, extraBonus }))[kind].run.rate * 3600;
	near(rate(0, 160, 'idle'), 10.75, 0.05);
	near(rate(1, 160, 'active'), 45.8, 0.05);
	near(rate(2, 300, 'active'), 0.278, 0.05);
	near(rate(4, 160, 'active'), 47.9, 0.05);
});

test('every theory can be simulated from the very start to far ahead', () => {
	for (let id = 0; id < 8; id++) {
		for (const tau of [0, 12, 700]) {
			const result = site.finish(site.simulateTheory({ id, tau, extraBonus: 0 }));
			if (tau < 700) assert.ok(result, `theory ${id + 1} at ${tau}`);
			if (!result) continue;
			const { run } = result.idle;
			assert.ok(run.tau > tau && run.multiplier >= 1 && run.rate > 0 && Number.isFinite(run.time), `theory ${id + 1} at ${tau}`);
			if (result.active) assert.ok(result.active.run.rate > run.rate);
		}
	}
});

test('a save says what to simulate', () => {
	const save = {
		StudentsAmount: big(65), ResearchBoughtLevel103: '2',
		Theory0: '"L1;C5|;T1.00e209;B1.00e208;"', Theory1: '"L0;C5|;T0;B0;"', Theory4: '"L1;C5|;T2.5e30;B3e30;"', Theory8: '"L1;C5|;T0;B0;"',
	};
	const inputs = site.simulationInputs(save);
	assert.deepEqual(inputs.map(({ id }) => id), [0, 4]);
	near(inputs[0].tau, 209);
	near(inputs[1].tau, 30 + Math.log10(3));
	near(inputs[0].extraBonus, 2 * extraBonus);
	assert.equal(site.simulationInputs({ ...save, StudentsAmount: big(0) })[0].extraBonus, 0);
});

test('a slow simulation can be stopped', async () => {
	assert.equal(await site.finishSlowly(site.simulateTheory({ id: 2, tau: 160, extraBonus }), () => false), undefined);
});
