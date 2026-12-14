// Brasswind Tactics — input, turn flow and the animation loop.
// Mouse and keyboard both drive the same tile actions; the enemy phase is
// paced one raider at a time so every boarding move can be followed.
import {
  newBattle, unitAt, byId, living, selected, reachableTiles, targetsInRange,
  moveUnit, resolveAction, resolveBulwark, beginEnemyPhase, enemyStep,
  beginPlayerPhase, checkOutcome, log, key, manhattan,
} from './engine.js';
import { draw, tileAtPixel, buttonRects, VIEW } from './render.js';

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
let state = newBattle(0);
state.phase = 'title';
let enemyTimer = 0;
let bannerTimer = 0;

// Tiny WebAudio blips — no audio files, created lazily on first input.
let audio = null;
function beep(freq, dur = 0.09, type = 'sine', gain = 0.05) {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const osc = audio.createOscillator(), amp = audio.createGain();
    osc.type = type; osc.frequency.value = freq;
    amp.gain.setValueAtTime(gain, audio.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + dur);
    osc.connect(amp).connect(audio.destination);
    osc.start(); osc.stop(audio.currentTime + dur);
  } catch { /* sound is optional garnish */ }
}
const sfx = {
  select: () => beep(660, 0.06),
  move: () => beep(440, 0.08, 'triangle'),
  hit: () => beep(180, 0.14, 'square', 0.04),
  miss: () => beep(920, 0.1, 'sine', 0.03),
  heal: () => { beep(523, 0.1); setTimeout(() => beep(784, 0.12), 90); },
  turn: () => beep(392, 0.12, 'triangle'),
};

function selectUnit(unit) {
  state.selectedId = unit ? unit.uid : null;
  state.previewId = null;
  if (unit) {
    state.cursor = { x: unit.x, y: unit.y };
    state.mode = !unit.moved ? 'move' : 'attack';
    sfx.select();
  }
}

function nextWarden(afterUid = null) {
  const ready = living(state, 'warden').filter((u) => !(u.moved && u.acted));
  if (!ready.length) { selectUnit(null); return; }
  const idx = ready.findIndex((u) => u.uid === afterUid);
  selectUnit(ready[(idx + 1) % ready.length]);
}

function afterAction(actor) {
  state.previewId = null;
  const outcome = checkOutcome(state);
  if (outcome === 'next') {
    const carry = {};
    for (const u of living(state, 'warden')) carry[u.cls] = u.hp;
    state.banner = { title: '⚓ DOCK CLEARED!', sub: 'The caravan re-rigs… Captain Rook is coming.' };
    bannerTimer = 2.2;
    state.pendingMap = { index: state.mapIndex + 1, carry };
    sfx.heal();
    return;
  }
  if (outcome) { sfx.turn(); return; }
  if (actor && actor.side === 'warden') {
    if (actor.moved && actor.acted) nextWarden(actor.uid);
    else if (actor.acted && !actor.moved) state.mode = 'move';
  }
}

function confirmOnTarget(target) {
  const sel = selected(state);
  if (!sel || sel.acted) return;
  const kind = state.mode === 'ability' && sel.ability ? sel.ability.id : 'attack';
  const result = resolveAction(state, sel, target, kind);
  if (result === 'miss') sfx.miss();
  else if (result === 'healed') sfx.heal();
  else sfx.hit();
  afterAction(sel);
}

// The one tile-action both mouse clicks and Enter funnel into.
function actOnTile(x, y) {
  if (state.phase !== 'player' || state.outcome) return;
  state.cursor = { x, y };
  const clicked = unitAt(state, x, y);
  const sel = selected(state);
  if (clicked && clicked.side === 'warden' && !(sel && state.mode === 'ability' && sel.ability.id === 'patch')) {
    if (!sel || clicked.uid !== sel.uid) { selectUnit(clicked); return; }
  }
  if (!sel) {
    if (clicked && clicked.side === 'warden') selectUnit(clicked);
    return;
  }
  // Attack / ability targeting: first touch previews, second confirms.
  if ((state.mode === 'attack' || state.mode === 'ability') && clicked && !sel.acted) {
    const ability = state.mode === 'ability' ? sel.ability : null;
    const range = ability ? ability.range : sel.range;
    const side = ability && ability.id === 'patch' ? 'warden' : 'raider';
    if (targetsInRange(state, sel, range, side).includes(clicked)) {
      if (state.previewId === clicked.uid) confirmOnTarget(clicked);
      else { state.previewId = clicked.uid; sfx.select(); }
      return;
    }
  }
  if (state.mode === 'move' && !sel.moved) {
    const node = reachableTiles(state, sel).get(key(x, y));
    if (node) {
      moveUnit(state, sel, node);
      sfx.move();
      state.mode = 'attack';
      updatePreview();
      afterAction(sel);
      return;
    }
  }
  if (clicked && clicked.side === 'warden') selectUnit(clicked);
}

