import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8');
const CONFIG = JSON.parse(read('../index.html').match(/^const CONFIG = (.*);$/m)[1]);
const Tutor = runInNewContext(`${read('../src/tutor.js')}\nTutor`, {CONFIG});
const stage = CONFIG.curriculum.stages.find(stage => stage.size === 8);
const skill = 'loops';
const actions = CONFIG.curriculum.routes[skill].flatMap((tierFamilies, tier) => {
  const [, variants] = tierFamilies.findLast(([minimum]) => minimum <= stage.size);
  return Array.from(new Set(variants.map(([repeat, motif]) => repeat * motif.length)), routeSteps =>
    ({skill, tier, routeSteps, size: stage.size}));
});
const students = 360;
const opportunities = 12;
const context = {actions, target: stage.target};
const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));

function simulate(horizon) {
  let rng = 993;
  function random() {
    rng = (Math.imul(1664525, rng) + 1013904223) >>> 0;
    return rng / 2 ** 32;
  }
  const totals = {successes: 0, brier: 0, staticBrier: 0, finalKnown: 0, routeSteps: 0};
  for (let student = 0; student < students; student++) {
    let belief = 0.45;
    let known = random() < belief;
    const responseShift = (random() - 0.5) * 0.24;
    const learningRate = 0.65 + random() * 0.70;
    let support = 0;
    let previousTier = 1;
    for (let attempt = 0; attempt < opportunities; attempt++) {
      const options = actions.filter(board => Math.abs(board.tier - previousTier) <= 1);
      const pick = Tutor.rank({belief, support}, options, context, horizon)[0];
      const board = pick.board;
      const item = Tutor.itemModel(board);
      const actualSuccess = clamp((known ? 1 - item.slip : item.guess) + responseShift, 0.03, 0.97);
      const solved = random() < actualSuccess;
      const learns = random() < item.learn * learningRate;
      totals.successes += solved;
      totals.brier += (pick.probability - Number(solved)) ** 2;
      totals.staticBrier += (Tutor.successProbability(0.45, item) - Number(solved)) ** 2;
      totals.routeSteps += board.routeSteps;
      known ||= learns;
      belief = Tutor.update(belief, item, solved);
      previousTier = board.tier;
      support = solved ? support / 2 : Math.max(0.04, support);
    }
    totals.finalKnown += known;
  }
  const trials = students * opportunities;
  return {
    firstRunSuccess: (totals.successes / trials).toFixed(3),
    trackedBrier: (totals.brier / trials).toFixed(3),
    fixedPriorBrier: (totals.staticBrier / trials).toFixed(3),
    finalSimulatedMastery: (totals.finalKnown / students).toFixed(3),
    averageRouteMoves: (totals.routeSteps / trials).toFixed(1),
  };
}

console.log(`Toy assessment: ${students} simulated learners, ${opportunities} loop practice opportunities each on an 8×8 grid.`);
console.table({'One-step planner': simulate(1), 'Three-step planner': simulate(Tutor.horizon)});
