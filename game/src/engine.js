// The Ninth Bell — battle engine.
// Pure rules, no drawing: grid movement with terrain costs, attack ranges,
// combat forecasts, flanking, counterattacks, abilities on cooldowns, the
// Wreckborn AI, and each mission's win/lose conditions. The renderer and
// the input layer talk to this module; nothing here touches the DOM.

import { BOARD, KINDS, MISSIONS, PLAYER_ROSTER, TERRAIN } from './config.js';
import { makeRng } from './rng.js';

export const key = (x, y) => x + ',' + y;
export const inBoard = (x, y) => x >= 0 && y >= 0 && x < BOARD.cols && y < BOARD.rows;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

let nextId = 1;

function makeUnit(kindId, x, y) {
  const kind = KINDS[kindId];
  return {
    id: nextId++, kindId, kind, side: kind.side, x, y,
    hp: kind.hp, maxHp: kind.hp,
    moved: false, acted: false, moveBonus: 0,
    cd: 0, pinned: false, shield: 0, alive: true,
    px: x, py: y, // render position, slides toward x/y
    flash: 0, lunge: 0, lungeDir: [0, 0],
  };
}

export function newGame(seed = 7) {
  return {
    screen: 'title', // title | brief | battle | victory | defeat | campaign
    seed, rng: makeRng(seed),
    missionIndex: 0, mission: null, units: [], terrain: [],
    turn: 1, phase: 'player', holdCount: 0,
    selectedId: null, cursor: { x: 1, y: 4 }, hover: null,
    mode: 'idle', // idle | move | target-attack | target-ability
    reachable: new Map(), pathPreview: [],
    log: [], floats: [], particles: [], banner: null, bannerT: 0,
    aiQueue: [], aiTimer: 0, busy: false,
    stats: { dealt: 0, taken: 0, felled: 0, lost: 0, turns: 0 },
    message: '', messageT: 0, t: 0, shotMode: false,
    cleared: [false, false, false],
  };
}

export function startMission(g, index) {
  const mission = MISSIONS[index];
  g.missionIndex = index;
  g.mission = mission;
  g.terrain = mission.map.map((row) => row.split(''));
  g.units = [];
  PLAYER_ROSTER.forEach((kindId, i) => {
    const [x, y] = mission.players[i];
    g.units.push(makeUnit(kindId, x, y));
  });
  for (const [kindId, x, y] of mission.enemies) g.units.push(makeUnit(kindId, x, y));
  g.turn = 1;
  g.phase = 'player';
  g.holdCount = 0;
  g.selectedId = null;
  g.mode = 'idle';
  g.reachable = new Map();
  g.pathPreview = [];
  g.aiQueue = [];
  g.busy = false;
  g.log = [{ text: mission.name + ' — ' + mission.objective, tone: 'gold' }];
  g.floats = [];
  g.particles = [];
  g.banner = 'YOUR PHASE';
  g.bannerT = 1.6;
  g.screen = 'battle';
  const first = g.units.find((u) => u.side === 'player');
  g.cursor = { x: first.x, y: first.y };
  say(g, 'The bell tolls once. Give your orders, Captain.');
}

export function say(g, text) {
  g.message = text;
  g.messageT = 4;
}

export function logLine(g, text, tone = 'ink') {
  g.log.unshift({ text, tone });
  if (g.log.length > 9) g.log.length = 9;
}

export const unitAt = (g, x, y) => g.units.find((u) => u.alive && u.x === x && u.y === y) || null;
export const byId = (g, id) => g.units.find((u) => u.id === id) || null;
export const terrainAt = (g, x, y) => TERRAIN[g.terrain[y][x]];
export const living = (g, side) => g.units.filter((u) => u.alive && u.side === side);

