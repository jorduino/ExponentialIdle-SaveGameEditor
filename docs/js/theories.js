// The eight theories that give τ, to play them ahead of time in simulate.js. Nothing in here changes a save.
//
// Where it comes from: the equations and milestones are explained by the Exponential Idle Guides and the Exponential Idle Wiki. The prices,
// starting values and publication bonuses are the ones published in the theory simulator of the Exponential Developers. See the acknowledgments page.
//
// ρ goes far beyond what a number can hold, so everything here is a base 10 logarithm, unless it says otherwise. -Infinity stands for 0.

const log10 = Math.log10;

/** log10(10^a + 10^b) */
function add(a, b) {
	if (a < b) [a, b] = [b, a];
	return b === -Infinity ? a : a + log10(1 + 10 ** (b - a));
}

/** log10(10^a - 10^b), or 0 (-Infinity) if nothing is left. */
const subtract = (a, b) => (b >= a ? -Infinity : a + log10(1 - 10 ** (b - a)));

/* ---------- Upgrades ----------
 * [name, price of the first level, price multiplier per level, value, options]
 * The value is a number that is multiplied with every level, or one of the two functions below.
 * needs: [milestone, level] that unlocks it. rho: which ρ pays for it, 0 if not given. isFree: the first level costs nothing.
 */

/** 0, 1, 2... 10, 12, 14... 30, 34...: every ten levels, a level adds twice as much. */
const steps = level => {
	const doublings = Math.floor(level / 10);
	return doublings * log10(2) + log10(10 + level % 10 - 10 / 2 ** doublings);
};
/** The same, but it starts at 1. */
const stepsFrom1 = level => add(steps(level), 0);

const upgrade = ([name, price, growth, value, { needs = null, rho = 0, isFree = false } = {}]) => ({
	name, needs, rho, isFree,
	price: log10(price),
	growth: log10(growth),
	value: typeof value === 'function' ? value : level => level * log10(value),
	/** These need about ten levels to double, so they are only worth it while they are cheap. */
	isSlow: typeof value === 'function',
});

/* ---------- Chaos theory ----------
 * The game follows the point on the attractor tick by tick. To play faster than that, this uses the average speed.
 */

const ATTRACTORS = [
	{ step: 0.02, first: [-6, -8, 26], move: (x, y, z) => [10 * (y - x), x * (28 - z) - y, x * y - 8 * z / 3] }, // Lorenz
	{ step: 0.002, first: [-10.6, -4.4, 28.6], move: (x, y, z) => [400 * (y - x), -120 * x - 10 * x * z + 280 * y, 10 * x * y - 30 * z] }, // Chen
	{ step: 0.00014, first: [-6, 15, 0], move: (x, y, z) => [-500 * (y + z), 500 * x + 50 * y, 50 + 500 * z * (x - 14)] }, // Rössler
];
const attractorSamples = [];
const attractorSpeeds = new Map();

/** The average of √(a·ẋ² + b·ẏ² + c·ż²). */
function averageSpeed(attractor, factors) {
	const largest = Math.max(...factors);
	const parts = factors.map(factor => factor - largest);
	const key = `${attractor} ${parts.map(part => part.toFixed(4))}`;
	if (!attractorSpeeds.has(key)) {
		attractorSamples[attractor] ??= sampleAttractor(ATTRACTORS[attractor]);
		const [a, b, c] = parts.map(part => 10 ** part);
		const samples = attractorSamples[attractor];
		attractorSpeeds.set(key, log10(samples.reduce((sum, [x, y, z]) => sum + Math.sqrt(a * x + b * y + c * z), 0) / samples.length));
	}
	return attractorSpeeds.get(key) + largest / 2;
}

function sampleAttractor({ step, first, move }) {
	const samples = [];
	let point = first;
	for (let i = 0; i < 40000; i++) {
		const start = move(...point);
		const middle = move(...point.map((value, axis) => value + start[axis] * step / 2));
		point = point.map((value, axis) => value + middle[axis] * step);
		if (i % 100 === 0) samples.push(move(...point).map(speed => speed * speed));
	}
	return samples;
}

/* ---------- Theories ----------
 * power, factor: the publication bonus is factor × τ^power
 * milestones: [what it does, how often, the milestone that it needs first]
 * start: what there is besides ρ, right after a publication
 * grow(play, time): plays for a while. play.v holds the values of the upgrades, play.m the milestone levels, play.bonus the publication bonus,
 *   and time includes that bonus only where the game does that too: for ρ.
 */

