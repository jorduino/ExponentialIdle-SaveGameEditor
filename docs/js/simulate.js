// Plays the theories of a save ahead of time, to tell which one gives the most τ, how to set it up and when to publish.
// Nothing in here changes a save. The functions* stop at every step, so that the page can do a little at a time.
// Like in theories.js, amounts of ρ and τ are base 10 logarithms.

/** Runs a generator to the end at once. */
function finish(work) {
	for (;;) {
		const { done, value } = work.next();
		if (done) return value;
	}
}

/** The same in small pieces, so the page keeps responding. Gives up, with undefined, once isWanted() says no. */
async function finishSlowly(work, isWanted) {
	for (;;) {
		const end = performance.now() + 10;
		do {
			const { done, value } = work.next();
			if (done) return value;
		} while (performance.now() < end);
		await new Promise(resolve => setTimeout(resolve, 5));
		if (!isWanted()) return undefined;
	}
}

/* ---------- What to simulate ---------- */

const THEORY_RESEARCH = 'ResearchBoughtLevel103'; // "income of all theories", which the community calls r9
const AD_REWARD = 1.5; // everyone who can use this editor has it for good

/** The last publication of a stored theory as a logarithm: publishing right now counts, if that is worth more. */
function theoryTau(text) {
	const log = value => Math.max(0, bigLog10(parseBig(value ?? '0') ?? makeBig(0, 0, 0)));
	return Math.max(log(theorySection(text, 'T')), log(theorySection(text, 'B')));
}

/** What a simulation of a save depends on: [{ id, tau, extraBonus }] of the unlocked theories. */
function simulationInputs(save) {
	const students = bigToNumber(getValue(save, 'StudentsAmount'));
	const level = save[THEORY_RESEARCH] ? getValue(save, THEORY_RESEARCH) : 0;
	const extraBonus = students > 0 ? level * log10(students / 20) : 0;
	return numberedKeys(save, 'Theory')
		.filter(({ key, id }) => THEORIES[id] && isTheoryUnlocked(getValue(save, key)))
		.map(({ key, id }) => ({ id, tau: theoryTau(getValue(save, key)), extraBonus }));
}

/* ---------- One run ---------- */

/** Swaps milestones in a circle, once the upgrades that they unlock can be paid. */
function startCycle(play, cycle) {
	const length = cycle.reduce((sum, { seconds }) => sum + seconds, 0);
	let start = null;
	return (time, isCoasting) => {
		if (start === null && play.rho[0] >= CYCLE_FROM) start = time;
		let at = start === null || isCoasting ? 0 : (time - start) % length;
		play.m = cycle.find(({ seconds }) => (at -= seconds) < 0).milestones;
	};
}
const CYCLE_FROM = log10(3e25);

const LOGISTIC = THEORIES[4];
const [Q1, Q2, C1, C2, C3] = [0, 1, 2, 3, 4]; // the upgrades of LOGISTIC

/** The part of its maximum that q of theory 5 has reached. */
const fullness = play => 10 ** (play.q - LOGISTIC.maximum(play));

const isStrong = (play, i, off) => isAvailable(play, play.theory.upgrades[i]) && !play.theory.upgrades[i].isSlow && !off.has(i);
const cheapest = (play, list) => Math.min(...list.map(i => nextPrice(play, i)));

/** Buys like the auto buyer. Upgrades that it leaves off are still bought at the start, because without them many theories never get going.
 * With plan.hand, someone buys the slow upgrades by hand, which happens when "isHandTurn" is true. */
