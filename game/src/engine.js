// Brasswind Tactics — rules engine: state, movement, combat maths,
// signature abilities and the storm-raider AI. No drawing happens here;
// the renderer reads state, the input layer mutates it through these calls.
import { BOARD_W, BOARD_H, TERRAIN, WARDENS, RAIDERS, MAPS, FLAVOR } from './data.js';

let uidCounter = 1;

// Deterministic seeded RNG so staged scenes and replays behave identically.
export function makeRng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

export const key = (x, y) => `${x},${y}`;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const inBoard = (x, y) => x >= 0 && y >= 0 && x < BOARD_W && y < BOARD_H;

function spawnUnit(def, side, x, y, carryHp) {
  return {
    uid: uidCounter++, side, cls: def.id, name: def.name, title: def.title,
    glyph: def.glyph, color: def.color, trim: def.trim, weapon: def.weapon,
    bio: def.bio || '', ability: def.ability || null, ai: def.ai || null,
    x, y, maxHp: def.hp, hp: carryHp ? Math.max(6, Math.min(def.hp, carryHp)) : def.hp,
    move: def.move, range: def.range, dmg: def.dmg, hit: def.hit, speed: def.speed,
    moved: false, acted: false, cd: 0, shield: 0, taunt: 0, dead: false, flash: 0,
  };
}

// Fresh battle state for a map. carryHp maps warden class -> hp kept from
// the previous dock (wardens patch up a little between fights).
export function newBattle(mapIndex, carryHp = null, seed = 20261214) {
  const map = MAPS[mapIndex];
  const units = [];
  for (const [cls, x, y] of map.wardens) {
    const def = WARDENS.find((w) => w.id === cls);
    const carried = carryHp && carryHp[cls] ? carryHp[cls] + 8 : null;
    units.push(spawnUnit(def, 'warden', x, y, carried));
  }
  for (const [cls, x, y] of map.raiders) units.push(spawnUnit(RAIDERS[cls], 'raider', x, y, null));
  return {
    mapIndex, map, rows: map.rows, units, turn: 1, phase: 'player',
    selectedId: null, mode: 'move', cursor: { x: 1, y: 3 }, hover: null,
    previewId: null, log: [`${map.name}: ${map.objective}`],
    fx: [], banner: null, outcome: null, rng: makeRng(seed + mapIndex * 7919),
    enemyQueue: [], shake: 0, help: false, started: true,
  };
}

export const terrainAt = (state, x, y) => (inBoard(x, y) ? state.rows[y][x] : 'G');
export const terrainInfo = (state, x, y) => TERRAIN[terrainAt(state, x, y)];
export const unitAt = (state, x, y) => state.units.find((u) => !u.dead && u.x === x && u.y === y) || null;
export const byId = (state, uid) => state.units.find((u) => u.uid === uid) || null;
export const living = (state, side) => state.units.filter((u) => !u.dead && (!side || u.side === side));
export const selected = (state) => (state.selectedId ? byId(state, state.selectedId) : null);

export function log(state, text) {
  state.log.push(text);
  if (state.log.length > 40) state.log.splice(0, state.log.length - 40);
}

export function floatText(state, x, y, text, color) {
  state.fx.push({ kind: 'text', x, y, text, color, t: 0, life: 1.25 });
}

// Tiles a unit can walk to this turn (BFS over passable, unoccupied tiles),
// each with the path taken so the renderer can trace the route.
export function reachableTiles(state, unit) {
  const out = new Map();
  if (unit.moved || unit.dead) return out;
  const seen = new Map([[key(unit.x, unit.y), { x: unit.x, y: unit.y, cost: 0, path: [] }]]);
  const queue = [seen.get(key(unit.x, unit.y))];
  while (queue.length) {
    const cur = queue.shift();
    if (cur.cost >= unit.move) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy, k = key(nx, ny);
      if (!inBoard(nx, ny) || seen.has(k)) continue;
      if (!terrainInfo(state, nx, ny).passable) continue;
      const occupant = unitAt(state, nx, ny);
      if (occupant && occupant.uid !== unit.uid) continue;
      const node = { x: nx, y: ny, cost: cur.cost + 1, path: [...cur.path, { x: nx, y: ny }] };
      seen.set(k, node);
      queue.push(node);
    }
  }
  for (const [k, node] of seen) if (node.cost > 0) out.set(k, node);
  return out;
}