const THEORIES = [
	{ // Recurrence relations
		power: 0.164, factor: 1 / 3, milestoneSize: 25,
		upgrades: [
			['q₁', 5, 2, steps, { isFree: true }], ['q₂', 100, 10, 2], ['c₁', 15, 2, stepsFrom1], ['c₂', 3000, 10, 2],
			['c₃', 1e4, 10 ** 4.5, 10, { needs: [2, 1] }], ['c₄', 1e10, 1e8, 10, { needs: [3, 1] }],
		],
		milestones: [['c₁ exponent +0.05', 3], ['1 + ln(ρ)/100', 1], ['the c₃ term', 1], ['the c₄ term', 1, 2]],
		grow({ v: [q1, q2, c1, c2, c3, c4], m, rho, bonus }, time) {
			const before = Math.max(rho[0], 0);
			let sum = c1 * (1 + 0.05 * m[0]) + c2;
			if (m[1]) sum += log10(1 + before * Math.LN10 / 100);
			if (m[2]) sum = add(sum, c3 + 0.2 * before);
			if (m[3]) sum = add(sum, c4 + 0.3 * before);
			rho[0] = add(rho[0], sum + q1 + q2 + bonus + time);
		},
	},
	{ // Differential calculus
		power: 0.198, factor: 1 / 100, milestoneSize: 25,
		upgrades: [
			['q₁', 10, 2, steps, { isFree: true }], ['q₂', 5000, 2, steps], ['q₃', 3e25, 3, steps, { needs: [0, 1] }], ['q₄', 8e50, 4, steps, { needs: [0, 2] }],
			['r₁', 2e6, 2, steps], ['r₂', 3e9, 2, steps], ['r₃', 4e25, 3, steps, { needs: [1, 1] }], ['r₄', 5e50, 4, steps, { needs: [1, 2] }],
		],
		milestones: [['another derivative of q', 2], ['another derivative of r', 2], ['q₁ exponent +0.05', 3], ['r₁ exponent +0.05', 3]],
		start: () => ({ q: [-Infinity, 0, 0, 0], r: [0, 0, 0, 0] }),
		grow({ v, m, q, r, rho, bonus }, time) {
			for (const [chain, first, extra] of [[q, 0, m[0]], [r, 4, m[1]]]) {
				const last = 1 + extra; // a derivative without its milestone isn't in the equations, even if it was before
				for (let i = 0; i <= last; i++) chain[i] = add(chain[i], v[first + i] + (i < last ? chain[i + 1] : 0) + time);
			}
			rho[0] = add(rho[0], q[0] * (1 + 0.05 * m[2]) + r[0] * (1 + 0.05 * m[3]) + bonus + time);
		},
	},
	{ // Linear algebra
		power: 0.147, factor: 3, milestoneSize: 25, currencies: 3,
		upgrades: [
			['b₁', 10, 1.18099, steps, { isFree: true }], ['b₂', 10, 1.308, steps, { rho: 1 }], ['b₃', 3000, 1.675, steps, { rho: 2, needs: [0, 1] }],
			['c₁₁', 20, 6.3496, 2], ['c₁₂', 10, 2.74, 2, { rho: 1 }], ['c₁₃', 1000, 1.965, 2, { rho: 2, needs: [0, 1] }],
			['c₂₁', 500, 18.8343, 2], ['c₂₂', 1e5, 3.65, 2, { rho: 1 }], ['c₂₃', 1e5, 2.27, 2, { rho: 2, needs: [0, 1] }],
			['c₃₁', 1e4, 1248.27, 2, { needs: [0, 1] }], ['c₃₂', 1e3, 6.81744, 2, { rho: 1, needs: [0, 1] }], ['c₃₃', 1e5, 2.98, 2, { rho: 2, needs: [0, 1] }],
		],
		milestones: [['a third dimension', 1], ['b₁ exponent +0.05', 2], ['b₂ exponent +0.05', 2], ['b₃ exponent +0.05', 2, 0]],
		grow({ v, m, rho, bonus }, time) {
			const size = 2 + m[0];
			for (let row = 0; row < size; row++) {
				let sum = -Infinity;
				for (let i = 0; i < size; i++) sum = add(sum, v[i] * (1 + 0.05 * m[1 + i]) + v[3 + row * 3 + i]);
				rho[row] = add(rho[row], sum + bonus + time);
			}
		},
	},
	{ // Polynomials
		power: 0.165, factor: 1 / 4, milestoneSize: 25,
		upgrades: [
			['c₁', 5, 1.305, steps, { isFree: true }], ['c₂', 20, 3.75, 2], ['c₃', 2000, 2.468, 2], ['c₄', 1e4, 4.85, 3, { needs: [0, 1] }],
			['c₅', 1e8, 12.5, 5, { needs: [0, 2] }], ['c₆', 1e10, 58, 10, { needs: [0, 3] }], ['q₁', 1000, 100, steps], ['q₂', 1e4, 1000, 2],
		],
		milestones: [['another power of q', 3], ['c₁ exponent +0.15', 1], ['q̇ × 2', 3]],
		start: () => ({ q: 0 }),
		grow(play, time) {
			const { v: [c1, c2, c3, c4, c5, c6, q1, q2], m, rho, bonus } = play;
			// (1 + q)q̇ is constant, so (1 + q)² grows evenly
			const square = add(2 * add(play.q, 0), log10(2) * (1 + m[2]) + q1 + q2 + time);
			const q = play.q = subtract(square / 2, 0);
			let sum = add(c1 * (1 + 0.15 * m[1]) + c2, c3 + q);
			[c4, c5, c6].slice(0, m[0]).forEach((c, i) => (sum = add(sum, c + q * (i + 2))));
			rho[0] = add(rho[0], sum + bonus + time);
		},
	},
	{ // Logistic function
		power: 0.159, factor: 1, milestoneSize: 25,
		upgrades: [
			['q₁', 10, 1.61328, steps, { isFree: true }], ['q₂', 15, 64, 2], ['c₁', 1e6, 1.18099, stepsFrom1], ['c₂', 75, 4.53725, 2],
			['c₃', 1000, 8.85507e7, 2, { needs: [1, 1] }],
		],
		milestones: [['q₁ exponent +0.05', 3], ['the c₃ term', 1], ['c₃ exponent +0.05', 2, 1]],
		start: () => ({ q: 0 }),
		/** log10 of the highest q that c₂ and c₃ allow */
		maximum: ({ v, m }) => v[3] + (m[1] ? v[4] * (1 + 0.05 * m[2]) : 0),
		grow(play, time) {
			const { v: [q1, q2, c1, c2], m, rho, bonus } = play;
			const maximum = this.maximum(play);
			// the exact solution of the logistic equation: maximum / q - 1 shrinks exponentially
			const speed = 10 ** (c1 - 2 * c2 + maximum + time);
			play.q = maximum - add(0, subtract(maximum - play.q, 0) - speed / Math.LN10);
			rho[0] = add(rho[0], q1 * (1 + 0.05 * m[0]) + q2 + play.q + bonus + time);
		},
	},
	{ // Integral calculus
		power: 0.196, factor: 1 / 50, milestoneSize: 25,
		upgrades: [
			['q₁', 15, 3, steps, { isFree: true }], ['q₂', 500, 100, 2], ['r₁', 1e25, 1e5, steps, { needs: [0, 1] }], ['r₂', 1e30, 1e10, 2, { needs: [0, 1] }],
			['c₁', 10, 2, stepsFrom1], ['c₂', 100, 5, 2], ['c₃', 1e7, 1.255, steps], ['c₄', 1e25, 5e5, 2, { needs: [1, 1] }], ['c₅', 15, 3.9, 2, { needs: [2, 1] }],
		],
		milestones: [['the r dimension', 1], ['the c₄ term', 1], ['the c₅ term', 1, 0], ['c₁ exponent +0.05', 3]],
		start: () => ({ q: -Infinity, r: 0 }),
		grow(play, time) {
			const { v: [q1, q2, r1, r2, c1, c2, c3, c4, c5], m, rho, bonus } = play;
			const integral = () => {
				const { q, r } = play;
				let sum = add(c1 * (1 + 0.05 * m[3]) + c2 + q + r, c3 + 2 * q + r - log10(2));
				if (m[1]) sum = add(sum, c4 + 3 * q + r - log10(3));
				if (m[2]) sum = add(sum, c5 + q + 2 * r - log10(2));
				return sum;
			};
			// the C in the equation only takes off what was paid, so ρ grows by what the integral gains
			const before = integral();
			play.q = add(play.q, q1 + q2 + time);
			if (m[0]) play.r = add(play.r, r1 + r2 - 3 + time);
			rho[0] = add(rho[0], subtract(integral(), before) + bonus);
		},
	},
	{ // Numerical methods
		power: 0.152, factor: 1, milestoneSize: 25, currencies: 2,
		upgrades: [
			['q₁', 500, 1.51572, steps, { isFree: true }], ['c₁', 10, 1.275, stepsFrom1], ['c₂', 40, 8, 2], ['c₃', 1e5, 63, 2, { needs: [1, 1] }],
			['c₄', 10, 2.82, 2, { needs: [0, 1] }], ['c₅', 1e8, 60, 2, { needs: [2, 1] }], ['c₆', 100, 2.81, 2, { needs: [3, 1] }],
		],
		milestones: [['the ρ₂ dimension', 1], ['the c₃ term', 1], ['the c₅ term', 1, 0], ['the c₆ term', 1, 0], ['c₁ exponent +0.05', 3]],
		detail: 12000, // it reacts to every purchase, so it needs shorter steps than the others
		grow({ v: [q1, c1, c2, c3, c4, c5, c6], m, rho, bonus }, time) {
			const length = q1 + bonus + time;
			const [one, two] = rho;
			const next = (own, other, constant, root) => {
				if (m[3]) { // the part with 1/√ρ gets huge after spending all ρ, so this is its exact solution
					own = add(1.5 * own, log10(0.75) + c6 + Math.max(other, 0) / 2 + length) / 1.5;
				}
				return add(own, add(constant, root === null ? -Infinity : log10(1.5) + root + Math.max(own, 0) / 2) + length);
			};
			rho[0] = next(one, two, c1 * (1 + 0.05 * m[4]) + c2, m[1] ? c3 : null);
			if (m[0]) rho[1] = next(two, one, c4, m[2] ? c5 : null);
		},
	},
	{ // Chaos theory
		power: 0.15, factor: 1, milestoneSize: 20,
		upgrades: [
			['c₁', 10, 1.5172, steps, { isFree: true }], ['c₂', 20, 64, 2], ['c₃', 100, 3 ** 1.15, 3], ['c₄', 100, 5 ** 1.15, 5], ['c₅', 100, 7 ** 1.15, 7],
		],
		milestones: [['the next attractor', 2], ['c₃ exponent +0.05', 3], ['c₄ exponent +0.05', 3], ['c₅ exponent +0.05', 3]],
		grow({ v, m, rho, bonus }, time) {
			const speed = averageSpeed(m[0], [1, 2, 3].map(i => v[1 + i] * (1 + 0.05 * m[i])));
			rho[0] = add(rho[0], v[0] + v[1] - 2 + speed + bonus + time);
		},
	},
].map(theory => ({
	currencies: 1, detail: 3000, start: () => ({}), ...theory,
	upgrades: theory.upgrades.map(upgrade),
	milestones: theory.milestones.map(([text, max, needs = null]) => ({ text, max, needs })),
}));