// Dijkstra over terrain costs. Enemy-occupied tiles block passage;
// ally-occupied tiles can be crossed but not stopped on.
export function reachableTiles(g, unit) {
  const budget = unit.pinned ? 0 : unit.kind.move + unit.moveBonus;
  const dist = new Map([[key(unit.x, unit.y), 0]]);
  const prev = new Map();
  const frontier = [{ x: unit.x, y: unit.y, d: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.d - b.d);
    const cur = frontier.shift();
    if (cur.d > dist.get(key(cur.x, cur.y))) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBoard(nx, ny)) continue;
      const terr = terrainAt(g, nx, ny);
      if (terr.solid) continue;
      const occupant = unitAt(g, nx, ny);
      if (occupant && occupant.side !== unit.side) continue;
      const nd = cur.d + terr.cost;
      if (nd > budget) continue;
      const k = key(nx, ny);
      if (dist.has(k) && dist.get(k) <= nd) continue;
      dist.set(k, nd);
      prev.set(k, key(cur.x, cur.y));
      frontier.push({ x: nx, y: ny, d: nd });
    }
  }
  const stops = new Map();
  for (const [k, d] of dist) {
    const [x, y] = k.split(',').map(Number);
    const occupant = unitAt(g, x, y);
    if (occupant && occupant.id !== unit.id) continue;
    const path = [];
    let ck = k;
    while (ck) {
      const [px, py] = ck.split(',').map(Number);
      path.unshift({ x: px, y: py });
      ck = prev.get(ck);
    }
    stops.set(k, { x, y, cost: d, path });
  }
  return stops;
}

// Attack range from a tile, honouring the high-ground bonus.
export function rangeFrom(g, unit, x, y) {
  const [lo, hi] = unit.kind.range;
  const bonus = terrainAt(g, x, y).high ? 1 : 0;
  return [lo, hi + bonus];
}

export function targetsFrom(g, unit, x, y) {
  const [lo, hi] = rangeFrom(g, unit, x, y);
  return living(g, unit.side === 'player' ? 'enemy' : 'player')
    .filter((t) => { const d = manhattan({ x, y }, t); return d >= lo && d <= hi; });
}

export function attackTiles(g, unit, x, y) {
  const [lo, hi] = rangeFrom(g, unit, x, y);
  const tiles = [];
  for (let ty = 0; ty < BOARD.rows; ty++) {
    for (let tx = 0; tx < BOARD.cols; tx++) {
      const d = Math.abs(tx - x) + Math.abs(ty - y);
      if (d >= lo && d <= hi) tiles.push({ x: tx, y: ty });
    }
  }
  return tiles;
}

function isFlanked(g, attacker, target) {
  // An ally of the attacker standing on the opposite side of the target.
  const dx = Math.sign(target.x - attacker.x);
  const dy = Math.sign(target.y - attacker.y);
  if (dx === 0 && dy === 0) return false;
  const beyond = unitAt(g, target.x + dx, target.y + dy);
  return Boolean(beyond && beyond.side === attacker.side && beyond.id !== attacker.id);
}

// The honest numbers shown before an attack is confirmed.
export function forecast(g, attacker, target, fromX = attacker.x, fromY = attacker.y) {
  const terr = terrainAt(g, target.x, target.y);
  const high = terrainAt(g, fromX, fromY).high;
  const flank = isFlanked(g, { ...attacker, x: fromX, y: fromY }, target);
  let dmg = attacker.kind.atk - target.kind.def - (terr.cover || 0);
  if (high) dmg += 2;
  if (flank) dmg += 2;
  dmg = Math.max(1, dmg);
  const shielded = target.shield > 0;
  const dealt = shielded ? Math.max(0, dmg - target.shield) : dmg;
  const dist = manhattan({ x: fromX, y: fromY }, target);
  const [tlo, thi] = rangeFrom(g, target, target.x, target.y);
  const canCounter = dealt < target.hp && dist >= tlo && dist <= thi;
  let counter = 0;
  if (canCounter) {
    const aTerr = terrainAt(g, fromX, fromY);
    counter = Math.max(1, target.kind.atk - attacker.kind.def - (aTerr.cover || 0));
  }
  return { dmg, dealt, hit: 90, flank, high, cover: terr.cover || 0, shielded, canCounter, counter, kills: dealt >= target.hp };
}

function addFloat(g, x, y, text, color) {
  g.floats.push({ x, y, text, color, t: 0 });
}

function burst(g, x, y, color, n = 14) {
  for (let i = 0; i < n; i++) {
    const a = g.rng.next() * Math.PI * 2;
    const sp = 0.6 + g.rng.next() * 2.2;
    g.particles.push({
      x: x + 0.5, y: y + 0.5,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1.2,
      t: 0, life: 0.5 + g.rng.next() * 0.5, color,
      r: 2 + g.rng.next() * 3,
    });
  }
}