function buyLikePlan(play, { off, hand = null }, lastTau, isHandTurn) {
	const { theory, levels } = play;
	const available = theory.upgrades.map((_, i) => i).filter(i => isAvailable(play, theory.upgrades[i]));
	if (available.some(i => levels[i] === 0 && !off.has(i))) return buyAll(play, available);
	const isNear = play.rho[0] + NEAR >= lastTau;
	const isLogistic = theory === LOGISTIC;
	// until it is close to the last publication, everything goes too fast to do by hand, except c₂ of theory 5
	const isByHand = i => hand && (isNear ? theory.upgrades[i].isSlow || (isLogistic && i === C2) : isLogistic && i === C2);
	const wanted = available.filter(i => !off.has(i));
	buyAll(play, wanted.filter(i => !isByHand(i)));
	if (!isHandTurn) return;
	const byHand = wanted.filter(isByHand);
	if (isLogistic && byHand.length) buyLogistic(play, hand, isNear);
	else for (const i of byHand) {
		// only while they cost less than a part of the cheapest strong upgrade that is paid with the same ρ
		const strong = wanted.filter(other => isStrong(play, other, off) && theory.upgrades[other].rho === theory.upgrades[i].rho);
		buyWhile(play, i, () => !strong.length || nextPrice(play, i) <= cheapest(play, strong) + log10(hand.ratio));
	}
}

function buyWhile(play, i, isWorthIt) {
	for (let n = 0; n < 400 && isWorthIt() && buy(play, i, 1); n++);
}

/** Theory 5: another c₂ doubles the maximum of q but halves its speed, and c₁ only helps while q is far from the maximum. */
function buyLogistic(play, { ratio, fill, wait }, isNear) {
	if (!isNear) {
		if (fullness(play) >= fill) buy(play, C2, 10);
		return;
	}
	const strong = isAvailable(play, LOGISTIC.upgrades[C3]) ? [Q2, C3] : [Q2];
	buyWhile(play, C2, () => fullness(play) >= fill && nextPrice(play, C2) <= cheapest(play, strong) + log10(wait));
	buyWhile(play, Q1, () => nextPrice(play, Q1) <= cheapest(play, [C2, ...strong]) + log10(ratio));
	if (fullness(play) < C1_FILL) buyWhile(play, C1, () => true);
}

const C1_FILL = 0.6;
const NEAR = 10; // powers of ten below the last publication
const HAND_SECONDS = 2; // between two rounds of buying by hand
const LONGEST = 60 * 86400;
const QUICK = 500; // steps get longer as time goes on: by this part of the time played

/** The τ where publishing gives this multiplier. */
const tauAt = ({ theory, tau }, multiplier) =>
	(publicationBonus(theory, tau) + log10(multiplier) - log10(theory.factor)) / theory.power;

/** Plays from a publication until later is no longer better: the best time is when log τ per second, counted from the publication, is highest.
 * start: { theory, tau, extraBonus }
 * plan: { off: indexes of the upgrades that aren't bought, milestones: levels, stopAt: seconds after which nothing is bought,
 * hand: how to buy slow upgrades, late: { from: publication multiplier, off: what isn't bought from there on },
 * cycle: [{ milestones, seconds }] to swap between, over and over; the first ones are also for the start and for coasting }
 * Returns { time, tau, gain, rate, multiplier }, or null if it doesn't get past the last publication. */
function* playRun(start, plan, { detail = start.theory.detail, limit = LONGEST } = {}) {
	const { theory, tau: from } = start;
	const { off, late, cycle, stopAt = Infinity } = plan;
	const play = startPlay(theory, from, plan.milestones, start.extraBonus);
	const lateTau = late ? tauAt(start, late.from) : null;
	let swap = cycle && startCycle(play, cycle);
	let reached = milestonesAt(theory, from);
	let best = null;
	let nextTurn = 0;
	for (let time = 0; time < (best ? best.time * 1.7 + 60 : limit);) {
		const step = Math.max(0.1, cycle ? Math.min(1, time / detail) : time / detail);
		swap?.(time, time >= stopAt);
		if (time < stopAt) {
			const isTurn = time >= nextTurn;
			buyLikePlan(play, late && play.tau > from && play.tau >= lateTau ? { ...plan, off: late.off } : plan, from, isTurn);
			if (isTurn) nextTurn = time + HAND_SECONDS;
		}
		passTime(play, step * AD_REWARD);
		time += step;
		if (milestonesAt(theory, play.tau) > reached) { // a new milestone goes to the first one with room
			reached = milestonesAt(theory, play.tau);
			if (cycle) swap = startCycle(play, milestoneCycle(theory, reached));
			else play.m = spendMore(theory, play.m, reached);
		}
		if (play.tau > from) {
			const gain = play.tau - from;
			if (!best || gain / time > best.rate) best = { time, gain, rate: gain / time, tau: play.tau };
		}
		yield;
	}
	return best && { ...best, multiplier: 10 ** (publicationBonus(theory, best.tau) - publicationBonus(theory, from)) };
}

