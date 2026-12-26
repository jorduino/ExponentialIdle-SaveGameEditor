/*
 * Finds the best permanent variable levels for a number of stars.
 *
 * Uses the formulas from https://exponential-idle.fandom.com/wiki/Instructions:
 * - buying level n of a variable, or of its factor upgrade, costs 2^(2^(growth * (n - 1) + offset))
 * - permanent level n costs floor(price * (n - 1) * e^(price * (n - 1) / 200) + 1) stars
 * - a variable is worth level * 2^doublings, plus its factor times the next variable (to the power of an exponent).
 *   All power ends up in y, the first variable, so that is what gets maximized.
 */
'use strict';

const PERMANENT_VARIABLES = [
	// name, growth, offset, price, offset of the upgrade for the factor that this variable is multiplied by
	['y', 0.5, -4.143474048424998, 1, null],
	['z', 0.625, -3.1709615006770515, 0.27, 0.7336524096644791],
	['s', 0.78125, 1.732020845644619, 0.09, 2.7382112580862277],
	['u', 0.8931739295455593, 15.973438351860704, 0.1, 16.973438351860707],
	['v', 1.0211323755774153, 35.10114920824737, 0.12, 36.10114920785727],
	['w', 1.16742248509526, 62.78631425389338, 0.17, 63.786314253893394],
	['α', 1.3346705004190407, 99.28201254141936, 0.22, 100.28201254141943],
	['β', 1.459278106369075, 144.78860583366378, 0.5, 145.78860583366372],
	['γ', 1.6315225219592102, 199.47274109054294, 0.7, 200.47274109054277],
	['δ', 1.865258729062898, 263.4775066411068, 0.9, 264.47750664110686],
	['ε', 2.085422656904751, 336.92853801096174, 2, 337.92853801096135],
	['ζ', 2.384185791015625, 512.6072746595227, 3, 513.6072746595223],
	['η', 2.725750517411985, 727.2885715481912, 4, 728.2885715481901],
	['θ', 3.1162487047650607, 849.4650465308255, 4.5, 850.4650465308251],
	['ι', 3.407188146764981, 1123.859483302632, 6, 1124.859483302631],
	['κ', 3.9832092821269787, 1438.7509481751554, 7, 1439.7509481751538],
	['λ', 4.453363361722031, 1794.6202607002178, 8, 1795.620260700215],
	['ν', 5.206251464550825, 2191.902179662476, 9, 2192.9021796624766],
	['ξ', 5.820766091346741, 2630.993842401342, 10, 2631.993842401341],
].map(([name, growth, offset, price, factorOffset], i) => ({
	name, growth, offset, price, factorOffset, factorGrowth: 2 * 1.1 ** i,
}));

/** The level that can be bought when f(t) = 10^10^logF. */
function affordableLevel(growth, offset, logF) {
	const cost = (logF + Math.log10(Math.log2(10))) * Math.log2(10); // log2(log2(f(t)))
	return Math.max(0, Math.floor((cost - offset) / growth) + 1);
}

/** How many times a variable has doubled at a level. */
function doublings(level) {
	const steps = (start, end, size) => Math.floor(Math.max(0, Math.min(level, end) - start) / size);
	return (level >= 10) + steps(0, 1500, 25) + steps(1500, 6000, 50) + steps(6000, 10000, 100)
		+ steps(10000, 24000, 200) + steps(24000, Infinity, 400);
}

const logPower = level => Math.log2(level) + doublings(level);

const logAdd = (a, b) => (a === b ? a + 1 : Math.max(a, b) + Math.log2(1 + 2 ** -Math.abs(a - b)));

/** Describes the variables at a point in the game. Numbers are too big to calculate with directly, so everything is a log2. */
function variableState(logF, exponentLevel) {
	return PERMANENT_VARIABLES.map((variable, i) => ({
		price: variable.price,
		level: affordableLevel(variable.growth, variable.offset, logF),
		// How this variable is carried into the one before it. Every 2 levels of the ψ upgrade add 0.08 to one exponent, starting with z.
		factor: i ? Math.log2(1 + affordableLevel(variable.factorGrowth, variable.factorOffset, logF)) : 0,
		exponent: i ? 1 + 0.04 * Math.max(0, Math.min(2, exponentLevel - 2 * (i - 1))) : 1,
	}));
}