// Effective weapon range, boosted by standing on a crane platform.
export function rangeOf(state, unit, range = unit.range) {
  const bonus = terrainAt(state, unit.x, unit.y) === 'H' ? 1 : 0;
  return [range[0], range[1] + bonus];
}

export function targetsInRange(state, unit, range, side) {
  const [lo, hi] = rangeOf(state, unit, range);
  return living(state, side).filter((u) => {
    const d = manhattan(unit, u);
    return d >= lo && d <= hi;
  });
}

// Why a shot might miss, itemised for the damage-preview panel.
export function hitBreakdown(state, attacker, defender) {
  const parts = [{ label: `${attacker.weapon} base`, value: attacker.hit }];
  const ranged = manhattan(attacker, defender) > 1;
  if (terrainAt(state, attacker.x, attacker.y) === 'H') parts.push({ label: 'Crane high ground', value: 10 });
  if (ranged && terrainAt(state, defender.x, defender.y) === 'S') parts.push({ label: 'Sail-shade cover', value: -25 });
  if (ranged && adjacentToCrates(state, defender)) parts.push({ label: 'Cargo cover', value: -20 });
  if (attacker.side === 'raider' && captainAura(state, attacker)) parts.push({ label: "Rook's aura", value: 10 });
  if (defender.shield > 0) parts.push({ label: 'Shielded target', value: -5 });
  const total = Math.max(30, Math.min(97, parts.reduce((n, p) => n + p.value, 0)));
  return { parts, total, ranged };
}

export function adjacentToCrates(state, unit) {
  return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => terrainAt(state, unit.x + dx, unit.y + dy) === 'C');
}

function captainAura(state, unit) {
  return living(state, 'raider').some((u) => u.cls === 'captain' && u.uid !== unit.uid && manhattan(u, unit) <= 2);
}

// Damage range with class flavour: duelist flank bonus, brute heft, etc.
export function damageRange(state, attacker, defender, kind = 'attack') {
  let [lo, hi] = attacker.dmg;
  const notes = [];
  if (kind === 'reel') { lo = hi = 4; notes.push('Drags target 2 tiles closer'); }
  if (kind === 'cyclone') { lo = 3; hi = 5; notes.push('Knocks target back 2 tiles'); }
  if (kind === 'flourish') {
    lo += 4; hi += 4; notes.push('Flourish +4');
    if (flanked(state, defender, attacker)) { lo += 6; hi += 6; notes.push('Flanked! +6'); }
  }
  if (kind === 'attack' && attacker.cls === 'duelist' && flanked(state, defender, attacker)) {
    lo += 3; hi += 3; notes.push('Flanking +3');
  }
  if (kind === 'attack' && attacker.ai === 'sapper') notes.push('Splash: neighbours take 3');
  return { lo, hi, notes };
}

export function flanked(state, defender, attacker) {
  return living(state, attacker.side).some((u) => u.uid !== attacker.uid && manhattan(u, defender) === 1);
}

// Everything the preview panel needs before the player commits.
export function previewAttack(state, attacker, defender, kind = 'attack') {
  const hit = kind === 'patch' ? { parts: [{ label: 'Patch Up always lands', value: 100 }], total: 100, ranged: false }
    : hitBreakdown(state, attacker, defender);
  const dmg = kind === 'patch' ? { lo: 9, hi: 9, notes: ['Heals 9 HP, cooldowns -1'] } : damageRange(state, attacker, defender, kind);
  const lethal = kind !== 'patch' && dmg.lo >= defender.hp + defender.shield;
  const maybeLethal = kind !== 'patch' && !lethal && dmg.hi >= defender.hp + defender.shield;
  return { attacker, defender, kind, hit, dmg, lethal, maybeLethal };
}

function pick(state, list) { return list[Math.floor(state.rng() * list.length)]; }

// Apply damage through shield first; handles KO bookkeeping and floaters.
export function applyDamage(state, target, amount, sourceName) {
  let left = amount;
  if (target.shield > 0) {
    const absorbed = Math.min(target.shield, left);
    target.shield -= absorbed; left -= absorbed;
    if (absorbed) floatText(state, target.x, target.y, `shield -${absorbed}`, '#9fd8ff');
  }
  target.hp -= left;
  target.flash = 1;
  if (left > 0) floatText(state, target.x, target.y, `-${left}`, target.side === 'warden' ? '#ff9a8a' : '#ffd97a');
  if (target.hp <= 0 && !target.dead) {
    target.hp = 0; target.dead = true;
    log(state, `${target.name} ${pick(state, FLAVOR.ko)}`);
    state.fx.push({ kind: 'burst', x: target.x, y: target.y, t: 0, life: 0.8, color: target.color });
    if (state.selectedId === target.uid) state.selectedId = null;
  }
  return left;
}

