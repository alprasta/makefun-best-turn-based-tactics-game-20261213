// The Ninth Bell — input, game loop and screen flow.
// Mouse and keyboard both drive the same order pipeline: select a
// Chartkeeper, move along the blue tiles, strike a red-marked enemy,
// spend an ability, or end the phase and watch the Wreckborn answer.

import { BOARD, VIEW } from './config.js';
import {
  abilityTargets, byId, endPlayerPhase, key, newGame, reachableTiles,
  readyPlayers, say, startMission, strike, targetsFrom, tickAI, unitAt,
  useAbility, waitUnit,
} from './engine.js';
import { render, ui } from './render.js';
import { applyShot } from './shots.js';
import { sfx, toggleMute } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 7;
const g = newGame(seed);
startMission(g, 0);
g.screen = 'title';
g.banner = null;
g.bannerT = 0;
const shot = params.get('shot');
if (shot) applyShot(g, shot);

function resize() {
  const scale = Math.min(innerWidth / VIEW.w, innerHeight / VIEW.h);
  canvas.width = Math.round(VIEW.w * scale * devicePixelRatio);
  canvas.height = Math.round(VIEW.h * scale * devicePixelRatio);
  canvas.style.width = Math.round(VIEW.w * scale) + 'px';
  canvas.style.height = Math.round(VIEW.h * scale) + 'px';
}
addEventListener('resize', resize);
resize();

function toGame(ev) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (ev.clientX - rect.left) / rect.width * VIEW.w,
    y: (ev.clientY - rect.top) / rect.height * VIEW.h,
  };
}

function tileAtPoint(p) {
  const x = Math.floor((p.x - BOARD.x) / BOARD.tile);
  const y = Math.floor((p.y - BOARD.y) / BOARD.tile);
  if (x < 0 || y < 0 || x >= BOARD.cols || y >= BOARD.rows) return null;
  return { x, y };
}

function announce(text) {
  statusEl.textContent = text;
}

function selectUnit(unit) {
  g.selectedId = unit.id;
  g.mode = 'move';
  g.reachable = unit.moved ? new Map() : reachableTiles(g, unit);
  g.pathPreview = [];
  g.cursor = { x: unit.x, y: unit.y };
  sfx.select();
  announce(unit.kind.name + ' selected. ' + unit.hp + ' HP. ' +
    (unit.acted ? 'Already acted.' : 'Move, attack, ability or wait.'));
}

function deselect() {
  g.selectedId = null;
  g.mode = 'idle';
  g.reachable = new Map();
  g.pathPreview = [];
}

function afterAction(unit) {
  if (g.screen !== 'battle') return;
  if (unit && unit.alive && !unit.acted) {
    // Keep the unit in hand: it may still strike or use its ability.
    g.reachable = unit.moved ? new Map() : reachableTiles(g, unit);
    g.mode = 'move';
    return;
  }
  const ready = readyPlayers(g);
  if (ready.length) selectUnit(ready[0]);
  else {
    deselect();
    say(g, 'Every Chartkeeper has acted. End the phase when ready.');
  }
}

function tryAttack(attacker, target) {
  const targets = targetsFrom(g, attacker, attacker.x, attacker.y);
  if (!targets.some((t) => t.id === target.id)) {
    sfx.denied();
    say(g, target.kind.name + ' is outside ' + attacker.kind.name + '’s range (' +
      attacker.kind.range[0] + '–' + attacker.kind.range[1] + ').');
    return false;
  }
  const before = target.alive;
  const result = strike(g, attacker, target);
  if (result.hit) sfx.strike(); else sfx.miss();
  if (before && !target.alive) sfx.down();
  attacker.acted = true;
  attacker.moved = true;
  afterAction(attacker);
  return true;
}

function tryAbility(unit) {
  const ab = unit.kind.ability;
  if (!ab || unit.cd > 0 || unit.acted) { sfx.denied(); return; }
  if (ab.id === 'rally' || ab.id === 'dash') {
    useAbility(g, unit);
    if (ab.id === 'rally') sfx.rally(); else sfx.move();
    if (ab.id === 'dash') {
      g.reachable = reachableTiles(g, unit);
      g.mode = 'move';
      say(g, 'Second wind! The Runner may move 4 more tiles.');
    } else afterAction(unit);
    return;
  }
  const targets = abilityTargets(g, unit);
  if (!targets.length) {
    sfx.denied();
    say(g, ab.name + ' has no valid target right now.');
    return;
  }
  g.mode = 'target-ability';
  say(g, ab.name + ': choose a target.');
}

