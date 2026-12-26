// The site uses plain <script> files, so the tests load them the same way a browser does.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const files = ['crypto', 'save', 'stars', 'optimizers', 'theories', 'simulate'];
const names = `{ encrypt, decrypt, loadSave, exportSave, UserError, parseBig, formatBig, makeBig, bigToNumber, bigLog10, bigLogLog10,
	describeValue, childText, childFromText, theorySection, theoryList, withTheorySection, withTheoryListItem, groupKeys, keyToWords, numberedKeys,
	getValue, setValue, addOfflineWeek, optimizeStudents, distributeStudents, phiResearchCost, studentBoosts, optimizeStars, starShopCost, totalStars,
	PERMANENT_VARIABLES, doublings, variableState, evaluatePower, optimalPermanentLevels,
	THEORIES, startPlay, passTime, buy, buyAll, nextPrice, milestonesAt, milestonePlans, publicationBonus, averageSpeed, finish, finishSlowly,
	simulationInputs, simulateTheory, playRun }`;
const source = files.map(file => fs.readFileSync(path.join(__dirname, '../docs/js', `${file}.js`), 'utf8')).join('\n');
module.exports = vm.runInThisContext(`(() => { ${source}\nreturn ${names}; })()`);
