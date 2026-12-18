'use strict';

const Tutor = (settings => {
  const {planner, skills} = settings;
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  function initial(skill) {
    return skills[skill].initial;
  }

  function itemModel(board) {
    const skill = skills[board.skill];
    const steps = (board.routeSteps + (board.shortestSteps ?? board.routeSteps)) / 2;
    const burden = Math.min(0.24, 0.007 * Math.max(0, steps - 2) + 0.006 * (board.size - 5));
    return {
      guess: clamp(skill.guess[board.tier] - 0.60 * burden, 0.03, 0.80),
      slip: clamp(skill.slip[board.tier] + 0.38 * burden, 0.02, 0.40),
      learn: skill.learn[board.tier],
    };
  }

  function successProbability(belief, item) {
    return belief * (1 - item.slip) + (1 - belief) * item.guess;
  }

  function posterior(belief, item, solved) {
    const knownLikelihood = solved ? 1 - item.slip : item.slip;
    const unknownLikelihood = solved ? item.guess : 1 - item.guess;
    const knownWeight = belief * knownLikelihood;
    return knownWeight / (knownWeight + (1 - belief) * unknownLikelihood);
  }

  function update(belief, item, solved) {
    const inferred = posterior(belief, item, solved);
    return inferred + (1 - inferred) * item.learn;
  }

  function recordTiming(board, seconds, solved, reference) {
    const steps = board.shortestSteps ?? board.routeSteps;
    const referenceSeconds = 8 + 3 * steps + 5 * board.tier + (board.skill === 'movement' ? 0 : 8);
    let baseline = 1;
    if (reference.length >= 2) {
      const recent = reference.toSorted((a, b) => a - b);
      const middle = Math.floor(recent.length / 2);
      const median = recent.length % 2 ? recent[middle] : (recent[middle - 1] + recent[middle]) / 2;
      baseline = 0.4 + 0.6 * median;
    }
    const expected = referenceSeconds * baseline;
    const ratio = seconds / expected;
    const adjustment = clamp(planner.solveTimeWeight * Math.log(ratio), solved ? -0.14 : 0, 0.20);
    return {seconds, expected, adjustment, normalized: clamp(seconds / referenceSeconds, 0.45, 2.5)};
  }

  function supportFor(profile, timing = null) {
    const retryGain = profile.gains.length
      ? profile.gains.reduce((sum, change) => sum + change, 0) / profile.gains.length : null;
    const failure = profile.lastFirstSolved ? 0 : (planner.failureSupport[profile.lastFailure] ?? 0);
    const adjustment = failure - planner.retryWeight * (retryGain ?? 0) + (timing?.adjustment ?? 0);
    return {adjustment: clamp(adjustment, -0.19, 0.24), retryGain};
  }

  function adjustedTarget(target, support) {
    return clamp(target + support, 0.60, 0.94);
  }

  function actionValue(state, board, context, horizon) {
    const item = itemModel(board);
    const probability = successProbability(state.belief, item);
    const afterSuccess = update(state.belief, item, true);
    const afterFailure = update(state.belief, item, false);
    const gain = probability * afterSuccess + (1 - probability) * afterFailure - state.belief;
    const target = adjustedTarget(context.target, state.support);
    const immediate = planner.learningWeight * gain - planner.challengeWeight * (probability - target) ** 2
      - planner.failureCost * (1 - probability);
    const nextBoards = context.actions.filter(option => Math.abs(option.tier - board.tier) <= 1);
    let value = immediate;
    if (horizon > 1 && nextBoards.length) {
      const nextValue = nextState => Math.max(...nextBoards.map(option =>
        actionValue(nextState, option, context, horizon - 1).value));
      // Future retry details are unknown. Use a small support response to a failed first run.
      const continuationAfterSuccess = nextValue({belief: afterSuccess, support: state.support / 2});
      const continuationAfterFailure = nextValue({belief: afterFailure, support: Math.max(0.04, state.support)});
      value += planner.discount * (probability * continuationAfterSuccess + (1 - probability) * continuationAfterFailure);
    }
    return {board, probability, gain, immediate, value};
  }

  function rank(state, boards, context, horizon = planner.horizon) {
    return boards.map(board => actionValue(state, board, context, horizon))
      .sort((a, b) => b.value - a.value || a.board.tier - b.board.tier);
  }

  return {initial, itemModel, successProbability, posterior, update, recordTiming, supportFor, adjustedTarget, rank,
    horizon: planner.horizon};
})(CONFIG.tutor);