function hurt(g, unit, amount, source) {
  if (!unit.alive || amount <= 0) return;
  unit.hp -= amount;
  unit.flash = 0.35;
  if (unit.side === 'player') g.stats.taken += amount;
  else g.stats.dealt += amount;
  addFloat(g, unit.x, unit.y, '-' + amount, unit.side === 'player' ? '#ff9d7a' : '#ffe08a');
  burst(g, unit.x, unit.y, unit.side === 'player' ? '#e8845a' : '#57c7d4', 10);
  if (unit.hp <= 0) {
    unit.hp = 0;
    unit.alive = false;
    if (unit.side === 'player') g.stats.lost += 1;
    else g.stats.felled += 1;
    addFloat(g, unit.x, unit.y - 0.4, 'DOWN', '#ffffff');
    burst(g, unit.x, unit.y, '#f4ead2', 26);
    logLine(g, unit.kind.name + ' goes down' + (source ? ' to ' + source.kind.name : '') + '.', unit.side === 'player' ? 'bad' : 'good');
  }
}

function healUnit(g, unit, amount) {
  if (!unit.alive) return;
  const real = Math.min(amount, unit.maxHp - unit.hp);
  if (real <= 0) return;
  unit.hp += real;
  addFloat(g, unit.x, unit.y, '+' + real, '#9fe8a8');
  burst(g, unit.x, unit.y, '#7fd08c', 10);
}

// Resolve one attack, including the counterattack. Returns a summary.
export function strike(g, attacker, target) {
  const f = forecast(g, attacker, target);
  attacker.lunge = 0.32;
  attacker.lungeDir = [Math.sign(target.x - attacker.x), Math.sign(target.y - attacker.y)];
  let summary;
  if (!g.rng.chance(f.hit / 100)) {
    addFloat(g, target.x, target.y, 'MISS', '#cfd8dc');
    logLine(g, attacker.kind.name + ' swings at ' + target.kind.name + ' — and misses.', 'ink');
    summary = { hit: false, dealt: 0, killed: false };
  } else {
    if (f.shielded) target.shield = 0;
    logLine(g, attacker.kind.name + ' hits ' + target.kind.name + ' for ' + f.dealt +
      (f.flank ? ' (flanked!)' : '') + (f.cover ? ' through cover' : '') + '.',
      attacker.side === 'player' ? 'good' : 'bad');
    hurt(g, target, f.dealt, attacker);
    summary = { hit: true, dealt: f.dealt, killed: !target.alive };
  }
  if (target.alive && f.canCounter && summary.hit) {
    target.lunge = 0.32;
    target.lungeDir = [Math.sign(attacker.x - target.x), Math.sign(attacker.y - target.y)];
    if (g.rng.chance(0.85)) {
      logLine(g, target.kind.name + ' counters for ' + f.counter + '.', 'ink');
      hurt(g, attacker, f.counter, target);
    } else {
      addFloat(g, attacker.x, attacker.y, 'MISS', '#cfd8dc');
    }
  }
  checkEnd(g);
  return summary;
}

export function moveUnit(g, unit, x, y) {
  unit.x = x;
  unit.y = y;
  unit.moved = true;
}

export function waitUnit(g, unit) {
  unit.acted = true;
  unit.moved = true;
  logLine(g, unit.kind.name + ' holds position.', 'ink');
}

// Abilities. Each returns true when it resolved; targeted ones are aimed
// by the input layer first (see abilityTargets).
export function abilityTargets(g, unit) {
  const ab = unit.kind.ability;
  if (!ab || unit.cd > 0 || unit.acted) return [];
  if (ab.id === 'pin') return targetsFrom(g, unit, unit.x, unit.y);
  if (ab.id === 'mend') return living(g, 'player').filter((u) => manhattan(unit, u) <= 3 && u.hp < u.maxHp);
  if (ab.id === 'guard') return living(g, 'player').filter((u) => u.id !== unit.id && manhattan(unit, u) === 1);
  return []; // rally and dash are instant
}

