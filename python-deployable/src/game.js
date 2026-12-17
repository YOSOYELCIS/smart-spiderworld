'use strict';

const Game = (curriculum => {
  const skills = ['movement', 'loops', 'procedures'];
  const tiers = ['Guided', 'Practice', 'Stretch'];
  const moves = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const maxBlocks = 48;
  const maxDepth = 3;
  const maxActions = 160;

  function same(a, b) {
    return a[0] === b[0] && a[1] === b[1];
  }

  function variantsFor(skill, tier, size) {
    return curriculum.routes[skill][tier].findLast(([minimum]) => size >= minimum)[1];
  }

  function buildLevel(skill, tier, size, random = Math.random, variant) {
    const variants = variantsFor(skill, tier, size);
    const [repeats, motif] = variant ?? variants[Math.floor(random() * variants.length)];
    const rotation = Math.floor(random() * 4);
    const reflection = random() < 0.5 ? 1 : -1;
    const headings = Array.from(motif, step => (rotation + reflection * 'NESW'.indexOf(step) + 4) % 4);
    const path = [[0, 0]];
    for (let i = 0; i < repeats; i++) {
      for (const heading of headings) {
        const [x, y] = path.at(-1);
        const [dx, dy] = moves[heading];
        path.push([x + dx, y + dy]);
      }
    }
    const xs = path.map(point => point[0]);
    const ys = path.map(point => point[1]);
    const xOffset = -Math.min(...xs) + Math.floor(random() * (size - Math.max(...xs) + Math.min(...xs)));
    const yOffset = -Math.min(...ys) + Math.floor(random() * (size - Math.max(...ys) + Math.min(...ys)));
    const route = path.map(([x, y]) => [x + xOffset, y + yOffset]);
    const finish = route.length - 1;
    let markers;
    if (skill === 'movement') {
      markers = [Math.floor(finish / 2)];
      if (tier === 1) markers.push(finish - 1);
      if (tier === 2) markers = [0.25, 0.5, 0.75, 0.9].map(fraction => Math.floor(finish * fraction));
    } else {
      markers = Array.from({length: repeats - 1}, (_, i) => (i + 1) * motif.length);
      if (tier > 0) markers.unshift(1);
      if (tier === 2) markers.push(finish - 1);
    }
    const free = [];
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (!route.some(point => same(point, [x, y]))) free.push([x, y]);
      }
    }
    const rocks = [];
    for (let i = 0; i < size + tier * 3 - 1; i++) {
      rocks.push(free.splice(Math.floor(random() * free.length), 1)[0]);
    }
    const board = {
      skill, tier, size, start: route[0], dock: route.at(-1), routeSteps: finish,
      beacons: markers.map(index => route[index]), rocks,
    };
    const blocks = [];
    let facing = 0;
    function turnTo(heading) {
      const change = (heading - facing + 4) % 4;
      if (change === 3) blocks.push({type: 'left'});
      else for (let i = 0; i < change; i++) blocks.push({type: 'right'});
      facing = heading;
    }
    for (const heading of headings) {
      turnTo(heading);
      blocks.push({type: 'forward'});
    }
    if (repeats > 1) turnTo(0);
    const solution = {main: blocks, trail: []};
    if (skill === 'loops') solution.main = [{type: 'repeat', count: repeats, body: blocks}];
    if (skill === 'procedures') {
      solution.main = Array.from({length: repeats}, () => ({type: 'call'}));
      solution.trail = blocks;
    }
    return {board, solution};
  }

  function blockCount(list) {
    return list.reduce((total, block) => total + 1 + (block.type === 'repeat' ? blockCount(block.body) : 0), 0);
  }

  function validate(program) {
    if (!program.main.length) return 'Add a block to your program first.';
    if (blockCount(program.main) + blockCount(program.trail) > maxBlocks) return `Use up to ${maxBlocks} blocks.`;
    function check(list, inTrail, depth) {
      for (const block of list) {
        if (block.type === 'repeat') {
          if (depth >= maxDepth) return `Use up to ${maxDepth} nested Repeat blocks.`;
          if (!block.body.length) return 'Put a block inside each Repeat before running.';
          if (block.count < 2 || block.count > 6 || !Number.isInteger(block.count)) return 'Repeat can run 2 to 6 times.';
          const issue = check(block.body, inTrail, depth + 1);
          if (issue) return issue;
        }
        if (block.type === 'call') {
          if (inTrail) return 'Put Call Trail in your program outside the Trail definition.';
          if (!program.trail.length) return 'Add blocks to the Trail tab before you call it.';
        }
      }
      return '';
    }
    return check(program.main, false, 0) || check(program.trail, true, 0);
  }

  function run(board, program) {
    const invalid = validate(program);
    if (invalid) return {invalid};
    let position = board.start;
    let facing = 0;
    let visited = 0;
    let forward = 0;
    let movingRepeat = false;
    let movingCalls = 0;
    let actions = 0;
    let failure = '';
    let feedback = '';
    let blocked = null;
    const trace = [];
    const record = () => trace.push({position, facing, visited});
    record();

    function execute(list) {
      for (const block of list) {
        if (failure) return;
        if (++actions > maxActions) {
          failure = 'limit';
          feedback = 'The program ran for a long time. Try fewer blocks or repeats.';
          return;
        }
        if (block.type === 'forward') {
          const destination = [position[0] + moves[facing][0], position[1] + moves[facing][1]];
          const edge = destination.some(n => n < 0 || n >= board.size);
          if (edge || board.rocks.some(rock => same(rock, destination))) {
            failure = 'collision';
            blocked = edge ? null : destination;
            feedback = edge ? 'The spider reached the edge. Turn before moving off the grid.' : 'The spider hit a rock. Try a turn or a different route.';
            return;
          }
          forward++;
          position = destination;
          if (visited < board.beacons.length && same(position, board.beacons[visited])) visited++;
          record();
        } else if (block.type === 'left' || block.type === 'right') {
          facing = (facing + (block.type === 'left' ? 3 : 1)) % 4;
          record();
        } else if (block.type === 'repeat') {
          let movingIterations = 0;
          for (let i = 0; i < block.count && !failure; i++) {
            const before = forward;
            execute(block.body);
            if (!failure && forward > before) movingIterations++;
          }
          if (movingIterations >= 2) movingRepeat = true;
        } else if (block.type === 'call') {
          const before = forward;
          execute(program.trail);
          if (!failure && forward > before) movingCalls++;
        }
      }
    }

    execute(program.main);
    const requiresConcept = board.skill !== 'movement';
    const usedConcept = board.skill === 'loops' ? movingRepeat : movingCalls >= 2;
    if (!failure) {
      if (visited < board.beacons.length) {
        failure = 'beacons';
        feedback = `Light beacon ${visited + 1} next. Follow the numbers in order.`;
      } else if (!same(position, board.dock)) {
        failure = 'dock';
        feedback = 'All beacons are lit. Finish on the dock.';
      } else if (requiresConcept && !usedConcept) {
        failure = 'skill';
        feedback = board.skill === 'loops' ? 'Use Repeat to move in at least two iterations.' : 'Add a route to Trail and call it at least twice.';
      }
    }
    const solved = !failure;
    const achieved = visited + Number(requiresConcept && usedConcept) + Number(solved);
    const total = board.beacons.length + Number(requiresConcept) + 1;
    return {solved, failure, feedback: feedback || 'Puzzle solved!', trace, blocked, visited, achieved, total, progress: achieved / total};
  }

  function playClock(start) {
    const idleLimit = 90_000;
    let lastAction = null;
    let checkpoint = start;

    function accrue(now, visible) {
      const elapsed = visible && lastAction !== null
        ? Math.max(0, Math.min(now, lastAction + idleLimit) - checkpoint) : 0;
      checkpoint = now;
      return elapsed / 1000;
    }

    return {
      interact(now, visible) {
        const seconds = accrue(now, visible);
        if (visible) lastAction = now;
        return seconds;
      },
      pause(now, wasVisible) {
        const seconds = accrue(now, wasVisible);
        lastAction = null;
        return seconds;
      },
    };
  }

  function emptyHistory() {
    return {
      skills: Object.fromEntries(skills.map(skill => [skill, {
        mastery: Tutor.initial(skill), completed: 0, lastAt: 0, tier: null, lastFailure: '',
        lastFirstSolved: false, gains: [], seen: [],
      }])),
      completed: 0, activeSeconds: 0,
    };
  }

  function signature(board) {
    return JSON.stringify([board.size, board.start, board.dock, board.beacons]);
  }

  function observeFirst(history, board, solved) {
    const profile = history.skills[board.skill];
    profile.mastery = Tutor.update(profile.mastery, Tutor.itemModel(board), solved);
  }

  function archive(history, round) {
    const profile = history.skills[round.board.skill];
    profile.lastFirstSolved = round.first.solved;
    if (round.isSolved) {
      profile.completed++;
      history.completed++;
    }
    if (round.lastFailure) profile.lastFailure = round.lastFailure;
    if (round.attempts > 1) {
      profile.gains.push(round.last.progress - round.first.progress);
      if (profile.gains.length > 3) profile.gains.shift();
    }
    profile.tier = round.board.tier;
    profile.lastAt = round.number;
    profile.seen.push(signature(round.board));
    if (profile.seen.length > 12) profile.seen.shift();
  }

  function stageFor(history) {
    return curriculum.stages.findLast(stage => history.completed >= stage.solves && history.activeSeconds >= stage.minutes * 60);
  }

  function unlockedSkills(history) {
    return skills.filter(skill => {
      const gate = curriculum.unlocks[skill];
      return !gate || (history.activeSeconds >= gate.minutes * 60 && history.skills[gate.prerequisite].completed >= gate.solves);
    });
  }

  function focusFor(history, unlocked) {
    const newSkill = unlocked.findLast(skill => skill !== 'movement' && history.skills[skill].completed < 4);
    return newSkill || unlocked.reduce((oldest, skill) => history.skills[skill].lastAt < history.skills[oldest].lastAt ? skill : oldest);
  }

  function planningContext(history, skill, stage) {
    const profile = history.skills[skill];
    const minimum = stage.maxTier === 2 && profile.completed >= 3 ? 1 : 0;
    const allowed = tiers.map((_, tier) => tier).filter(tier => tier >= minimum && tier <= stage.maxTier);
    const eligible = profile.tier === null ? [0] : allowed.filter(tier => Math.abs(tier - profile.tier) <= 1);
    const actions = allowed.flatMap(tier => {
      const steps = new Set(variantsFor(skill, tier, stage.size).map(([repeat, motif]) => repeat * motif.length));
      return Array.from(steps, routeSteps => ({skill, tier, size: stage.size, routeSteps}));
    });
    const support = Tutor.supportFor(profile);
    return {
      eligible, profile, support,
      state: {belief: profile.mastery, support: support.adjustment},
      context: {actions, target: stage.target},
    };
  }

  function explain(plan, ranked, resumed = false) {
    const winner = ranked[0];
    const options = [];
    const included = new Set();
    for (const option of ranked) {
      if (included.has(option.board.tier)) continue;
      included.add(option.board.tier);
      options.push({tier: option.board.tier, moves: option.board.routeSteps, probability: option.probability, value: option.value});
    }
    options.sort((a, b) => a.tier - b.tier);
    return {
      setup: resumed ? 'resumed' : plan.profile.tier === null ? 'guided' : 'planned',
      belief: plan.state.belief, predicted: winner.probability, gain: winner.gain,
      target: Tutor.adjustedTarget(plan.context.target, plan.state.support),
      lastFailure: plan.profile.lastFailure, retryGain: plan.support.retryGain, options,
    };
  }

  function restoreV2(session) {
    // Old sessions retain the board, blocks and pace. They lack ordered BKT observations.
    for (const skill of skills) {
      const profile = session.history.skills[skill];
      profile.mastery = Tutor.initial(skill);
      profile.lastFirstSolved = false;
      delete profile.wins;
      delete profile.losses;
    }
    delete session.history.recent;
    const round = session.round;
    const stage = curriculum.stages.find(candidate => candidate.size === round.board.size);
    const plan = planningContext(session.history, round.board.skill, stage);
    round.decision = explain(plan, Tutor.rank(plan.state, [round.board], plan.context), true);
    if (round.first) observeFirst(session.history, round.board, round.first.solved);
    session.version = 3;
    return session;
  }

  function choose(history, random = Math.random) {
    const stage = stageFor(history);
    const unlocked = unlockedSkills(history);
    const focus = focusFor(history, unlocked);
    const plan = planningContext(history, focus, stage);
    const candidates = [];
    const seen = new Set(plan.profile.seen);
    for (const tier of plan.eligible) {
      const variants = variantsFor(focus, tier, stage.size);
      const offset = Math.floor(random() * variants.length);
      for (let index = 0; index < variants.length; index++) {
        const variant = variants[(index + offset) % variants.length];
        let board;
        let key;
        for (let roll = 0; roll < 8; roll++) {
          ({board} = buildLevel(focus, tier, stage.size, random, variant));
          key = signature(board);
          if (!seen.has(key)) break;
        }
        seen.add(key);
        candidates.push(board);
      }
    }
    const ranked = Tutor.rank(plan.state, candidates, plan.context);
    return {board: ranked[0].board, unlocked, decision: explain(plan, ranked)};
  }

  return {skills, tiers, maxBlocks, maxDepth, buildLevel, blockCount, run, playClock, emptyHistory, observeFirst, archive,
    restoreV2, stageFor, choose};
})(CONFIG.curriculum);
