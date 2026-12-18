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

  function pointKey([x, y]) {
    return `${x},${y}`;
  }

  function step([x, y], heading) {
    const [dx, dy] = moves[heading];
    return [x + dx, y + dy];
  }

  function routeFor(headings, repeats, size) {
    const route = [[0, 0]];
    const seen = new Set(['0,0']);
    for (let copy = 0; copy < repeats; copy++) {
      for (const heading of headings) {
        const point = step(route.at(-1), heading);
        const key = pointKey(point);
        if (seen.has(key)) return null;
        seen.add(key);
        route.push(point);
      }
    }
    const xs = route.map(([x]) => x);
    const ys = route.map(([, y]) => y);
    const width = Math.max(...xs) - Math.min(...xs) + 1;
    const height = Math.max(...ys) - Math.min(...ys) + 1;
    if (width > size || height > size) return null;
    return {route, width, height, left: Math.min(...xs), top: Math.min(...ys)};
  }

  function randomMotif(length, repeats, size, random) {
    for (let attempt = 0; attempt < 24; attempt++) {
      const headings = [];
      let position = [0, 0];
      const seen = new Set(['0,0']);
      while (headings.length < length) {
        const options = moves.map((_, heading) => heading).filter(heading => !seen.has(pointKey(step(position, heading))));
        if (!options.length) break;
        const straight = headings.at(-1);
        const heading = options.includes(straight) && random() < 0.42
          ? straight : options[Math.floor(random() * options.length)];
        headings.push(heading);
        position = step(position, heading);
        seen.add(pointKey(position));
      }
      if (headings.length !== length) continue;
      const turns = headings.filter((heading, i) => i > 0 && heading !== headings[i - 1]).length;
      if (turns < (repeats === 1 ? 2 : 1) || (repeats === 1 && turns + length + 2 > maxBlocks)) continue;
      if (routeFor(headings, repeats, size)) return headings;
    }
    return null;
  }

  function routeShape(headings, repeats) {
    const pattern = Array.from({length: headings.length * repeats}, (_, i) => headings[i % headings.length]);
    const turns = pattern.slice(1).map((heading, i) => (heading - pattern[i] + 4) % 4);
    const original = turns.join('');
    const reflected = turns.map(turn => (4 - turn) % 4).join('');
    return original < reflected ? original : reflected;
  }

  function beaconPositions(headings, repeats, tier, count) {
    if (repeats > 1) {
      const markers = Array.from({length: repeats - 1}, (_, i) => (i + 1) * headings.length);
      const turn = headings.findIndex((heading, i) => i > 0 && heading !== headings[i - 1]);
      if (turn > 0) markers.unshift(turn);
      if (tier === 2) markers.push(count - 1);
      return [...new Set(markers)];
    }
    const selected = new Set();
    for (let i = 1; i <= tier + 2; i++) {
      const ideal = count * i / (tier + 3);
      const spots = headings.map((_, step) => step).slice(1).filter(step => !selected.has(step));
      const distance = step => Math.abs(step - ideal) + (headings[step] === headings[step - 1] ? 0.65 : 0);
      const marker = spots.reduce((best, step) => distance(step) < distance(best) ? step : best);
      selected.add(marker);
    }
    return Array.from(selected).sort((a, b) => a - b);
  }

  function shortestPath(size, from, to, blocked) {
    const previous = new Int16Array(size * size).fill(-1);
    const queue = [from];
    previous[from] = from;
    for (let i = 0; i < queue.length; i++) {
      const here = queue[i];
      if (here === to) {
        const path = [here];
        for (let at = here; at !== from;) {
          at = previous[at];
          path.push(at);
        }
        return path.reverse();
      }
      const x = here % size;
      const y = Math.floor(here / size);
      for (const [dx, dy] of moves) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || nx >= size || ny < 0 || ny >= size) continue;
        const next = ny * size + nx;
        if (previous[next] !== -1 || blocked.has(next)) continue;
        previous[next] = here;
        queue.push(next);
      }
    }
    return [];
  }

  function placeRocks(route, markers, size, tier, random) {
    const cells = route.map(([x, y]) => y * size + x);
    const protectedCells = new Set(cells);
    const anchors = [0, ...markers, route.length - 1];
    const free = Array.from({length: size ** 2}, (_, index) => index).filter(index => !protectedCells.has(index));
    const goal = Math.min(free.length, Math.floor(size ** 2 * (0.20 + tier * 0.055 + random() * 0.09)));
    const rocks = new Set();

    // Block some shortcuts between beacons while preserving the constructed route.
    for (let i = 1; i < anchors.length; i++) {
      const from = anchors[i - 1];
      const to = anchors[i];
      while (rocks.size < Math.floor(goal / 2)) {
        const path = shortestPath(size, cells[from], cells[to], rocks);
        if (path.length >= to - from + 1) break;
        const choices = path.filter(index => !protectedCells.has(index));
        if (!choices.length) break;
        rocks.add(choices[Math.floor(random() * choices.length)]);
      }
    }

    const clusterChance = random();
    const adjacent = index => {
      const x = index % size;
      const y = Math.floor(index / size);
      return moves.some(([dx, dy]) => x + dx >= 0 && x + dx < size
        && y + dy >= 0 && y + dy < size && rocks.has((y + dy) * size + x + dx));
    };
    while (rocks.size < goal) {
      const available = free.filter(index => !rocks.has(index));
      const cluster = random() < clusterChance ? available.filter(adjacent) : [];
      const choices = cluster.length ? cluster : available;
      rocks.add(choices[Math.floor(random() * choices.length)]);
    }
    let shortestSteps = 0;
    for (let i = 1; i < anchors.length; i++) {
      shortestSteps += shortestPath(size, cells[anchors[i - 1]], cells[anchors[i]], rocks).length - 1;
    }
    return {rocks: Array.from(rocks, index => [index % size, Math.floor(index / size)]), shortestSteps};
  }

  function buildLevel(skill, tier, size, random = Math.random, variant) {
    const variants = variantsFor(skill, tier, size);
    const [repeats, motif] = variant ?? variants[Math.floor(random() * variants.length)];
    const rotation = Math.floor(random() * 4);
    const reflection = random() < 0.5 ? 1 : -1;
    const raw = randomMotif(motif.length, repeats, size, random)
      ?? Array.from(motif, direction => 'NESW'.indexOf(direction));
    const headings = raw.map(heading => (rotation + reflection * heading + 4) % 4);
    const shape = routeFor(headings, repeats, size);
    const xOffset = -shape.left + Math.floor(random() * (size - shape.width + 1));
    const yOffset = -shape.top + Math.floor(random() * (size - shape.height + 1));
    const route = shape.route.map(([x, y]) => [x + xOffset, y + yOffset]);
    const finish = route.length - 1;
    const markers = beaconPositions(headings, repeats, tier, finish);
    const {rocks, shortestSteps} = placeRocks(route, markers, size, tier, random);
    const board = {
      skill, tier, size, start: route[0], dock: route.at(-1), routeSteps: finish, shortestSteps,
      shape: routeShape(headings, repeats), beacons: markers.map(index => route[index]), rocks,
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

  function puzzleClock() {
    let since = null;
    return {
      start(now) { since ??= now; },
      stop(now) {
        const elapsed = since === null ? 0 : Math.max(0, now - since) / 1000;
        since = null;
        return elapsed;
      },
    };
  }

  function emptyHistory() {
    return {
      skills: Object.fromEntries(skills.map(skill => [skill, {
        mastery: Tutor.initial(skill), completed: 0, lastAt: 0, tier: null, lastFailure: '',
        lastFirstSolved: false, gains: [], seen: [],
      }])),
      completed: 0, recentShapes: [], timing: {reference: [], last: null},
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
    history.timing ??= {reference: [], last: null};
    if (round.elapsedSeconds > 0) {
      const timing = Tutor.recordTiming(round.board, round.elapsedSeconds, round.isSolved, history.timing.reference);
      history.timing.last = timing;
      if (round.isSolved) {
        history.timing.reference.push(timing.normalized);
        if (history.timing.reference.length > 5) history.timing.reference.shift();
      }
    }
    if (round.board.shape) {
      history.recentShapes ??= [];
      history.recentShapes.unshift(round.board.shape);
      history.recentShapes.length = Math.min(history.recentShapes.length, 4);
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
    return curriculum.stages.findLast(stage => history.completed >= stage.solves);
  }

  function unlockedSkills(history) {
    return skills.filter(skill => {
      const gate = curriculum.unlocks[skill];
      return !gate || history.skills[gate.prerequisite].completed >= gate.solves;
    });
  }

  function focusFor(history, unlocked) {
    const newSkill = unlocked.findLast(skill => skill !== 'movement' && history.skills[skill].completed < 3);
    return newSkill || unlocked.reduce((oldest, skill) => history.skills[skill].lastAt < history.skills[oldest].lastAt ? skill : oldest);
  }

  function planningContext(history, skill, stage) {
    const profile = history.skills[skill];
    const minimum = stage.maxTier === 2 && profile.completed >= 2 ? 1 : 0;
    const allowed = tiers.map((_, tier) => tier).filter(tier => tier >= minimum && tier <= stage.maxTier);
    const eligible = profile.tier === null ? [0] : allowed.filter(tier => Math.abs(tier - profile.tier) <= 1);
    const actions = allowed.flatMap(tier => {
      const steps = new Set(variantsFor(skill, tier, stage.size).map(([repeat, motif]) => repeat * motif.length));
      return Array.from(steps, routeSteps => ({skill, tier, size: stage.size, routeSteps}));
    });
    const timing = history.timing?.last ?? null;
    const support = Tutor.supportFor(profile, timing);
    return {
      eligible, profile, support, timing,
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
      lastFailure: plan.profile.lastFailure, retryGain: plan.support.retryGain, timing: plan.timing, options,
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
    const recentShapes = new Set(history.recentShapes);
    for (const tier of plan.eligible) {
      const variants = variantsFor(focus, tier, stage.size);
      const offset = Math.floor(random() * variants.length);
      for (let index = 0; index < variants.length; index++) {
        const variant = variants[(index + offset) % variants.length];
        let board;
        for (let roll = 0; roll < 5; roll++) {
          const candidate = buildLevel(focus, tier, stage.size, random, variant).board;
          if (!board || (recentShapes.has(board.shape) && !recentShapes.has(candidate.shape))) board = candidate;
          if (!seen.has(signature(candidate)) && !recentShapes.has(candidate.shape)) {
            board = candidate;
            break;
          }
        }
        seen.add(signature(board));
        candidates.push(board);
      }
    }
    const varied = candidates.filter(board => !recentShapes.has(board.shape));
    const ranked = Tutor.rank(plan.state, varied.length ? varied : candidates, plan.context);
    return {board: ranked[0].board, unlocked, decision: explain(plan, ranked)};
  }

  return {skills, tiers, maxBlocks, maxDepth, buildLevel, blockCount, run, puzzleClock, emptyHistory, observeFirst, archive,
    restoreV2, stageFor, choose};
})(CONFIG.curriculum);