export function useAbility(g, unit, target = null) {
  const ab = unit.kind.ability;
  if (!ab || unit.cd > 0) return false;
  if (ab.id === 'rally') {
    let touched = 0;
    for (const ally of living(g, 'player')) {
      if (manhattan(unit, ally) <= 2) {
        ally.moveBonus += 2;
        ally.pinned = false;
        ally.moved = false;
        addFloat(g, ally.x, ally.y, '+2 MOVE', '#e8b34b');
        touched += 1;
      }
    }
    logLine(g, 'The Captain rallies the watch (' + touched + ' Chartkeepers).', 'gold');
  } else if (ab.id === 'pin' && target) {
    const f = forecast(g, unit, target);
    hurt(g, target, Math.max(1, f.dealt - 2), unit);
    if (target.alive) {
      target.pinned = true;
      addFloat(g, target.x, target.y, 'PINNED', '#57c7d4');
    }
    logLine(g, 'A harpoon pins ' + target.kind.name + ' to the planks.', 'good');
  } else if (ab.id === 'mend' && target) {
    healUnit(g, target, 9);
    logLine(g, 'The Tidecaller mends ' + target.kind.name + '.', 'good');
  } else if (ab.id === 'dash') {
    unit.moveBonus = 4;
    unit.moved = false;
    logLine(g, 'The Runner catches a second wind.', 'gold');
    unit.cd = ab.cd;
    return true; // dash keeps the unit selectable for its extra move
  } else if (ab.id === 'guard' && target) {
    target.shield = 6;
    addFloat(g, target.x, target.y, 'SHIELDED', '#b8a6e8');
    logLine(g, 'The Bulwark steps in front of ' + target.kind.name + '.', 'good');
  } else if (ab.id === 'hymn') {
    for (const ally of living(g, 'enemy')) {
      if (manhattan(unit, ally) <= 3) healUnit(g, ally, 5);
    }
    logLine(g, 'The Cantor hymns, and the Wreckborn knit back together.', 'bad');
  } else {
    return false;
  }
  unit.cd = ab.cd;
  unit.acted = true;
  unit.moved = true;
  checkEnd(g);
  return true;
}

// ---- phase flow -----------------------------------------------------------

function phaseStartEffects(g, side) {
  for (const unit of living(g, side)) {
    unit.moved = false;
    unit.acted = false;
    unit.moveBonus = 0;
    if (unit.cd > 0) unit.cd -= 1;
    const terr = terrainAt(g, unit.x, unit.y);
    if (terr.hazard) {
      logLine(g, 'The whirlpool worries at ' + unit.kind.name + '.', 'ink');
      hurt(g, unit, terr.hazard, null);
    }
    if (terr.shrine && unit.alive) healUnit(g, unit, 2);
  }
}

export function endPlayerPhase(g) {
  if (g.phase !== 'player' || g.screen !== 'battle') return;
  // The shrine tolls if a Chartkeeper stands on it as the phase ends.
  if (g.mission.holdNeeded) {
    const holder = living(g, 'player').find((u) => terrainAt(g, u.x, u.y).shrine);
    if (holder) {
      g.holdCount += 1;
      logLine(g, 'The bell tolls! (' + g.holdCount + ' of ' + g.mission.holdNeeded + ')', 'gold');
      burst(g, holder.x, holder.y, '#e8b34b', 30);
      if (g.holdCount >= g.mission.holdNeeded) return winMission(g);
    }
  }
  g.phase = 'enemy';
  g.selectedId = null;
  g.mode = 'idle';
  g.banner = 'WRECKBORN PHASE';
  g.bannerT = 1.4;
  phaseStartEffects(g, 'enemy');
  if (checkEnd(g)) return;
  g.aiQueue = living(g, 'enemy').sort((a, b) => b.kind.speed - a.kind.speed).map((u) => u.id);
  g.aiTimer = 0.9;
  g.busy = true;
}

function beginPlayerPhase(g) {
  g.turn += 1;
  g.stats.turns += 1;
  if (g.turn > g.mission.turnLimit) {
    return loseMission(g, 'The tide-clock ran out. The channel stayed open, and the water kept coming.');
  }
  g.phase = 'player';
  g.banner = 'YOUR PHASE — TURN ' + g.turn;
  g.bannerT = 1.4;
  phaseStartEffects(g, 'player');
  for (const unit of living(g, 'enemy')) unit.pinned = false;
  if (checkEnd(g)) return;
  say(g, 'Turn ' + g.turn + '. ' + g.mission.objective + '.');
}