// Hovering a ringed target raises its damage preview automatically.
function updatePreview() {
  const sel = selected(state);
  state.previewId = null;
  if (!sel || sel.acted || state.phase !== 'player') return;
  const focus = state.hover || state.cursor;
  const target = unitAt(state, focus.x, focus.y);
  if (!target) return;
  const ability = state.mode === 'ability' ? sel.ability : null;
  const range = ability ? ability.range : sel.range;
  const side = ability && ability.id === 'patch' ? 'warden' : 'raider';
  if ((state.mode === 'attack' || state.mode === 'ability')
    && targetsInRange(state, sel, range, side).includes(target)) {
    state.previewId = target.uid;
  }
}

function pressButton(id) {
  const sel = selected(state);
  if (id === 'help') { state.help = !state.help; return; }
  if (state.phase !== 'player') return;
  if (id === 'end') return endTurn();
  if (!sel) return;
  if (id === 'attack' && !sel.acted) { state.mode = 'attack'; updatePreview(); sfx.select(); }
  if (id === 'ability' && !sel.acted && sel.cd === 0 && sel.ability) {
    if (sel.ability.id === 'bulwark') {
      resolveBulwark(state, sel);
      sfx.heal();
      afterAction(sel);
    } else {
      state.mode = 'ability';
      updatePreview();
      sfx.select();
    }
  }
  if (id === 'wait') {
    sel.moved = true; sel.acted = true;
    log(state, `${sel.name} holds position and watches the rigging.`);
    afterAction(sel);
  }
}

function endTurn() {
  if (state.phase !== 'player' || state.outcome) return;
  sfx.turn();
  beginEnemyPhase(state);
  enemyTimer = 0.55;
}

function startGame() {
  state = newBattle(0);
  state.banner = { title: state.map.name.toUpperCase(), sub: state.map.objective };
  bannerTimer = 2.0;
  nextWarden();
}

function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    px: (event.clientX - rect.left) * VIEW.w / rect.width,
    py: (event.clientY - rect.top) * VIEW.h / rect.height,
  };
}

canvas.addEventListener('mousemove', (event) => {
  const { px, py } = canvasPos(event);
  const tile = tileAtPixel(px, py);
  state.hover = tile;
  if (tile) state.cursor = tile;
  updatePreview();
});
canvas.addEventListener('mouseleave', () => { state.hover = null; updatePreview(); });
canvas.addEventListener('click', (event) => {
  canvas.focus();
  const { px, py } = canvasPos(event);
  if (state.help) { state.help = false; return; }
  if (state.phase === 'title' || state.outcome === 'won' || state.outcome === 'lost') { startGame(); return; }
  for (const b of buttonRects()) {
    if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) { pressButton(b.id); return; }
  }
  const tile = tileAtPixel(px, py);
  if (tile) actOnTile(tile.x, tile.y);
});

window.addEventListener('keydown', (event) => {
  const k = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'tab', ' '].includes(k)) event.preventDefault();
  if (state.help) { if (k === 'h' || k === 'escape') state.help = false; return; }
  if (k === 'h') { state.help = true; return; }
  if (state.phase === 'title' || state.outcome === 'won' || state.outcome === 'lost') {
    if (k === 'enter' || k === ' ') startGame();
    return;
  }
  const dirs = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (dirs[k]) {
    state.cursor = {
      x: Math.max(0, Math.min(9, state.cursor.x + dirs[k][0])),
      y: Math.max(0, Math.min(7, state.cursor.y + dirs[k][1])),
    };
    state.hover = null;
    updatePreview();
  } else if (k === 'enter' || k === ' ') actOnTile(state.cursor.x, state.cursor.y);
  else if (k === 'tab') nextWarden(state.selectedId);
  else if (k === 'e') endTurn();
  else if (k === 'escape') { state.previewId = null; state.mode = 'move'; }
  else if (k === '1') pressButton('attack');
  else if (k === '2') pressButton('ability');
  else if (k === '3') pressButton('wait');
});