/* ---------- Milestones ---------- */

const isAllowed = (theory, levels) => theory.milestones.every(({ needs }, i) => needs === null || !levels[i] || levels[needs]);

function spendMore(theory, levels, amount) {
	const next = [...levels];
	let left = amount - next.reduce((a, b) => a + b, 0);
	theory.milestones.forEach(({ max }, i) => {
		while (left > 0 && next[i] < max) {
			next[i]++;
			left--;
		}
	});
	return next;
}

/** Every way to spend this many milestones. */
function milestonePlans(theory, amount) {
	const plans = [];
	const extend = (levels, left) => {
		const next = theory.milestones[levels.length];
		if (next) for (let level = 0; level <= Math.min(left, next.max); level++) extend([...levels, level], left - level);
		else if (left === 0 && isAllowed(theory, levels)) plans.push(levels);
	};
	extend([], amount);
	return plans;
}

/** Theory 2 before it has all milestones: the derivatives build up q and r, and the exponents turn that into ρ, so it helps to swap between them.
 * The order and the seconds are the ones of the Exponential Idle Guides. */
function milestoneCycle(theory, amount) {
	const spend = order => {
		const levels = theory.milestones.map(() => 0);
		let left = amount;
		for (const i of order) left -= levels[i] = Math.min(theory.milestones[i].max, left);
		return levels;
	};
	const exponents = { milestones: spend([2, 3, 0, 1]), seconds: 10 };
	return [exponents, { milestones: spend([0, 1, 2, 3]), seconds: 40 }, exponents, { milestones: spend([1, 0, 2, 3]), seconds: 40 }];
}

/* ---------- Looking for the best run ---------- */

function toggled(set, ...items) {
	const copy = new Set(set);
	for (const item of items) if (!copy.delete(item)) copy.add(item);
	return copy;
}

const availableUpgrades = (theory, m) => theory.upgrades.map((_, i) => i).filter(i => isAvailable({ m }, theory.upgrades[i]));

/** Buying nothing anymore before the end ("coasting"), because the last upgrades don't pay off. Null if that doesn't help. */
function* coast(start, plan, run) {
	let best = null;
	for (const part of [0.95, 0.9, 0.85, 0.8, 0.7, 0.6, 0.5, 0.4]) {
		const stopAt = run.time * part;
		const one = yield* playRun(start, { ...plan, stopAt }, { limit: run.time * 4 });
		if (!one || (best && one.rate <= best.rate)) break;
		if (one.rate > run.rate * 1.01) best = { ...one, stopAt };
	}
	return best;
}

const DIFFERENTIAL = THEORIES[1];
const LINEAR = THEORIES[2];
const LATE = [1, 1.5]; // publication multipliers from which something else may be bought

/** The best run for someone who stays, buys the slow upgrades by hand and changes what is bought along the way: { plan, run }, or null.
 * offs: sets of upgrades to never buy, to start from. */