/** The log2 of the total power, and of how much one unit of each variable's power adds to it (relative to the total). */
function evaluatePower(variables, permanentLevels) {
	const totals = [];
	for (let i = variables.length - 1; i >= 0; i--) {
		const own = logPower(variables[i].level + permanentLevels[i]);
		const next = variables[i + 1];
		totals[i] = next ? logAdd(own, next.factor + next.exponent * totals[i + 1]) : own;
	}
	let weight = -totals[0];
	const weights = variables.map(({ factor, exponent }, i) => {
		weight += factor;
		if (exponent !== 1) weight += Math.log2(exponent) + (exponent - 1) * totals[i]; // derivative of total^exponent
		return weight;
	});
	return { total: totals[0], weights };
}

/** Every affordable number of permanent levels for a variable, with its price in stars and what it adds to the total power. */
function permanentLevelOptions({ price, level }, weight, stars) {
	const base = 2 ** (logPower(level) + weight);
	const options = [];
	for (let levels = 0, cost = 0; cost <= stars; levels++) {
		options.push({
			levels, cost,
			gain: 2 ** (logPower(level + levels) + weight) - base,
			isDoubling: levels === 0 || doublings(level + levels) > doublings(level + levels - 1),
		});
		cost += Math.floor(price * levels * Math.exp(price * levels / 200) + 1);
	}
	return options;
}

/** The steps between the most efficient options, each step adding less per star than the one before. */
function efficientSteps(options) {
	const hull = [];
	const slope = (a, b) => (b.gain - a.gain) / (b.cost - a.cost);
	for (const option of options) {
		while (hull.length > 1 && slope(hull.at(-2), hull.at(-1)) <= slope(hull.at(-1), option)) hull.pop();
		hull.push(option);
	}
	return hull.slice(1).map((option, i) => ({ cost: option.cost - hull[i].cost, gain: option.gain - hull[i].gain }));
}

/** Returns a function with an upper limit for what these variables can add for a number of stars (by allowing partial steps). */
function gainLimit(groups) {
	const steps = groups.flatMap(efficientSteps).sort((a, b) => b.gain / b.cost - a.gain / a.cost);
	const costs = [groups.reduce((total, options) => total + options[0].cost, 0)];
	const gains = [groups.reduce((total, options) => total + options[0].gain, 0)];
	for (const { cost, gain } of steps) {
		costs.push(costs.at(-1) + cost);
		gains.push(gains.at(-1) + gain);
	}
	return stars => {
		if (stars < costs[0]) return -Infinity;
		let low = 0;
		let high = costs.length;
		while (high - low > 1) {
			const middle = (low + high) >> 1;
			if (costs[middle] <= stars) low = middle;
			else high = middle;
		}
		return gains[low] + (low < steps.length ? steps[low].gain * (stars - costs[low]) / steps[low].cost : 0);
	};
}

const SEARCHES = [{ width: 4000, onlyDoublings: true }, { width: 1000 }, { width: 4000 }];
const NEARBY_LEVELS = [1, -1, 2, -2];

/** Keeps the combination with the highest limit in every price range. */
function mostPromising(combinations, rangeSize) {
	const ranges = new Map();
	for (const combination of combinations) {
		const range = Math.floor(combination.cost / rangeSize);
		if (!(ranges.get(range)?.limit >= combination.limit)) ranges.set(range, combination);
	}
	return [...ranges.values()];
}

/** Finds the best options for every two variables, given the options of the others, until nothing improves. */
function improvePairs(groups, chosen, stars) {
	let left = stars - chosen.reduce((used, { cost }) => used + cost, 0);
	for (let improved = true; improved;) {
		improved = false;
		for (let i = 0; i < groups.length; i++) {
			for (let j = i + 1; j < groups.length; j++) {
				const budget = left + chosen[i].cost + chosen[j].cost;
				let gain = chosen[i].gain + chosen[j].gain;
				let k = groups[j].length - 1;
				for (const option of groups[i]) {
					if (option.cost > budget) break;
					while (groups[j][k].cost > budget - option.cost) k--;
					if (option.gain + groups[j][k].gain > gain + 1e-12) {
						gain = option.gain + groups[j][k].gain;
						chosen[i] = option;
						chosen[j] = groups[j][k];
						improved = true;
					}
				}
				left = budget - chosen[i].cost - chosen[j].cost;
			}
		}
	}
	return chosen;
}