export function checkEnd(g) {
  if (g.screen !== 'battle') return true;
  const players = living(g, 'player');
  const enemies = living(g, 'enemy');
  if (players.length === 0) {
    loseMission(g, 'The last Chartkeeper went under. The bells fell silent one by one.');
    return true;
  }
  if (g.mission.bossKind) {
    const boss = enemies.find((u) => u.kindId === g.mission.bossKind);
    if (!boss) { winMission(g); return true; }
  } else if (enemies.length === 0) {
    winMission(g);
    return true;
  }
  return false;
}

function winMission(g) {
  g.cleared[g.missionIndex] = true;
  g.screen = g.missionIndex === MISSIONS.length - 1 ? 'campaign' : 'victory';
  g.busy = false;
  g.aiQueue = [];
  logLine(g, 'The channel closes. The bells ring clear.', 'gold');
}

function loseMission(g, reason) {
  g.screen = 'defeat';
  g.defeatReason = reason;
  g.busy = false;
  g.aiQueue = [];
}

// ---- the Wreckborn AI -----------------------------------------------------
// Each enemy scores every reachable tile: can it strike from there, how
// much damage, does it kill, what cover does it end in, and how close does
// it get to the nearest Chartkeeper (or the shrine, when that is the prize).

function aiTakeTurn(g, unit) {
  if (!unit.alive) return;
  if (unit.kindId === 'cantor' && unit.cd === 0) {
    const hurtAllies = living(g, 'enemy').filter((u) => manhattan(unit, u) <= 3 && u.hp <= u.maxHp - 5);
    if (hurtAllies.length >= 2) { useAbility(g, unit); return; }
  }
  const stops = reachableTiles(g, unit);
  let best = null;
  for (const stop of stops.values()) {
    const targets = targetsFrom(g, unit, stop.x, stop.y);
    let score = -stop.cost * 0.15;
    const terr = terrainAt(g, stop.x, stop.y);
    score += (terr.cover || 0) * 1.2;
    if (terr.high) score += 2;
    if (terr.hazard) score -= 6;
    const prey = living(g, 'player');
    if (prey.length) {
      const nearest = Math.min(...prey.map((p) => manhattan(stop, p)));
      score -= nearest * 1.6;
    }
    if (g.mission.holdNeeded) {
      const shrine = findShrine(g);
      if (shrine) score -= manhattan(stop, shrine) * 1.1;
      if (terr.shrine) score += 14;
    }
    let target = null;
    for (const t of targets) {
      const f = forecast(g, unit, t, stop.x, stop.y);
      let value = f.dealt * 2.2 - f.counter * 1.1;
      if (f.kills) value += 26;
      if (t.kindId === 'tidecaller') value += 5;
      if (t.kindId === 'captain') value += 4;
      value += (1 - t.hp / t.maxHp) * 6;
      if (!target || value > target.value) target = { unit: t, value };
    }
    if (target) score += 20 + target.value;
    score += g.rng.next() * 1.5;
    if (!best || score > best.score) best = { stop, target: target ? target.unit : null, score };
  }
  if (!best) return;
  moveUnit(g, unit, best.stop.x, best.stop.y);
  if (best.target && best.target.alive) strike(g, unit, best.target);
  unit.acted = true;
}

function findShrine(g) {
  for (let y = 0; y < BOARD.rows; y++) {
    for (let x = 0; x < BOARD.cols; x++) {
      if (g.terrain[y][x] === 'B') return { x, y };
    }
  }
  return null;
}

// Called every frame; paces enemy activations so the player can watch.
export function tickAI(g, dt) {
  if (g.phase !== 'enemy' || g.screen !== 'battle') return;
  g.aiTimer -= dt;
  if (g.aiTimer > 0) return;
  const id = g.aiQueue.shift();
  if (id === undefined) {
    g.busy = false;
    beginPlayerPhase(g);
    return;
  }
  const unit = byId(g, id);
  if (unit && unit.alive) aiTakeTurn(g, unit);
  g.aiTimer = 0.62;
  if (checkEnd(g)) { g.busy = false; g.aiQueue = []; }
}

// The turn ribbon: both sides interleaved by speed, acted units dimmed.
export function turnOrder(g) {
  return g.units.filter((u) => u.alive)
    .slice()
    .sort((a, b) => (b.kind.speed - a.kind.speed) || (a.side === b.side ? a.id - b.id : a.side === 'player' ? -1 : 1));
}

export function readyPlayers(g) {
  return living(g, 'player').filter((u) => !u.acted);
}
