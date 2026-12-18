'use strict';

(() => {
  const $ = id => document.getElementById(id);
  const key = 'adaptive-spider-world:session:2';
  const directions = ['↑', '→', '↓', '←'];
  const orientations = ['north', 'east', 'south', 'west'];
  const labels = {
    forward: ['↑', 'Forward'], left: ['↶', 'Turn left'], right: ['↷', 'Turn right'],
    repeat: ['⟳', 'Repeat'], call: ['↪', 'Call Trail'],
  };
  const failureNames = {collision: 'hit a rock or the grid edge', beacons: 'missed a beacon',
    dock: 'missed the dock', skill: 'missed the required loop or procedure', limit: 'reached the run limit'};
  const objectives = {
    movement: 'Light the beacons in order, then finish on the dock.',
    loops: 'Light the beacons and dock. Use Repeat to move in two or more iterations.',
    procedures: 'Light the beacons and dock. Call the same Trail procedure at least twice.',
  };
  const percent = value => `${Math.round(value * 100)}%`;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  function newRound(history, number) {
    return {...Game.choose(history), number, attempts: 0, first: null, last: null,
      lastFailure: '', isSolved: false, showStart: false, elapsedSeconds: 0, program: {main: [], trail: []}};
  }

  function restore() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(key));
      if (saved?.round?.board && saved.history?.skills) {
        if (saved.version === 3) return saved;
        if (saved.version === 2) return Game.restoreV2(saved);
      }
    } catch {
      // The current page can also run in memory if browser storage is unavailable.
    }
    const history = Game.emptyHistory();
    return {version: 3, started: false, history, round: newRound(history, 1)};
  }

  const session = restore();
  let round = session.round;
  let tab = 'main';
  let destination = round.program.main;
  let busy = false;
  let cells = [];
  const clock = Game.puzzleClock();
  const theme = $('theme');
  const deviceTheme = matchMedia('(prefers-color-scheme: dark)');
  const themeKey = 'adaptive-spider-world:theme';
  try {
    const preference = localStorage.getItem(themeKey);
    if (['system', 'light', 'dark'].includes(preference)) theme.value = preference;
  } catch { /* System remains the default when local storage is unavailable. */ }

  function applySpriteTheme(spider) {
    const image = spider.querySelector('img');
    const suffix = document.documentElement.dataset.theme === 'dark' ? '' : '-negative';
    const source = `./assets/spider_${orientations[spider.dataset.facing]}${suffix}.webp`;
    if (image.getAttribute('src') !== source) image.src = source;
  }

  function applyTheme() {
    document.documentElement.dataset.theme = theme.value === 'system'
      ? (deviceTheme.matches ? 'dark' : 'light') : theme.value;
    const spider = $('board').querySelector('.spider');
    if (spider) applySpriteTheme(spider);
  }

  theme.addEventListener('change', () => {
    applyTheme();
    try { localStorage.setItem(themeKey, theme.value); } catch { /* The page keeps the current choice. */ }
  });
  deviceTheme.addEventListener('change', applyTheme);
  applyTheme();

  function persist() {
    try { sessionStorage.setItem(key, JSON.stringify(session)); } catch { /* Play continues in memory. */ }
  }

  function pausePuzzleClock(now = performance.now()) {
    round.elapsedSeconds = (round.elapsedSeconds ?? 0) + clock.stop(now);
  }

  function resumePuzzleClock() {
    if (!$('game-screen').hidden && !document.hidden && !busy && !round.isSolved) {
      clock.start(performance.now());
    }
  }

  function save() {
    pausePuzzleClock();
    persist();
    resumePuzzleClock();
  }

  document.addEventListener('visibilitychange', save);
  window.addEventListener('pagehide', () => {
    pausePuzzleClock();
    persist();
  });
  window.addEventListener('pageshow', resumePuzzleClock);

  function node(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function button(text, className, label, action, focusKey) {
    const element = node('button', className, text);
    element.type = 'button';
    if (label) {
      element.setAttribute('aria-label', label);
      element.title = label;
    }
    if (focusKey) element.dataset.focus = focusKey;
    if (action) element.addEventListener('click', action);
    element.disabled = busy;
    return element;
  }

  function paletteTypes() {
    const types = ['forward', 'left', 'right'];
    if (round.unlocked.includes('loops')) types.push('repeat');
    if (round.unlocked.includes('procedures') && tab === 'main') types.push('call');
    return types;
  }

  function locate(list, target, depth = 0) {
    if (list === target) return depth;
    for (const block of list) {
      if (block.type !== 'repeat') continue;
      const found = locate(block.body, target, depth + 1);
      if (found !== null) return found;
    }
    return null;
  }

  function addBlock(type, list = destination) {
    if (busy || !paletteTypes().includes(type)) return;
    const program = round.program;
    if (Game.blockCount(program.main) + Game.blockCount(program.trail) >= Game.maxBlocks) {
      showFeedback('The program can hold up to 48 blocks.', 'retry');
      return;
    }
    if (type === 'repeat' && locate(program[tab], list) >= Game.maxDepth) {
      showFeedback('Pick an outer section before adding another Repeat.', 'retry');
      return;
    }
    list.push(type === 'repeat' ? {type, count: 2, body: []} : {type});
    destination = type === 'repeat' ? list.at(-1).body : list;
    edit();
  }

  function edit() {
    save();
    renderEditor();
  }

  function renderStack(list, path, nestName) {
    const stack = node('div', 'stack');
    list.forEach((block, index) => {
      const prefix = `${path}-${index}`;
      const card = node('div', `block-card block-tint ${block.type}`);
      card.dataset.block = block.type;
      const row = node('div', 'block-row');
      const [icon, name] = labels[block.type];
      row.append(node('span', 'block-label', `${icon} ${name}`));
      if (block.type === 'repeat') {
        const select = node('select');
        select.dataset.focus = `${prefix}-count`;
        select.setAttribute('aria-label', 'Repeat count');
        select.disabled = busy;
        for (let i = 2; i <= 6; i++) {
          const option = node('option', '', `${i} times`);
          option.value = i;
          select.append(option);
        }
        select.value = block.count;
        select.addEventListener('change', () => { block.count = Number(select.value); edit(); });
        row.append(select);
      }
      const actions = node('div', 'row-actions');
      const move = offset => {
        [list[index], list[index + offset]] = [list[index + offset], list[index]];
        edit();
      };
      const up = button('↑', 'row-action', `Move ${name} up`, () => move(-1), `${prefix}-up`);
      const down = button('↓', 'row-action', `Move ${name} down`, () => move(1), `${prefix}-down`);
      const remove = button('×', 'row-action', `Remove ${name}`, () => {
        list.splice(index, 1);
        destination = list;
        edit();
      }, `${prefix}-remove`);
      up.disabled = busy || index === 0;
      down.disabled = busy || index === list.length - 1;
      actions.append(up, down, remove);
      row.append(actions);
      card.append(row);
      if (block.type === 'repeat') card.append(renderStack(block.body, prefix, 'inside Repeat'));
      stack.append(card);
    });
    const selected = list === destination;
    const insertText = selected ? `Adding ${nestName} · click a block above` : `Add ${nestName}`;
    const insert = button(insertText, 'insert', '', () => { destination = list; renderEditor(); }, `${path}-target`);
    insert.setAttribute('aria-pressed', selected);
    insert.addEventListener('dragover', event => {
      if (busy || !event.dataTransfer.types.includes('text/plain')) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
      insert.classList.add('drag-over');
    });
    insert.addEventListener('dragleave', () => insert.classList.remove('drag-over'));
    insert.addEventListener('drop', event => {
      event.preventDefault();
      insert.classList.remove('drag-over');
      addBlock(event.dataTransfer.getData('text/plain'), list);
    });
    stack.append(insert);
    return stack;
  }

  function renderEditor() {
    const focusKey = document.activeElement?.dataset.focus;
    const palette = $('palette');
    palette.replaceChildren(...paletteTypes().map(type => {
      const add = button('', `palette-block block-tint ${type}`, '', () => addBlock(type), `palette-${type}`);
      add.dataset.add = type;
      const [symbol, name] = labels[type];
      const icon = node('span', 'block-icon', symbol);
      icon.setAttribute('aria-hidden', 'true');
      add.append(icon, document.createTextNode(name));
      add.draggable = !busy;
      add.addEventListener('dragstart', event => {
        event.dataTransfer.setData('text/plain', type);
        event.dataTransfer.effectAllowed = 'copy';
      });
      return add;
    }));
    $('program-tabs').hidden = !round.unlocked.includes('procedures');
    $('program-label').hidden = !$('program-tabs').hidden;
    $('program-tabs').querySelectorAll('button').forEach(element => {
      element.disabled = busy;
      element.setAttribute('aria-pressed', element.dataset.tab === tab);
    });
    $('tab-explainer').hidden = tab !== 'trail';
    $('tab-explainer').textContent = 'Build Trail once. Call Trail runs these blocks each time you use it.';
    $('program').replaceChildren(renderStack(round.program[tab], tab, tab === 'main' ? 'to My program' : 'to Trail'));
    const count = Game.blockCount(round.program.main) + Game.blockCount(round.program.trail);
    $('block-count').textContent = `${count} ${count === 1 ? 'block' : 'blocks'}`;
    $('clear-button').disabled = busy || !round.program[tab].length;
    $('run-button').disabled = busy;
    $('reset-button').disabled = busy;
    const next = $('next-button');
    next.hidden = !round.last || busy;
    next.textContent = round.isSolved ? 'Next level →' : 'Try another →';
    if (focusKey && !busy) {
      const replacement = Array.from(document.querySelectorAll('[data-focus]')).find(item => item.dataset.focus === focusKey);
      (replacement && !replacement.disabled ? replacement : $('program').querySelector('.insert[aria-pressed="true"]'))?.focus();
    }
  }

  function positionIndex(point) {
    return point[1] * round.board.size + point[0];
  }

  function setupBoard() {
    const board = round.board;
    const element = $('board');
    element.style.setProperty('--board-size', board.size);
    element.dataset.size = board.size;
    cells = Array.from({length: board.size ** 2}, () => node('div', 'cell'));
    for (const rock of board.rocks) cells[positionIndex(rock)].classList.add('rock');
    board.beacons.forEach((point, i) => {
      const cell = cells[positionIndex(point)];
      cell.classList.add('beacon');
      cell.append(node('span', 'symbol beacon', String(i + 1)));
    });
    cells[positionIndex(board.dock)].classList.add('dock');
    cells[positionIndex(board.dock)].append(node('span', 'symbol', '◆'));
    element.replaceChildren(...cells);
    const describe = ([x, y]) => `row ${y + 1}, column ${x + 1}`;
    const beacons = board.beacons.map((point, i) => `beacon ${i + 1} at ${describe(point)}`).join('; ');
    const rocks = board.rocks.map(describe).join('; ');
    element.setAttribute('aria-label', `${board.size} by ${board.size} grid. Start at ${describe(board.start)}, facing up. ${beacons}. Dock at ${describe(board.dock)}. Rocks at ${rocks}.`);
  }

  function draw(result, frame) {
    const trace = result?.trace || [{position: round.board.start, facing: 0, visited: 0}];
    const index = frame ?? trace.length - 1;
    const now = trace[index];
    $('board').querySelector('.spider')?.remove();
    for (const cell of cells) cell.classList.remove('trace', 'lit', 'blocked');
    for (const previous of trace.slice(0, index + 1)) cells[positionIndex(previous.position)].classList.add('trace');
    for (const beacon of round.board.beacons.slice(0, now.visited)) cells[positionIndex(beacon)].classList.add('lit');
    if (index === trace.length - 1 && result?.blocked) cells[positionIndex(result.blocked)].classList.add('blocked');
    const spider = node('span', 'spider');
    spider.dataset.facing = String(now.facing);
    const fallback = node('span', '', directions[now.facing]);
    const image = node('img', 'spider-image');
    image.alt = '';
    image.hidden = true;
    image.addEventListener('load', () => {
      spider.classList.add('has-image');
      image.hidden = false;
      fallback.hidden = true;
    });
    image.addEventListener('error', () => {
      spider.classList.remove('has-image');
      image.hidden = true;
      fallback.hidden = false;
    });
    spider.append(fallback, image);
    applySpriteTheme(spider);
    cells[positionIndex(now.position)].append(spider);
  }

  function showFeedback(message, state, detail = '') {
    const feedback = $('feedback');
    feedback.className = `feedback ${state || ''}`;
    feedback.replaceChildren(node('p', '', message));
    if (detail) feedback.append(node('p', '', detail));
  }

  function reportRun() {
    const {last, first, attempts} = round;
    if (round.showStart) {
      showFeedback('Spider back at the starting square, facing up.');
      return;
    }
    if (!last) {
      showFeedback('The spider starts facing up. Add blocks, then click Run.');
      return;
    }
    const gain = first ? last.achieved - first.achieved : 0;
    const retry = attempts > 1
      ? ` · ${gain > 0 ? `+${gain} since run 1` : gain < 0 ? `${gain} since run 1` : 'same as run 1'}` : '';
    showFeedback(last.feedback, last.solved ? 'success' : 'retry', `${last.achieved} of ${last.total} milestones · Run ${attempts}${retry}`);
  }

  function showPredictions() {
    const decision = round.decision;
    const detail = $('prediction-content');
    const reason = decision.setup === 'resumed' ? 'This puzzle was restored from your previous game version.' :
      decision.setup === 'guided' ? 'A new skill starts at Guided.' :
      `The planner chose the highest-scoring route by looking ahead up to ${Tutor.horizon} puzzles.`;
    const failure = failureNames[decision.lastFailure];
    const gain = decision.retryGain;
    const signals = [failure ? `Most recent failure for this skill: ${failure}.` : '',
      gain === null ? '' : `Average change from first to latest run on retried puzzles: ${gain >= 0 ? '+' : '−'}${percent(Math.abs(gain))} of available milestones.`].filter(Boolean);
    if (decision.timing) {
      const {seconds, expected, adjustment} = decision.timing;
      const effect = adjustment > 0.01 ? 'The planner favored a gentler puzzle.' :
        adjustment < -0.01 ? 'The planner favored more challenge.' : 'Your pace was near the reference.';
      signals.push(`Previous puzzle: ${Math.round(seconds)}s of active thinking and editing, with a ${Math.round(expected)}s reference. ${effect}`);
    }
    const table = node('table');
    const header = table.createTHead().insertRow();
    for (const name of ['Tier', 'Moves', 'First-run chance', 'Plan value']) header.append(node('th', '', name));
    const body = table.createTBody();
    for (const option of decision.options) {
      const row = body.insertRow();
      if (option.tier === round.board.tier) row.className = 'selected';
      for (const value of [Game.tiers[option.tier], String(option.moves), percent(option.probability), option.value.toFixed(3)]) {
        row.append(node('td', '', value));
      }
    }
    let mastery = `Estimated skill mastery at assignment: ${percent(decision.belief)}.`;
    if (round.first) mastery += ` After the first graded run: ${percent(session.history.skills[round.board.skill].mastery)}.`;
    detail.replaceChildren(node('p', '', reason), node('p', '', mastery),
      node('p', '', `Estimated first-run success: ${percent(decision.predicted)}. Practice target: ${percent(decision.target)}.`));
    if (signals.length) detail.append(node('p', '', signals.join(' ')));
    detail.append(table, node('p', '', 'Plan value combines expected skill growth and fit to the practice target. Estimates use provisional BKT parameters.'));
  }

  function showProgress() {
    const completed = session.history.completed + Number(round.isSolved);
    const nextSize = Game.stageFor({completed}).size;
    let label = `Solved: ${completed}`;
    if (nextSize > round.board.size) {
      label += ` · Next grid: ${nextSize} × ${nextSize}`;
    } else {
      const upcoming = CONFIG.curriculum.stages.find(stage => stage.size > nextSize);
      if (upcoming) label += ` · ${upcoming.size} × ${upcoming.size} grid at ${upcoming.solves} solves`;
    }
    $('stage-progress').textContent = label;
  }

  function showLevel() {
    $('level-title').textContent = `Level ${round.number}`;
    $('objective').textContent = objectives[round.board.skill];
    showProgress();
    const name = round.board.skill[0].toUpperCase() + round.board.skill.slice(1);
    $('level-tags').replaceChildren(node('span', 'level-tag', name), node('span', 'level-tag', Game.tiers[round.board.tier]),
      node('span', 'level-tag', `${round.board.size} × ${round.board.size}`));
    setupBoard();
    draw(round.showStart ? null : round.last);
    reportRun();
    renderEditor();
    showPredictions();
  }

  $('run-button').addEventListener('click', () => {
    if (busy) return;
    const submittedAt = performance.now();
    const result = Game.run(round.board, round.program);
    if (result.invalid) { showFeedback(result.invalid, 'retry'); return; }
    pausePuzzleClock(submittedAt);
    round.attempts++;
    if (!round.first) {
      round.first = {progress: result.progress, achieved: result.achieved, solved: result.solved};
      Game.observeFirst(session.history, round.board, result.solved);
    }
    round.last = result;
    round.showStart = false;
    round.isSolved ||= result.solved;
    if (result.failure) round.lastFailure = result.failure;
    busy = true;
    save();
    renderEditor();
    showFeedback('Running your blocks…');
    draw(result, 0);
    function finish() {
      draw(result);
      busy = false;
      resumePuzzleClock();
      showProgress();
      reportRun();
      renderEditor();
      showPredictions();
      $('run-button').focus({preventScroll: true});
    }
    if (reducedMotion.matches || result.trace.length < 2) { finish(); return; }
    let frame = 0;
    const interval = setInterval(() => {
      if (++frame === result.trace.length - 1) { clearInterval(interval); finish(); }
      else draw(result, frame);
    }, Math.max(14, Math.min(110, 1250 / result.trace.length)));
  });

  $('next-button').addEventListener('click', () => {
    if (busy || !round.last) return;
    pausePuzzleClock();
    Game.archive(session.history, round);
    round = newRound(session.history, round.number + 1);
    session.round = round;
    tab = 'main';
    destination = round.program.main;
    showLevel();
    save();
    $('level-title').focus({preventScroll: true});
  });

  $('reset-button').addEventListener('click', () => {
    if (busy) return;
    round.showStart = true;
    draw();
    reportRun();
    save();
  });

  $('clear-button').addEventListener('click', () => {
    if (busy) return;
    round.program[tab].length = 0;
    destination = round.program[tab];
    edit();
    $('program').querySelector('.insert').focus();
  });

  $('program-tabs').addEventListener('click', event => {
    const nextTab = event.target.closest('button')?.dataset.tab;
    if (busy || !nextTab || nextTab === tab) return;
    tab = nextTab;
    destination = round.program[tab];
    renderEditor();
  });

  $('help-button').addEventListener('click', () => $('help-dialog').showModal());

  const startButton = $('start-button');
  const hasProgress = round.number > 1 || round.attempts > 0 || (round.elapsedSeconds ?? 0) > 0
    || round.program.main.length > 0 || round.program.trail.length > 0;
  if (session.started || hasProgress) startButton.textContent = 'Continue Game';
  startButton.addEventListener('click', () => {
    if (!$('game-screen').hidden) return;
    $('start-screen').hidden = true;
    $('game-screen').hidden = false;
    session.started = true;
    showLevel();
    save();
    $('level-title').focus({preventScroll: true});
  });
})();