/**
 * Picks one option per variable, with the highest total gain that the stars can pay for.
 * Adds the variables one at a time and only keeps the most promising combinations, then improves the result
 * by choosing again for every two variables, and by trying a few more or fewer levels of the expensive ones.
 */
function chooseOptions(groups, stars) {
	let best = null;
	const improve = (choices, settings) => {
		// Every search rules out what can't beat the result so far, which leaves room for the next one to look more closely
		const found = searchCombinations(choices, stars, best ? sumOfGains(best) + 1e-9 : -1, settings);
		if (found) best = improvePairs(groups, found, stars);
	};
	SEARCHES.forEach(settings => improve(groups, settings));

	// One level of the most expensive variables can cost as much as everything else, so try a few more and fewer of them
	const expensive = best.map(({ cost }, i) => ({ cost, i })).sort((a, b) => b.cost - a.cost).slice(0, 3);
	for (const { i } of expensive) {
		for (const change of NEARBY_LEVELS) {
			const option = groups[i][best[i].levels + change];
			if (option) improve(groups.with(i, [option]), { width: 1000 });
		}
	}
	return best;
}

const sumOfGains = options => options.reduce((total, { gain }) => total + gain, 0);

/** Returns the best combination it can find that adds more than `minimum`, or null. */
function searchCombinations(groups, stars, minimum, { width, onlyDoublings }) {
	// Variables that matter most go first, so that hopeless combinations are dropped early
	const order = groups.map((options, i) => ({ options, i, most: options.at(-1).gain })).sort((a, b) => b.most - a.most);
	const limits = order.map((_, i) => gainLimit(order.slice(i + 1).map(({ options }) => options)));

	let combinations = [{ cost: 0, gain: 0 }];
	order.forEach(({ options }, i) => {
		const extended = [];
		for (const previous of combinations) {
			for (const option of options) {
				if (onlyDoublings && !option.isDoubling) continue;
				const cost = previous.cost + option.cost;
				if (cost > stars) break;
				const gain = previous.gain + option.gain;
				const limit = gain + limits[i](stars - cost);
				if (limit > minimum) extended.push({ previous, option, cost, gain, limit });
			}
		}
		// Drop combinations that cost more than another without adding more
		extended.sort((a, b) => a.cost - b.cost || b.gain - a.gain);
		let highest = -1;
		combinations = extended.filter(({ gain }) => gain > highest && (highest = gain, true));
		if (combinations.length > width) combinations = mostPromising(combinations, stars / width);
	});
	if (!combinations.length) return null;

	const chosen = [];
	let at = combinations.reduce((best, combination) => (combination.gain > best.gain ? combination : best));
	for (let k = order.length - 1; k >= 0; k--, at = at.previous) chosen[order[k].i] = at.option;
	return chosen;
}

/** Returns the best number of permanent levels per variable, and how many stars they cost. */
function optimalPermanentLevels(logF, stars, exponentLevel = 0) {
	const variables = variableState(logF, exponentLevel);
	let best = { levels: variables.map(() => 0), used: 0 };
	best.total = evaluatePower(variables, best.levels).total;
	// Gains are exact while every exponent is 1. Otherwise they depend slightly on the solution, so repeat until it stops improving.
	for (let i = 0; i < 10; i++) {
		const { weights } = evaluatePower(variables, best.levels);
		const chosen = chooseOptions(variables.map((variable, j) => permanentLevelOptions(variable, weights[j], stars)), stars);
		const levels = chosen.map(option => option.levels);
		const { total } = evaluatePower(variables, levels);
		if (!(total > best.total)) break;
		best = { levels, used: chosen.reduce((used, { cost }) => used + cost, 0), total };
	}
	return { levels: best.levels, used: best.used };
}