const maxMilestones = theory => theory.milestones.reduce((sum, { max }) => sum + max, 0);

/** How many milestones there are to spend at a τ. */
const milestonesAt = (theory, tau) => Math.min(maxMilestones(theory), Math.max(0, Math.floor(tau / theory.milestoneSize + 1e-9)));

/** The bonus for a last publication at τ. Never less than 1. */
const publicationBonus = (theory, tau) => Math.max(0, log10(theory.factor) + theory.power * tau);

/* ---------- Playing ---------- */

const isAvailable = ({ m }, { needs }) => !needs || m[needs[0]] >= needs[1];

/** The price of the next level. */
const nextPrice = ({ levels, theory }, i) => {
	const { price, growth, isFree } = theory.upgrades[i];
	return isFree ? (levels[i] === 0 ? -Infinity : price + growth * (levels[i] - 1)) : price + growth * levels[i];
};

/** A theory right after a publication at τ. extraBonus: from research 9. */
function startPlay(theory, tau, milestones, extraBonus) {
	return {
		theory, ...theory.start(),
		levels: theory.upgrades.map(() => 0),
		v: theory.upgrades.map(({ value }) => value(0)),
		m: [...milestones],
		rho: Array.from({ length: theory.currencies }, () => -Infinity),
		tau,
		bonus: publicationBonus(theory, tau) + extraBonus,
	};
}