// Frame loop: fx lifetimes, enemy pacing, banner/map transitions.
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  for (const fx of state.fx) fx.t += dt;
  state.fx = state.fx.filter((fx) => fx.t < fx.life);
  for (const u of state.units) u.flash = Math.max(0, u.flash - dt * 2.2);
  state.shake = Math.max(0, state.shake - dt * 1.6);
  if (bannerTimer > 0) {
    bannerTimer -= dt;
    if (bannerTimer <= 0) {
      state.banner = null;
      if (state.pendingMap) {
        const { index, carry } = state.pendingMap;
        state = newBattle(index, carry);
        state.banner = { title: state.map.name.toUpperCase(), sub: state.map.objective };
        bannerTimer = 2.0;
        nextWarden();
      }
    }
  }
  if (state.phase === 'enemy' && !state.outcome) {
    enemyTimer -= dt;
    if (enemyTimer <= 0) {
      const more = enemyStep(state);
      enemyTimer = 0.72;
      if (!more || state.outcome) {
        if (!state.outcome) { beginPlayerPhase(state); nextWarden(); sfx.turn(); }
      }
    }
  }
  draw(ctx, state, now / 1000);
  requestAnimationFrame(frame);
}

// Staged scenes for screenshots (?shot=1..4): real game states arranged
// through the same state the player sees, never a mock-up.
function stageShot(n) {
  const place = (cls, x, y, hp) => {
    const u = state.units.find((unit) => unit.cls === cls && !unit.placed);
    u.x = x; u.y = y; u.placed = true;
    if (hp) u.hp = hp;
    return u;
  };
  if (n === 1) {
    state = newBattle(0); state.turn = 3;
    const mira = place('harpooner', 3, 3, 19);
    place('shieldbearer', 4, 4, 27); place('gustmage', 2, 5, 18);
    place('tinker', 3, 5, 20); place('duelist', 5, 2, 21);
    const raider = place('raider', 6, 3, 11);
    place('raider', 8, 5, 16); place('crossbow', 8, 1, 13);
    place('crossbow', 9, 6, 9); place('brute', 6, 4, 24); place('sapper', 7, 3, 14);
    log(state, 'Vale flanks the brute — duelist bonus ready.');
    log(state, 'Mira lines up a harpoon shot from the dock edge.');
    selectUnit(mira);
    state.mode = 'attack';
    state.hover = { x: raider.x, y: raider.y };
    state.cursor = { x: raider.x, y: raider.y };
    updatePreview();
  } else if (n === 2) {
    state = newBattle(0); state.turn = 4;
    const sef = place('gustmage', 4, 4, 15);
    place('harpooner', 2, 2, 22); place('shieldbearer', 5, 5, 30);
    place('tinker', 3, 6, 17); place('duelist', 6, 2, 24);
    const victim = place('raider', 3, 4, 12);
    place('raider', 8, 2, 16); place('crossbow', 9, 1, 13);
    place('crossbow', 8, 6, 13); place('brute', 7, 4, 30); place('sapper', 7, 3, 8);
    log(state, 'Sef bottles a squall — the bridge raider faces open sky!');
    selectUnit(sef);
    state.mode = 'ability';
    state.hover = { x: victim.x, y: victim.y };
    state.cursor = { x: victim.x, y: victim.y };
    updatePreview();
  } else if (n === 3) {
    state = newBattle(1); state.turn = 2;
    place('harpooner', 3, 3, 20); place('shieldbearer', 4, 4, 29);
    place('gustmage', 2, 5, 16); place('tinker', 2, 3, 18);
    const vale = place('duelist', 4, 2, 24);
    place('captain', 7, 3, 34); place('raider', 6, 2, 13); place('raider', 6, 5, 16);
    place('crossbow', 9, 1, 13); place('crossbow', 9, 6, 13);
    place('brute', 7, 4, 26); place('sapper', 6, 4, 14);
    log(state, "Captain Rook boards — his aura steadies nearby raiders.");
    selectUnit(vale);
    state.mode = 'move';
    state.hover = { x: 5, y: 2 };
    state.cursor = { x: 5, y: 2 };
  } else if (n === 4) {
    state = newBattle(1); state.turn = 7;
    place('harpooner', 1, 3, 14); place('shieldbearer', 2, 4, 19);
    place('gustmage', 1, 5, 11); place('tinker', 2, 6, 16); place('duelist', 2, 2, 17);
    for (const u of living(state, 'raider')) { u.dead = true; u.hp = 0; }
    log(state, 'Captain Rook goes over the rail!');
    state.outcome = 'won';
    state.selectedId = null;
  }
}

const shot = Number(new URLSearchParams(location.search).get('shot'));
if (shot >= 1 && shot <= 4) stageShot(shot);
canvas.focus();
requestAnimationFrame(frame);
