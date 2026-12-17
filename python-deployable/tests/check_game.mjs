import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8');
const CONFIG = JSON.parse(read('../index.html').match(/^const CONFIG = (.*);$/m)[1]);
const {Tutor, Game} = runInNewContext(`${read('../src/tutor.js')}\n${read('../src/game.js')}\n({Tutor, Game})`, {CONFIG});
const curriculum = CONFIG.curriculum;
let seed = 83;
function random() {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return seed / 2 ** 32;
}

const example = {guess: 0.25, slip: 0.10, learn: 0.12};
const belief = 0.4;
const probability = Tutor.successProbability(belief, example);
const close = (actual, expected) => assert(Math.abs(actual - expected) < 1e-10, `${actual} differs from ${expected}`);
close(probability, 0.51);
close(Tutor.posterior(belief, example, true), 0.36 / 0.51);
close(Tutor.posterior(belief, example, false), 0.04 / 0.49);
close(probability * Tutor.update(belief, example, true) + (1 - probability) * Tutor.update(belief, example, false),
  belief + (1 - belief) * example.learn);

const actions = [6, 10, 20].map((routeSteps, tier) => ({skill: 'movement', size: 9, routeSteps, tier}));
const state = {belief: 0.54, support: 0};
const context = {actions, target: 0.75};
assert.equal(Tutor.rank(state, actions, context, 1)[0].board.tier, 1);
assert.equal(Tutor.rank(state, actions, context, 3)[0].board.tier, 0);
const struggling = Tutor.supportFor({lastFailure: 'skill', lastFirstSolved: false, gains: []});
const recovered = Tutor.supportFor({lastFailure: 'skill', lastFirstSolved: false, gains: [0.8]});
assert(struggling.adjustment > recovered.adjustment);
assert(Tutor.adjustedTarget(context.target, struggling.adjustment) > context.target);

let boards = 0;
for (const skill of Game.skills) {
  for (const stage of curriculum.stages) {
    for (let tier = 0; tier < 3; tier++) {
      for (let run = 0; run < 80; run++) {
        const {board, solution} = Game.buildLevel(skill, tier, stage.size, random);
        const result = Game.run(board, solution);
        assert.equal(result.solved, true, `${skill}, size ${stage.size}, tier ${tier}: ${result.feedback || result.invalid}`);
        assert.equal(result.progress, 1);
        assert.equal(new Set(board.beacons.map(point => JSON.stringify(point))).size, board.beacons.length);
        assert(board.rocks.every(point => point.every(value => value >= 0 && value < stage.size)));
        boards++;
      }
    }
  }
}

const gates = Game.emptyHistory();
for (const stage of curriculum.stages.slice(1)) {
  gates.activeSeconds = stage.minutes * 60 - 1;
  gates.completed = stage.solves;
  assert(Game.stageFor(gates).size < stage.size);
  gates.activeSeconds++;
  gates.completed--;
  assert(Game.stageFor(gates).size < stage.size);
  gates.completed++;
  assert.equal(Game.stageFor(gates).size, stage.size);
}

const clock = Game.playClock(0);
assert.equal(clock.interact(2_000, true), 0);
assert.equal(clock.interact(32_000, true), 30);
assert.equal(clock.interact(152_000, true), 90);
assert.equal(clock.pause(162_000, true), 10);
assert.equal(clock.pause(600_000, false), 0);
assert.equal(clock.interact(630_000, true), 0);

const history = Game.emptyHistory();
const {board, solution} = Game.buildLevel('movement', 0, 5, random);
const first = Game.run(board, {main: [{type: 'left'}], trail: []});
const last = Game.run(board, solution);
Game.observeFirst(history, board, first.solved);
const afterFailure = history.skills.movement.mastery;
Game.archive(history, {board, number: 1, first, last, attempts: 2, isSolved: true, lastFailure: first.failure});
assert.equal(history.skills.movement.mastery, afterFailure);
assert.equal(history.skills.movement.completed, 1);
assert.equal(history.skills.movement.lastFailure, 'beacons');
assert.equal(history.skills.movement.gains[0], 1);
assert.equal(history.skills.loops.mastery, Tutor.initial('loops'));

const legacyHistory = Game.emptyHistory();
const legacyRound = {board, number: 1, first, last, isSolved: true, program: solution};
legacyHistory.skills.movement.wins = 4;
legacyHistory.skills.movement.completed = 4;
legacyHistory.activeSeconds = 300;
const upgraded = Game.restoreV2({version: 2, history: legacyHistory, round: legacyRound});
assert.equal(upgraded.version, 3);
assert.equal(upgraded.round.decision.setup, 'resumed');
assert.equal(upgraded.history.skills.movement.completed, 4);
assert.equal(upgraded.history.activeSeconds, 300);
assert.equal(upgraded.history.skills.movement.mastery, afterFailure);
assert.equal(upgraded.round.program, solution);

const endless = Game.emptyHistory();
let selection = Game.choose(endless, random);
assert.equal(selection.board.tier, 0);
assert.equal(selection.board.size, 5);
const observed = new Set([5]);
const concepts = new Set();
for (let number = 1; number <= 800; number++) {
  const result = {solved: true, progress: 1};
  const skill = selection.board.skill;
  concepts.add(skill);
  Game.observeFirst(endless, selection.board, result.solved);
  endless.activeSeconds += 75;
  Game.archive(endless, {board: selection.board, number, first: result, last: result, attempts: 1,
    isSolved: true, lastFailure: ''});
  selection = Game.choose(endless, random);
  observed.add(selection.board.size);
  assert(Number.isFinite(selection.decision.predicted));
  assert(endless.skills[skill].mastery >= 0 && endless.skills[skill].mastery <= 1);
}
assert.deepEqual([...observed], [5, 6, 7, 8, 9, 10]);
assert.equal(concepts.size, 3);
assert.equal(endless.completed, 800);
for (const skill of Game.skills) assert(endless.skills[skill].seen.length <= 12);
console.log(`Verified Bayes updates, lookahead changes, migration, retries, both pacing gates, ${boards} solutions and 800 adaptive assignments.`);