function* playActively(start, milestones, offs) {
	const { theory } = start;
	let best = null;
	const attempt = function* (plan) {
		const run = yield* playRun(start, { milestones, ...plan }, { detail: QUICK * 2, limit: best ? best.run.time * 4 + 600 : LONGEST });
		if (run && (!best || run.rate > best.run.rate)) best = { plan: { milestones, ...plan }, run };
	};
	/** Tries changes of the best plan for as long as they help. */
	const improve = function* (changes) {
		for (;;) {
			const { plan, run: { rate } } = best;
			for (const change of changes(plan)) yield* attempt(change);
			if (best.run.rate < rate * 1.01) return;
		}
	};

	if (theory === DIFFERENTIAL) { // all its upgrades are alike, so there is nothing to save up for
		const reached = milestonesAt(theory, start.tau);
		if (reached === 0 || reached === maxMilestones(theory)) return null;
		const cycle = milestoneCycle(theory, reached);
		yield* attempt({ off: new Set(), milestones: cycle[1].milestones, cycle });
	} else if (theory === LOGISTIC) {
		for (const fill of [0.4, 0.6]) for (const wait of [0.5, 1]) yield* attempt({ off: new Set(), hand: { ratio: 0.15, fill, wait } });
	} else {
		const list = availableUpgrades(theory, milestones);
		for (const off of offs) for (const ratio of [0.3, 0.15, 0.08]) yield* attempt({ off, hand: { ratio } });
		if (theory === LINEAR) { // the search doesn't find the community's "SNAX" by itself: ρ₁ and ρ₃ only help until the last publication
			const [off, lateOff] = [['c₁₁', 'c₁₃', 'c₂₁'], ['c₁₁', 'c₁₃', 'c₂₁', 'b₁', 'c₃₁', 'c₃₂', 'c₃₃']]
				.map(names => new Set(list.filter(i => names.includes(theory.upgrades[i].name))));
			for (const ratio of [0.3, 0.15]) yield* attempt({ off, hand: { ratio }, late: { from: 1, off: lateOff } });
		}
		if (best) {
			const changeOff = plan => list.map(i => ({ ...plan, off: toggled(plan.off, i) }));
			yield* improve(changeOff);
			const { off } = best.plan;
			for (const from of LATE) {
				yield* improve(plan => list.map(i => ({ ...plan, late: { from, off: toggled(plan.late?.from === from ? plan.late.off : off, i) } })));
			}
			if (best.plan.late) yield* improve(changeOff);
		}
	}
	const run = best && (yield* playRun(start, best.plan));
	return run && { plan: best.plan, run: (yield* coast(start, best.plan, run)) ?? run };
}

/** The best run of a theory after a publication right now, or null if that takes too long: { idle: { plan, run }, active: { plan, run } }.
 * Without active play, it only has to be started, and stopped for coasting. "active" is null if it doesn't help. */
function* simulateTheory({ id, tau, extraBonus }) {
	const theory = THEORIES[id];
	const start = { theory, tau, extraBonus };
	const isBetter = (one, than, margin = 1) => one && (!than || one.run.rate > than.run.rate * margin);
	let best = null;
	const attempt = function* (plan, detail) {
		const run = yield* playRun(start, plan, { detail, limit: best ? best.run.time * 4 + 600 : LONGEST });
		return run && { plan, run };
	};

	/** Leaves off one upgrade after another, or turns one on again, for as long as that helps. When it doesn't, two at once still might. */
	const improve = function* (top) {
		const list = availableUpgrades(theory, top.plan.milestones);
		const singles = list.map(i => [i]);
		const pairs = list.flatMap(i => list.filter(other => other > i).map(other => [i, other]));
		for (;;) {
			let next = null;
			for (const changes of [singles, pairs]) {
				for (const change of changes) {
					const one = yield* attempt({ ...top.plan, off: toggled(top.plan.off, ...change) }, QUICK);
					if (isBetter(one, next)) next = one;
				}
				if (isBetter(next, top, 1.005)) break;
			}
			if (!isBetter(next, top, 1.005)) return top;
			top = next;
		}
	};

	const starts = [];
	for (const milestones of milestonePlans(theory, milestonesAt(theory, tau))) {
		const one = yield* attempt({ off: new Set(), milestones }, QUICK);
		if (!one) continue;
		starts.push(one);
		if (isBetter(one, best)) best = one;
	}
	starts.sort((a, b) => b.run.rate - a.run.rate);
	const finalists = [];
	for (const one of starts.slice(0, 3)) finalists.push(yield* improve(one));
	// the quick runs above can be off by a few percent, so the last word is for longer ones
	best = null;
	for (const { plan } of finalists) {
		const one = yield* attempt(plan, theory.detail);
		if (isBetter(one, best)) best = one;
	}
	if (!best) return null;
	const { plan } = best;
	const idle = { plan, run: (yield* coast(start, plan, best.run)) ?? best.run };
	const active = yield* playActively(start, plan.milestones, plan.off.size ? [plan.off, new Set()] : [plan.off]);
	return { idle, active: isBetter(active, idle, 1.03) ? active : null };
}