/** What the most levels that can be paid cost: { amount, cost }, or null. */
function affordable(play, i, most = Infinity) {
	const { growth, rho } = play.theory.upgrades[i];
	const price = nextPrice(play, i);
	if (price === -Infinity) return { amount: 1, cost: price };
	const money = play.rho[rho];
	if (price > money) return null;
	const rest = log10(10 ** growth - 1);
	const amount = Math.max(1, Math.min(most, Math.floor(add(money - price + rest, 0) / growth + 1e-9)));
	const cost = Math.min(money, price + subtract(growth * amount, 0) - rest);
	return { amount, cost };
}

function buy(play, i, most) {
	const deal = affordable(play, i, most);
	if (!deal) return false;
	const { rho, value } = play.theory.upgrades[i];
	play.rho[rho] = subtract(play.rho[rho], deal.cost);
	play.levels[i] += deal.amount;
	play.v[i] = value(play.levels[i]);
	return true;
}

/** Buys as much as possible of these upgrades, the cheapest first. */
function buyAll(play, list) {
	list.map(i => ({ i, deal: affordable(play, i) }))
		.filter(({ deal }) => deal)
		.sort((a, b) => a.deal.cost - b.deal.cost || b.i - a.i)
		.forEach(({ i }) => {
			do buy(play, i); while (play.levels[i] === 1 && affordable(play, i)); // the first level may have been free
		});
}

function passTime(play, seconds) {
	play.theory.grow(play, log10(seconds));
	play.tau = Math.max(play.tau, play.rho[0]);
}