function resolveAbilityTarget(unit, target) {
  const targets = abilityTargets(g, unit);
  if (!targets.some((t) => t.id === target.id)) { sfx.denied(); return; }
  useAbility(g, unit, target);
  if (unit.kind.ability.id === 'mend') sfx.heal();
  else if (unit.kind.ability.id === 'pin') sfx.pin();
  else sfx.select();
  afterAction(unit);
}

function handleButton(id) {
  if (id.startsWith('mission-')) {
    const index = Number(id.slice('mission-'.length));
    startMission(g, index);
    g.screen = 'brief';
    g.banner = null; g.bannerT = 0;
    sfx.select();
    return;
  }
  if (id === 'begin') {
    startMission(g, g.missionIndex);
    sfx.phase();
    const ready = readyPlayers(g);
    if (ready.length) selectUnit(ready[0]);
    return;
  }
  if (id === 'next') {
    startMission(g, g.missionIndex + 1);
    g.screen = 'brief';
    g.banner = null; g.bannerT = 0;
    return;
  }
  if (id === 'retry') {
    startMission(g, g.missionIndex);
    g.screen = 'brief';
    g.banner = null; g.bannerT = 0;
    return;
  }
  if (id === 'again') {
    g.cleared = [false, false, false];
    g.stats = { dealt: 0, taken: 0, felled: 0, lost: 0, turns: 0 };
    startMission(g, 0);
    g.screen = 'brief';
    g.banner = null; g.bannerT = 0;
    return;
  }
  if (id === 'title') {
    g.screen = 'title';
    sfx.select();
    return;
  }
  if (g.screen !== 'battle' || g.phase !== 'player' || g.busy) return;
  const sel = g.selectedId ? byId(g, g.selectedId) : null;
  if (id === 'ability' && sel) tryAbility(sel);
  if (id === 'wait' && sel && !sel.acted) {
    waitUnit(g, sel);
    afterAction(sel);
  }
  if (id === 'end') {
    deselect();
    endPlayerPhase(g);
    if (g.screen === 'battle') sfx.enemyPhase();
    else if (g.screen === 'victory' || g.screen === 'campaign') sfx.victory();
  }
}

function handleTile(tile) {
  if (g.screen !== 'battle' || g.phase !== 'player' || g.busy) return;
  g.cursor = tile;
  const clicked = unitAt(g, tile.x, tile.y);
  const sel = g.selectedId ? byId(g, g.selectedId) : null;

  if (sel && g.mode === 'target-ability') {
    if (clicked) resolveAbilityTarget(sel, clicked);
    else { g.mode = 'move'; say(g, 'Ability cancelled.'); }
    return;
  }
  if (clicked && clicked.side === 'player') {
    selectUnit(clicked);
    return;
  }
  if (sel && clicked && clicked.side === 'enemy' && !sel.acted) {
    tryAttack(sel, clicked);
    return;
  }
  if (sel && !sel.moved && !sel.acted) {
    const stop = g.reachable.get(key(tile.x, tile.y));
    if (stop && (tile.x !== sel.x || tile.y !== sel.y)) {
      sel.x = tile.x;
      sel.y = tile.y;
      sel.moved = true;
      g.reachable = new Map();
      g.pathPreview = [];
      sfx.move();
      const targets = targetsFrom(g, sel, sel.x, sel.y);
      say(g, targets.length
        ? sel.kind.name + ' can strike ' + targets.map((t) => t.kind.name).join(', ') + ' — or Wait.'
        : sel.kind.name + ' moved. Wait, or use an ability.');
      announce(sel.kind.name + ' moved to column ' + (tile.x + 1) + ', row ' + (tile.y + 1) + '.');
      return;
    }
  }
  if (!clicked) deselect();
}