// Shove a unit step by step; cargo, rails and open sky stop the slide hard.
export function shove(state, unit, dx, dy, steps) {
  for (let i = 0; i < steps && !unit.dead; i++) {
    const nx = unit.x + dx, ny = unit.y + dy;
    if (!inBoard(nx, ny) || terrainAt(state, nx, ny) === 'G') {
      log(state, `${unit.name} teeters over open sky and takes 6!`);
      applyDamage(state, unit, 6, 'the drop');
      state.shake = Math.max(state.shake, 0.35);
      return;
    }
    if (!terrainInfo(state, nx, ny).passable || unitAt(state, nx, ny)) {
      log(state, `${unit.name} slams into cargo for 4!`);
      applyDamage(state, unit, 4, 'cargo');
      state.shake = Math.max(state.shake, 0.3);
      return;
    }
    unit.x = nx; unit.y = ny;
    state.fx.push({ kind: 'trail', x: nx, y: ny, t: 0, life: 0.5, color: '#cfe8ff' });
  }
}

// Resolve one committed attack/ability. Returns a short result string.
export function resolveAction(state, attacker, defender, kind = 'attack') {
  const preview = previewAttack(state, attacker, defender, kind);
  attacker.acted = true;
  if (kind !== 'attack' && attacker.ability) attacker.cd = attacker.ability.cd;
  if (kind === 'patch') {
    const healed = Math.min(9, defender.maxHp - defender.hp);
    defender.hp += healed;
    defender.cd = Math.max(0, defender.cd - 1);
    floatText(state, defender.x, defender.y, `+${healed} HP`, '#8affb0');
    log(state, `${attacker.name} patches ${defender.name} for ${healed} HP.`);
    return 'healed';
  }
  const roll = Math.floor(state.rng() * 100) + 1;
  if (roll > preview.hit.total) {
    floatText(state, defender.x, defender.y, 'MISS', '#e8f2ff');
    const why = preview.hit.parts.filter((p) => p.value < 0).map((p) => p.label.toLowerCase()).join(', ');
    log(state, `${attacker.name} misses ${defender.name} (${roll} vs ${preview.hit.total}%) — ${why || pick(state, FLAVOR.miss)}.`);
    return 'miss';
  }
  const crit = roll <= 8;
  let dmg = preview.dmg.lo + Math.floor(state.rng() * (preview.dmg.hi - preview.dmg.lo + 1));
  if (crit) dmg += 4;
  log(state, `${attacker.name} ${kind === 'attack' ? 'hits' : 'uses ' + attacker.ability.name + ' on'} ${defender.name} for ${dmg}${crit ? ' — CRITICAL!' : ''} (${roll} vs ${preview.hit.total}%).`);
  applyDamage(state, defender, dmg, attacker.name);
  if (crit) state.shake = Math.max(state.shake, 0.4);
  if (!defender.dead && kind === 'reel') {
    const dx = Math.sign(attacker.x - defender.x), dy = Math.sign(attacker.y - defender.y);
    const horizontal = Math.abs(attacker.x - defender.x) >= Math.abs(attacker.y - defender.y);
    shove(state, defender, horizontal ? dx : 0, horizontal ? 0 : dy, 2);
  }
  if (!defender.dead && kind === 'cyclone') {
    const dx = Math.sign(defender.x - attacker.x), dy = Math.sign(defender.y - attacker.y);
    const horizontal = Math.abs(defender.x - attacker.x) >= Math.abs(defender.y - attacker.y);
    shove(state, defender, horizontal ? dx : 0, horizontal ? 0 : dy, 2);
  }
  if (kind === 'attack' && attacker.ai === 'sapper') {
    for (const u of living(state)) {
      if (u.uid !== defender.uid && manhattan(u, defender) === 1) {
        log(state, `Powder splash singes ${u.name} for 3.`);
        applyDamage(state, u, 3, 'splash');
      }
    }
    state.fx.push({ kind: 'burst', x: defender.x, y: defender.y, t: 0, life: 0.6, color: '#ffb347' });
  }
  if (kind === 'attack' && attacker.ai === 'brute' && !defender.dead) {
    const dx = Math.sign(defender.x - attacker.x), dy = Math.sign(defender.y - attacker.y);
    shove(state, defender, dx, dy, 1);
  }
  return crit ? 'crit' : 'hit';
}