canvas.addEventListener('pointermove', (ev) => {
  const p = toGame(ev);
  const tile = tileAtPoint(p);
  g.hover = tile;
  if (tile && g.selectedId && g.mode === 'move') {
    const stop = g.reachable.get(key(tile.x, tile.y));
    g.pathPreview = stop ? stop.path : [];
  } else {
    g.pathPreview = [];
  }
});

canvas.addEventListener('pointerdown', (ev) => {
  const p = toGame(ev);
  for (const b of ui.buttons) {
    if (b.enabled && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
      handleButton(b.id);
      return;
    }
  }
  const tile = tileAtPoint(p);
  if (tile) handleTile(tile);
});

addEventListener('keydown', (ev) => {
  const k = ev.key.toLowerCase();
  if (k === 'm') {
    say(g, toggleMute() ? 'Sound off.' : 'Sound on.');
    return;
  }
  if (g.screen === 'title' && (k === 'enter' || k === ' ')) {
    handleButton('mission-0');
    return;
  }
  if (g.screen === 'brief' && (k === 'enter' || k === ' ')) {
    handleButton('begin');
    return;
  }
  if (g.screen !== 'battle') return;
  const moves = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1], a: [-1, 0], d: [1, 0], w: [0, -1], s: [0, 1] };
  if (moves[k]) {
    ev.preventDefault();
    g.cursor = {
      x: Math.max(0, Math.min(BOARD.cols - 1, g.cursor.x + moves[k][0])),
      y: Math.max(0, Math.min(BOARD.rows - 1, g.cursor.y + moves[k][1])),
    };
    g.hover = g.cursor;
    const stop = g.reachable.get(key(g.cursor.x, g.cursor.y));
    g.pathPreview = stop ? stop.path : [];
    return;
  }
  if (k === 'enter' || k === ' ') {
    ev.preventDefault();
    handleTile({ ...g.cursor });
    return;
  }
  if (k === 'tab') {
    ev.preventDefault();
    const ready = readyPlayers(g);
    if (!ready.length) return;
    const idx = ready.findIndex((u) => u.id === g.selectedId);
    selectUnit(ready[(idx + 1) % ready.length]);
    return;
  }
  if (k === 'escape') { deselect(); return; }
  if (k === 'q') {
    const sel = g.selectedId ? byId(g, g.selectedId) : null;
    if (sel) tryAbility(sel);
    return;
  }
  if (k === 'e') handleButton('end');
});

let last = performance.now();
let announcedScreen = g.screen;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!g.shotMode) g.t += dt;
  if (g.bannerT > 0) g.bannerT -= dt;
  if (g.messageT > 0 && g.messageT < 90) g.messageT -= dt;

  // Unit tokens slide toward their tiles; flashes and lunges decay.
  for (const unit of g.units) {
    const speed = 7 * dt;
    unit.px += Math.max(-speed, Math.min(speed, unit.x - unit.px));
    unit.py += Math.max(-speed, Math.min(speed, unit.y - unit.py));
    if (unit.flash > 0) unit.flash -= dt;
    if (unit.lunge > 0) unit.lunge -= dt;
  }
  for (const f of g.floats) f.t += dt;
  g.floats = g.floats.filter((f) => f.t < 1.15);
  for (const p of g.particles) {
    p.t += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 3.2 * dt;
  }
  g.particles = g.particles.filter((p) => p.t < p.life);

  const wasBusy = g.busy;
  tickAI(g, dt);
  if (wasBusy && !g.busy && g.screen === 'battle' && g.phase === 'player') {
    sfx.phase();
    const ready = readyPlayers(g);
    if (ready.length) selectUnit(ready[0]);
  }
  if (g.screen !== announcedScreen) {
    announcedScreen = g.screen;
    if (g.screen === 'victory' || g.screen === 'campaign') sfx.victory();
    if (g.screen === 'defeat') sfx.defeat();
    announce(g.screen === 'battle' ? g.mission.name + '. ' + g.mission.objective
      : g.screen === 'victory' ? 'Victory. The bell rings clear.'
      : g.screen === 'defeat' ? 'Defeat. ' + (g.defeatReason || '')
      : g.screen);
  }

  ctx.setTransform(canvas.width / VIEW.w, 0, 0, canvas.height / VIEW.h, 0, 0);
  render(ctx, g);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