// Bram's self-targeted ability (no defender needed).
export function resolveBulwark(state, bram) {
  bram.acted = true;
  bram.cd = bram.ability.cd;
  bram.shield += 8;
  bram.taunt = 1;
  floatText(state, bram.x, bram.y, '+8 SHIELD', '#9fd8ff');
  for (const ally of living(state, 'warden')) {
    if (ally.uid !== bram.uid && manhattan(ally, bram) === 1) {
      ally.shield += 4;
      floatText(state, ally.x, ally.y, '+4 SHIELD', '#9fd8ff');
    }
  }
  log(state, `${bram.name} braces behind the dock-door: raiders must come through him!`);
}

// Move a unit along a reachable node; vents shove whoever ends on them.
export function moveUnit(state, unit, node) {
  unit.x = node.x; unit.y = node.y; unit.moved = true;
  state.fx.push({ kind: 'trail', x: node.x, y: node.y, t: 0, life: 0.45, color: unit.trim });
  if (terrainAt(state, unit.x, unit.y) === 'V') {
    log(state, `The updraft catches ${unit.name} and shoves them east!`);
    shove(state, unit, 1, 0, 1);
  }
}

export function checkOutcome(state) {
  if (living(state, 'raider').length === 0) state.outcome = state.mapIndex >= MAPS.length - 1 ? 'won' : 'next';
  else if (living(state, 'warden').length === 0) state.outcome = 'lost';
  return state.outcome;
}

// ---- Storm-raider AI -------------------------------------------------------
// One raider acts per call so the input layer can pace the enemy phase.
export function beginEnemyPhase(state) {
  state.phase = 'enemy';
  state.selectedId = null;
  state.previewId = null;
  state.enemyQueue = living(state, 'raider').sort((a, b) => b.speed - a.speed).map((u) => u.uid);
  log(state, `— Raiders move (turn ${state.turn}) —`);
}

function aiDestination(state, raider, target) {
  const reach = reachableTiles(state, { ...raider, moved: false });
  let best = null;
  const consider = (x, y, node) => {
    const d = Math.abs(x - target.x) + Math.abs(y - target.y);
    const inRange = d >= raider.range[0] && d <= rangeOf(state, { ...raider, x, y })[1];
    let score = -d * 10 + (inRange ? 60 : 0);
    if (terrainAt(state, x, y) === 'S') score += 9;          // seek sail shade
    if (terrainAt(state, x, y) === 'H') score += 8;          // seek crane
    if (adjacentToCrates(state, { x, y })) score += 6;       // hug cargo
    if (terrainAt(state, x, y) === 'V') score -= 14;         // avoid vents
    if (raider.ai === 'ranged' && d < 2) score -= 40;        // keep distance
    if (!best || score > best.score) best = { x, y, node, score };
  };
  consider(raider.x, raider.y, null);
  for (const node of reach.values()) consider(node.x, node.y, node);
  return best;
}

export function enemyStep(state) {
  while (state.enemyQueue.length) {
    const raider = byId(state, state.enemyQueue.shift());
    if (!raider || raider.dead) continue;
    const wardens = living(state, 'warden');
    if (!wardens.length) return false;
    const taunter = wardens.find((w) => w.taunt > 0);
    // Prefer the taunting shieldbearer, else the weakest warden we can hurt.
    const target = taunter || [...wardens].sort((a, b) =>
      (a.hp + a.shield) - (b.hp + b.shield) || manhattan(raider, a) - manhattan(raider, b))[0];
    const dest = aiDestination(state, raider, target);
    if (dest && dest.node) moveUnit(state, raider, dest.node);
    raider.moved = true;
    const inRange = targetsInRange(state, raider, raider.range, 'warden');
    const victim = (taunter && inRange.includes(taunter)) ? taunter
      : inRange.sort((a, b) => (a.hp + a.shield) - (b.hp + b.shield))[0];
    if (victim && !raider.dead) resolveAction(state, raider, victim, 'attack');
    else log(state, `${raider.name} advances across the dock.`);
    checkOutcome(state);
    return true;
  }
  return false;
}

export function beginPlayerPhase(state) {
  state.phase = 'player';
  state.turn += 1;
  for (const u of living(state)) {
    u.moved = false; u.acted = false;
    u.cd = Math.max(0, u.cd - 1);
    if (u.taunt > 0) u.taunt -= 1;
  }
  log(state, `— Wardens move (turn ${state.turn}) —`);
}
