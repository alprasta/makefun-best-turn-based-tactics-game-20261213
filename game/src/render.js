// The Ninth Bell — renderer.
// The whole game is one canvas painted like a living nautical chart:
// parchment seas, inked coastlines, compass roses, and brass tokens for
// the Chartkeepers against rusted ones for the Wreckborn. The right-hand
// panel carries the objective, the turn-order ribbon, the selected unit's
// card, the combat forecast and the battle log.

import { BOARD, HOW_TO, MISSIONS, VIEW } from './config.js';
import { attackTiles, byId, forecast, key, living, terrainAt, turnOrder, unitAt } from './engine.js';
import { hash2 } from './rng.js';

export const ui = { buttons: [] };

const INK = '#20313a';
const PARCH = '#efe3c2';
const PARCH_D = '#e2d0a4';
const SEA = '#9fc6bd';
const SEA_D = '#6fa89b';
const BRASS = '#e8b34b';
const RUST = '#c2564f';
const TEAL = '#1d5c63';

const FONT = '"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif';
const SANS = '"Avenir Next", "Segoe UI", system-ui, sans-serif';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, { size = 16, color = INK, font = SANS, weight = 600, align = 'left', alpha = 1 } = {}) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.font = weight + ' ' + size + 'px ' + font;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
  ctx.restore();
}

function wrap(ctx, str, x, y, maxW, lineH, opts = {}) {
  const words = str.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    ctx.font = (opts.weight || 500) + ' ' + (opts.size || 15) + 'px ' + (opts.font || SANS);
    if (ctx.measureText(trial).width > maxW && line) {
      text(ctx, line, x, cy, opts);
      line = word;
      cy += lineH;
    } else line = trial;
  }
  if (line) text(ctx, line, x, cy, opts);
  return cy + lineH;
}

export function tileCenter(x, y) {
  return { x: BOARD.x + (x + 0.5) * BOARD.tile, y: BOARD.y + (y + 0.5) * BOARD.tile };
}

function drawBackdrop(ctx, g) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  grad.addColorStop(0, '#17363d');
  grad.addColorStop(0.55, '#1d4a4f');
  grad.addColorStop(1, '#12282e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // Chart graticule and depth soundings, faint as pencil.
  ctx.strokeStyle = 'rgba(239,227,194,0.07)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= VIEW.w; x += 80) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, VIEW.h); ctx.stroke(); }
  for (let y = 0; y <= VIEW.h; y += 80) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(VIEW.w, y); ctx.stroke(); }
  for (let i = 0; i < 46; i++) {
    const x = hash2(i, 3, 9) * VIEW.w;
    const y = hash2(i, 7, 4) * VIEW.h;
    text(ctx, String(2 + Math.floor(hash2(i, 1, 2) * 38)), x, y, { size: 11, color: PARCH, alpha: 0.16, font: FONT, weight: 400 });
  }
  drawCompass(ctx, 1512, 92, 52, g.t * 0.02);
  drawCompass(ctx, 92, 830, 38, -g.t * 0.015);
}

function drawCompass(ctx, cx, cy, r, rot) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.strokeStyle = 'rgba(232,179,75,0.5)';
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const long = i % 2 === 0;
    ctx.fillStyle = long ? 'rgba(232,179,75,0.75)' : 'rgba(239,227,194,0.4)';
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    ctx.lineTo(Math.cos(a + 0.16) * r * 0.22, Math.sin(a + 0.16) * r * 0.22);
    ctx.lineTo(Math.cos(a - 0.16) * r * 0.22, Math.sin(a - 0.16) * r * 0.22);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  text(ctx, 'N', cx, cy - r - 14, { size: 15, color: BRASS, font: FONT, align: 'center' });
}

function drawTile(ctx, g, x, y) {
  const t = BOARD.tile;
  const px = BOARD.x + x * t;
  const py = BOARD.y + y * t;
  const ch = g.terrain[y][x];
  const jitter = hash2(x, y, 1) * 0.08 - 0.04;
  const wave = Math.sin(g.t * 1.4 + x * 0.9 + y * 1.3) * 0.5 + 0.5;

  const fills = {
    '.': ['#e8d9ae', '#dfc996'],
    '~': ['#8fbdb2', '#7aab9f'],
    '#': ['#7d8a84', '#66766e'],
    f: ['#c9d29a', '#b3c184'],
    '^': ['#e3cf9e', '#d4ba7e'],
    B: ['#f0dfae', '#e6cd8b'],
    o: ['#6fa89b', '#5d968a'],
    '=': ['#c8a06a', '#b78f56'],
  };
  const [c1, c2] = fills[ch] || fills['.'];
  const grad = ctx.createLinearGradient(px, py, px + t, py + t);
  grad.addColorStop(0, c1);
  grad.addColorStop(1, c2);
  ctx.fillStyle = grad;
  ctx.globalAlpha = 1 + jitter;
  ctx.fillRect(px, py, t, t);
  ctx.globalAlpha = 1;

  // Speckle: sand grains, foam, ink flecks — fixed per tile by hash.
  for (let i = 0; i < 7; i++) {
    const sx = px + 6 + hash2(x, y, 10 + i) * (t - 12);
    const sy = py + 6 + hash2(x, y, 30 + i) * (t - 12);
    ctx.fillStyle = (ch === '~' || ch === 'o') ? 'rgba(255,255,255,0.35)' : 'rgba(90,70,40,0.18)';
    ctx.beginPath(); ctx.arc(sx, sy, 1.4, 0, Math.PI * 2); ctx.fill();
  }

  if (ch === '~' || ch === 'o') {
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.25 + wave * 0.3) + ')';
    ctx.lineWidth = 2;
    for (let i = 0; i < 2; i++) {
      const wy = py + 20 + i * 30 + Math.sin(g.t * 2 + x + i * 2) * 3;
      ctx.beginPath();
      ctx.moveTo(px + 10, wy);
      ctx.quadraticCurveTo(px + t / 2, wy - 7, px + t - 10, wy);
      ctx.stroke();
    }
  }
  if (ch === 'o') {
    const c = tileCenter(x, y);
    ctx.strokeStyle = 'rgba(29,92,99,0.8)';
    ctx.lineWidth = 3;
    for (let arm = 0; arm < 3; arm++) {
      ctx.beginPath();
      for (let s = 0; s <= 20; s++) {
        const a = g.t * 1.8 + arm * 2.1 + s * 0.32;
        const r = 3 + s * 1.35;
        const sx = c.x + Math.cos(a) * r;
        const sy = c.y + Math.sin(a) * r * 0.8;
        if (s === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
      }
      ctx.stroke();
    }
  }
  if (ch === '#') {
    ctx.fillStyle = '#59665f';
    ctx.beginPath();
    ctx.moveTo(px + 10, py + t - 12);
    ctx.lineTo(px + 26, py + 22);
    ctx.lineTo(px + 44, py + 12);
    ctx.lineTo(px + t - 10, py + t - 16);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.moveTo(px + 26, py + 22);
    ctx.lineTo(px + 44, py + 12);
    ctx.lineTo(px + 52, py + 30);
    ctx.lineTo(px + 34, py + 38);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(px + 4, py + t - 8);
    ctx.quadraticCurveTo(px + t / 2, py + t - 18 - wave * 4, px + t - 4, py + t - 8);
    ctx.stroke();
  }
  if (ch === 'f') {
    for (let i = 0; i < 5; i++) {
      const bx = px + 12 + hash2(x, y, 50 + i) * (t - 24);
      const by = py + t - 8;
      const sway = Math.sin(g.t * 1.6 + x * 2 + i * 1.7) * 5;
      ctx.strokeStyle = i % 2 ? '#5d7d43' : '#71914f';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx + sway, by - 26, bx + sway * 1.7, by - 44 - hash2(x, y, 60 + i) * 16);
      ctx.stroke();
      ctx.fillStyle = '#87a75c';
      ctx.beginPath(); ctx.ellipse(bx + sway * 1.7, by - 46 - hash2(x, y, 60 + i) * 16, 6, 9, sway * 0.04, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (ch === '=') {
    ctx.strokeStyle = 'rgba(90,58,28,0.65)';
    ctx.lineWidth = 2;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath(); ctx.moveTo(px, py + i * (t / 4)); ctx.lineTo(px + t, py + i * (t / 4)); ctx.stroke();
    }
    ctx.fillStyle = '#8a6134';
    for (const [nx, ny] of [[10, 10], [t - 10, 10], [10, t - 10], [t - 10, t - 10]]) {
      ctx.beginPath(); ctx.arc(px + nx, py + ny, 2.6, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (ch === '^') {
    ctx.strokeStyle = 'rgba(122,90,40,0.55)';
    ctx.lineWidth = 2;
    for (const inset of [8, 17, 26]) {
      rr(ctx, px + inset, py + inset, t - inset * 2, t - inset * 2, 8);
      ctx.stroke();
    }
    const c = tileCenter(x, y);
    drawBell(ctx, c.x, c.y - 2, 15, '#a87c2e');
  }
  if (ch === 'B') {
    const c = tileCenter(x, y);
    const pulse = 0.5 + Math.sin(g.t * 2.4) * 0.5;
    ctx.strokeStyle = 'rgba(168,124,46,' + (0.45 + pulse * 0.4) + ')';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(c.x, c.y, 30 + pulse * 4, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#d9b45f';
    rr(ctx, px + 14, py + t - 20, t - 28, 8, 3); ctx.fill();
    ctx.fillRect(c.x - 3, py + 10, 6, 22);
    drawBell(ctx, c.x, c.y - 4, 19, '#b8862f');
  }

  ctx.strokeStyle = 'rgba(32,49,58,0.28)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, t - 1, t - 1);
}

function drawBell(ctx, cx, cy, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.72, cy + r * 0.62);
  ctx.quadraticCurveTo(cx - r * 0.6, cy - r * 0.5, cx, cy - r * 0.78);
  ctx.quadraticCurveTo(cx + r * 0.6, cy - r * 0.5, cx + r * 0.72, cy + r * 0.62);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(cx - r * 0.85, cy + r * 0.58, r * 1.7, r * 0.18);
  ctx.beginPath(); ctx.arc(cx, cy + r * 0.92, r * 0.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath(); ctx.ellipse(cx - r * 0.28, cy - r * 0.1, r * 0.16, r * 0.42, 0.25, 0, Math.PI * 2); ctx.fill();
}

function drawHighlights(ctx, g) {
  const t = BOARD.tile;
  const sel = g.selectedId ? byId(g, g.selectedId) : null;
  if (sel && sel.alive && g.phase === 'player' && !g.busy) {
    if (g.mode === 'move' || g.mode === 'idle') {
      for (const stop of g.reachable.values()) {
        if (stop.x === sel.x && stop.y === sel.y) continue;
        ctx.fillStyle = 'rgba(70,140,220,0.34)';
        ctx.fillRect(BOARD.x + stop.x * t + 3, BOARD.y + stop.y * t + 3, t - 6, t - 6);
        ctx.strokeStyle = 'rgba(180,220,255,0.75)';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(BOARD.x + stop.x * t + 3, BOARD.y + stop.y * t + 3, t - 6, t - 6);
      }
      // Attack reach from the hovered destination (or the current tile).
      const from = g.hover && g.reachable.has(key(g.hover.x, g.hover.y)) ? g.hover : sel;
      for (const tile of attackTiles(g, sel, from.x, from.y)) {
        const target = unitAt(g, tile.x, tile.y);
        if (target && target.side === 'enemy') {
          ctx.strokeStyle = 'rgba(220,60,50,0.95)';
          ctx.lineWidth = 3;
          const px = BOARD.x + tile.x * t, py = BOARD.y + tile.y * t;
          for (const [cx, cy, dx, dy] of [[px + 5, py + 5, 1, 1], [px + t - 5, py + 5, -1, 1], [px + 5, py + t - 5, 1, -1], [px + t - 5, py + t - 5, -1, -1]]) {
            ctx.beginPath();
            ctx.moveTo(cx + dx * 15, cy);
            ctx.lineTo(cx, cy);
            ctx.lineTo(cx, cy + dy * 15);
            ctx.stroke();
          }
        } else if (!target) {
          ctx.fillStyle = 'rgba(220,80,60,0.16)';
          ctx.beginPath();
          ctx.arc(BOARD.x + (tile.x + 0.5) * t, BOARD.y + (tile.y + 0.5) * t, 5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // Path preview to the hovered tile.
      if (g.pathPreview.length > 1) {
        ctx.strokeStyle = 'rgba(255,240,190,0.95)';
        ctx.lineWidth = 4;
        ctx.setLineDash([2, 9]);
        ctx.lineCap = 'round';
        ctx.beginPath();
        g.pathPreview.forEach((p, i) => {
          const c = tileCenter(p.x, p.y);
          if (i === 0) ctx.moveTo(c.x, c.y); else ctx.lineTo(c.x, c.y);
        });
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    if (g.mode === 'target-attack' || g.mode === 'target-ability') {
      for (const tile of attackTiles(g, sel, sel.x, sel.y)) {
        ctx.fillStyle = 'rgba(220,80,60,0.20)';
        ctx.fillRect(BOARD.x + tile.x * t + 3, BOARD.y + tile.y * t + 3, t - 6, t - 6);
      }
    }
  }
  // Cursor.
  const cur = g.hover || g.cursor;
  if (cur && g.screen === 'battle') {
    ctx.strokeStyle = 'rgba(255,248,220,0.95)';
    ctx.lineWidth = 2.6;
    const px = BOARD.x + cur.x * t, py = BOARD.y + cur.y * t;
    for (const [cx, cy, dx, dy] of [[px + 4, py + 4, 1, 1], [px + t - 4, py + 4, -1, 1], [px + 4, py + t - 4, 1, -1], [px + t - 4, py + t - 4, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx * 16, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + dy * 16);
      ctx.stroke();
    }
  }
}

// A unit token: a little cloaked figure with its weapon, on a brass or
// rusted ring, HP bar beneath, status pips above.
function drawUnit(ctx, g, unit) {
  const t = BOARD.tile;
  let cx = BOARD.x + (unit.px + 0.5) * t;
  let cy = BOARD.y + (unit.py + 0.5) * t;
  if (unit.lunge > 0) {
    const k = Math.sin((0.32 - unit.lunge) / 0.32 * Math.PI) * 13;
    cx += unit.lungeDir[0] * k;
    cy += unit.lungeDir[1] * k;
  }
  const bob = Math.sin(g.t * 2.2 + unit.id * 1.7) * 1.6;
  const done = unit.side === 'player' && unit.acted && g.phase === 'player';
  const ring = unit.side === 'player' ? BRASS : RUST;

  ctx.save();
  if (done) ctx.globalAlpha = 0.55;
  // Shadow and token ring.
  ctx.fillStyle = 'rgba(20,30,35,0.35)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 27, 25, 8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = unit.side === 'player' ? '#2c4a52' : '#4a3230';
  ctx.beginPath(); ctx.arc(cx, cy + 4, 29, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = ring;
  ctx.lineWidth = g.selectedId === unit.id ? 4.5 : 3;
  ctx.beginPath(); ctx.arc(cx, cy + 4, 29, 0, Math.PI * 2); ctx.stroke();
  if (g.selectedId === unit.id) {
    ctx.strokeStyle = 'rgba(255,240,190,' + (0.55 + Math.sin(g.t * 5) * 0.35) + ')';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(cx, cy + 4, 34 + Math.sin(g.t * 5) * 2, 0, Math.PI * 2); ctx.stroke();
  }

  const bodyY = cy + bob;
  const hue = unit.kind.hue;
  // Cloak.
  ctx.fillStyle = hue;
  ctx.beginPath();
  ctx.moveTo(cx - 15, bodyY + 24);
  ctx.quadraticCurveTo(cx - 17, bodyY - 4, cx - 8, bodyY - 13);
  ctx.lineTo(cx + 8, bodyY - 13);
  ctx.quadraticCurveTo(cx + 17, bodyY - 4, cx + 15, bodyY + 24);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.moveTo(cx, bodyY - 13);
  ctx.lineTo(cx + 8, bodyY - 13);
  ctx.quadraticCurveTo(cx + 17, bodyY - 4, cx + 15, bodyY + 24);
  ctx.lineTo(cx, bodyY + 24);
  ctx.closePath(); ctx.fill();
  // Head and hat/hood by kind.
  ctx.fillStyle = unit.side === 'player' ? '#f0c8a0' : '#b9c4b2';
  ctx.beginPath(); ctx.arc(cx, bodyY - 19, 9.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = unit.side === 'player' ? '#274b53' : '#37473c';
  if (unit.kindId === 'captain' || unit.kindId === 'cantor') {
    ctx.beginPath(); ctx.ellipse(cx, bodyY - 26, 14, 4.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(cx - 8, bodyY - 35, 16, 10);
    ctx.fillStyle = BRASS;
    ctx.fillRect(cx - 8, bodyY - 28, 16, 3);
  } else if (unit.kindId === 'bulwark' || unit.kindId === 'brute') {
    ctx.beginPath(); ctx.arc(cx, bodyY - 21, 11, Math.PI, 0); ctx.fill();
    ctx.fillRect(cx - 11, bodyY - 22, 22, 4);
  } else {
    ctx.beginPath();
    ctx.moveTo(cx - 10, bodyY - 16);
    ctx.quadraticCurveTo(cx, bodyY - 36, cx + 10, bodyY - 16);
    ctx.quadraticCurveTo(cx, bodyY - 22, cx - 10, bodyY - 16);
    ctx.fill();
  }
  // Eyes: friendly dots, Wreckborn embers.
  ctx.fillStyle = unit.side === 'player' ? INK : '#ffd166';
  ctx.beginPath(); ctx.arc(cx - 3.4, bodyY - 19, 1.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + 3.4, bodyY - 19, 1.5, 0, Math.PI * 2); ctx.fill();

  drawWeapon(ctx, unit, cx, bodyY);
  if (unit.flash > 0) {
    ctx.fillStyle = 'rgba(255,255,255,' + Math.min(0.75, unit.flash * 2) + ')';
    ctx.beginPath(); ctx.arc(cx, cy + 4, 29, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  // HP bar.
  const bw = 52;
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = 'rgba(18,28,32,0.82)';
  rr(ctx, cx - bw / 2 - 1.5, cy + 35, bw + 3, 9, 4); ctx.fill();
  ctx.fillStyle = frac > 0.5 ? '#7fd08c' : frac > 0.25 ? '#e8b34b' : '#e05a4f';
  if (frac > 0) { rr(ctx, cx - bw / 2, cy + 36.5, bw * frac, 6, 3); ctx.fill(); }
  text(ctx, unit.hp + '', cx, cy + 40, { size: 10, color: '#fff', align: 'center', weight: 800 });

  // Status pips.
  let pipX = cx - 22;
  const pip = (label, color) => {
    ctx.fillStyle = color;
    rr(ctx, pipX, cy - 46, 20, 15, 4); ctx.fill();
    text(ctx, label, pipX + 10, cy - 38, { size: 10, color: '#12282e', align: 'center', weight: 900 });
    pipX += 23;
  };
  if (unit.pinned) pip('PIN', '#57c7d4');
  if (unit.shield > 0) pip('SHD', '#b8a6e8');
  if (unit.kind.ability && unit.cd === 0 && unit.side === 'player' && !unit.acted) pip('✦', BRASS);
}

function drawWeapon(ctx, unit, cx, cy) {
  ctx.save();
  ctx.strokeStyle = '#e8e2d0';
  ctx.fillStyle = '#e8e2d0';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  const id = unit.kindId;
  if (id === 'captain' || id === 'husk') {
    ctx.beginPath(); ctx.moveTo(cx + 13, cy + 8); ctx.lineTo(cx + 27, cy - 14); ctx.stroke();
    ctx.strokeStyle = BRASS;
    ctx.beginPath(); ctx.moveTo(cx + 9, cy + 4); ctx.lineTo(cx + 17, cy + 12); ctx.stroke();
  } else if (id === 'harpooner' || id === 'spitter') {
    ctx.strokeStyle = '#a87c4f';
    ctx.beginPath(); ctx.moveTo(cx + 8, cy + 18); ctx.lineTo(cx + 26, cy - 22); ctx.stroke();
    ctx.fillStyle = '#dfe6e2';
    ctx.beginPath();
    ctx.moveTo(cx + 26, cy - 22); ctx.lineTo(cx + 20, cy - 16); ctx.lineTo(cx + 30, cy - 13);
    ctx.closePath(); ctx.fill();
  } else if (id === 'tidecaller' || id === 'cantor') {
    ctx.strokeStyle = '#7a5a34';
    ctx.beginPath(); ctx.moveTo(cx + 15, cy + 20); ctx.lineTo(cx + 19, cy - 20); ctx.stroke();
    drawBell(ctx, cx + 19, cy - 24, 8, BRASS);
  } else if (id === 'runner') {
    ctx.beginPath(); ctx.moveTo(cx - 14, cy + 10); ctx.lineTo(cx - 24, cy - 4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 14, cy + 10); ctx.lineTo(cx + 24, cy - 4); ctx.stroke();
  } else if (id === 'bulwark') {
    ctx.fillStyle = '#6d5a8a';
    rr(ctx, cx + 10, cy - 12, 17, 34, 5); ctx.fill();
    ctx.strokeStyle = BRASS; ctx.lineWidth = 2;
    rr(ctx, cx + 10, cy - 12, 17, 34, 5); ctx.stroke();
    drawBell(ctx, cx + 18.5, cy + 4, 7, BRASS);
  } else if (id === 'brute') {
    ctx.strokeStyle = '#4a4a4a';
    ctx.beginPath(); ctx.moveTo(cx + 14, cy + 2); ctx.quadraticCurveTo(cx + 30, cy + 6, cx + 28, cy + 20); ctx.stroke();
    ctx.fillStyle = '#5a5a5a';
    ctx.beginPath(); ctx.arc(cx + 28, cy + 23, 7, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function panel(ctx, x, y, w, h, title) {
  ctx.fillStyle = 'rgba(239,227,194,0.96)';
  rr(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(122,90,40,0.7)';
  ctx.lineWidth = 2;
  rr(ctx, x, y, w, h, 14); ctx.stroke();
  ctx.strokeStyle = 'rgba(122,90,40,0.35)';
  ctx.lineWidth = 1;
  rr(ctx, x + 5, y + 5, w - 10, h - 10, 10); ctx.stroke();
  if (title) text(ctx, title, x + 18, y + 24, { size: 14, color: TEAL, weight: 800 });
}

function button(ctx, id, x, y, w, h, label, { enabled = true, primary = false } = {}) {
  ui.buttons.push({ id, x, y, w, h, enabled });
  ctx.fillStyle = !enabled ? 'rgba(120,120,110,0.35)' : primary ? TEAL : '#f7efda';
  rr(ctx, x, y, w, h, 9); ctx.fill();
  ctx.strokeStyle = enabled ? 'rgba(29,92,99,0.8)' : 'rgba(120,120,110,0.5)';
  ctx.lineWidth = 1.8;
  rr(ctx, x, y, w, h, 9); ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, {
    size: 15, align: 'center', weight: 800,
    color: !enabled ? '#8a8a7a' : primary ? '#f7efda' : TEAL,
  });
}

function drawHeader(ctx, g) {
  text(ctx, 'THE NINTH BELL', 64, 46, { size: 34, color: PARCH, font: FONT, weight: 700 });
  text(ctx, 'tactics of the flooded archive', 66, 76, { size: 15, color: '#bcd6cd', font: FONT, weight: 400 });
  if (g.mission && g.screen === 'battle') {
    const label = g.phase === 'player' ? 'YOUR PHASE' : 'WRECKBORN PHASE';
    ctx.fillStyle = g.phase === 'player' ? 'rgba(232,179,75,0.92)' : 'rgba(194,86,79,0.92)';
    rr(ctx, 640, 28, 300, 44, 22); ctx.fill();
    text(ctx, label + '  ·  TURN ' + g.turn + '/' + g.mission.turnLimit, 790, 51, { size: 17, color: '#17363d', align: 'center', weight: 900 });
    text(ctx, g.mission.name, 790, 92, { size: 15, color: PARCH, align: 'center', font: FONT });
  }
}

function drawSidePanel(ctx, g) {
  const x = 1012, w = 524;
  panel(ctx, x, 132, w, 684);
  let y = 162;
  text(ctx, 'OBJECTIVE', x + 22, y, { size: 13, color: TEAL, weight: 900 });
  y += 24;
  y = wrap(ctx, g.mission.objective, x + 22, y, w - 44, 22, { size: 18, weight: 700, font: FONT });
  if (g.mission.holdNeeded) {
    text(ctx, 'Bell tolls: ' + '🔔'.repeat(g.holdCount) + '○'.repeat(Math.max(0, g.mission.holdNeeded - g.holdCount)) +
      '  (' + g.holdCount + '/' + g.mission.holdNeeded + ')', x + 22, y + 4, { size: 15, weight: 700 });
    y += 28;
  }
  const foes = living(g, 'enemy').length;
  const friends = living(g, 'player').length;
  text(ctx, 'Chartkeepers standing: ' + friends + '   ·   Wreckborn remaining: ' + foes, x + 22, y + 4, { size: 14, weight: 600, color: '#4a5a52' });
  y += 36;

  // Turn-order ribbon.
  text(ctx, 'TURN ORDER  (by speed)', x + 22, y, { size: 13, color: TEAL, weight: 900 });
  y += 30;
  const order = turnOrder(g);
  const ribbonStep = Math.min(40, (w - 68) / Math.max(1, order.length - 1));
  order.forEach((unit, i) => {
    const cx = x + 34 + i * ribbonStep;
    const acted = unit.acted && ((unit.side === 'player') === (g.phase === 'player'));
    ctx.save();
    if (acted) ctx.globalAlpha = 0.38;
    ctx.fillStyle = unit.side === 'player' ? '#2c4a52' : '#4a3230';
    ctx.beginPath(); ctx.arc(cx, y, 17, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = unit.side === 'player' ? BRASS : RUST;
    ctx.lineWidth = g.selectedId === unit.id ? 3.6 : 2.2;
    ctx.beginPath(); ctx.arc(cx, y, 17, 0, Math.PI * 2); ctx.stroke();
    text(ctx, unit.kind.glyph, cx, y + 1, { size: 15, color: unit.kind.hue, align: 'center', weight: 900, font: FONT });
    ctx.restore();
  });
  y += 38;

  // Selected / hovered unit card.
  const focus = (g.hover && unitAt(g, g.hover.x, g.hover.y)) ||
    (g.selectedId ? byId(g, g.selectedId) : null);
  ctx.strokeStyle = 'rgba(122,90,40,0.4)';
  ctx.beginPath(); ctx.moveTo(x + 22, y); ctx.lineTo(x + w - 22, y); ctx.stroke();
  y += 26;
  if (focus) {
    ctx.fillStyle = focus.kind.hue;
    ctx.beginPath(); ctx.arc(x + 44, y + 16, 22, 0, Math.PI * 2); ctx.fill();
    text(ctx, focus.kind.glyph, x + 44, y + 17, { size: 22, color: '#17363d', align: 'center', weight: 900, font: FONT });
    text(ctx, focus.kind.name, x + 78, y + 6, { size: 23, font: FONT, weight: 700 });
    text(ctx, focus.kind.title, x + 78, y + 30, { size: 13.5, color: '#5a6a60', weight: 500 });
    const terr = terrainAt(g, focus.x, focus.y);
    text(ctx, 'HP ' + focus.hp + '/' + focus.maxHp + '   ATK ' + focus.kind.atk + '   DEF ' + focus.kind.def +
      '   MOVE ' + (focus.kind.move + focus.moveBonus) + '   RANGE ' + focus.kind.range[0] + '–' + focus.kind.range[1],
      x + 22, y + 58, { size: 15.5, weight: 800 });
    text(ctx, focus.kind.weapon + '  ·  standing on ' + terr.name.toLowerCase() +
      (terr.cover ? ' (cover -' + terr.cover + ')' : '') + (terr.high ? ' (high ground)' : ''),
      x + 22, y + 80, { size: 13.5, color: '#4a5a52', weight: 600 });
    y += 104;
    if (focus.kind.ability) {
      const ab = focus.kind.ability;
      const ready = focus.cd === 0;
      ctx.fillStyle = ready ? 'rgba(232,179,75,0.28)' : 'rgba(120,120,110,0.16)';
      rr(ctx, x + 22, y - 6, w - 44, 58, 9); ctx.fill();
      text(ctx, '✦ ' + ab.name + (ready ? ' — READY (Q)' : ' — recharging ' + focus.cd), x + 36, y + 10, { size: 15.5, weight: 900, color: ready ? '#8a5f14' : '#7a7a6a' });
      wrap(ctx, ab.text, x + 36, y + 32, w - 72, 17, { size: 13, weight: 500, color: '#4a4436' });
      y += 64;
    }
    text(ctx, '“' + focus.kind.blurb + '”', x + 22, y + 4, { size: 13.5, font: FONT, weight: 400, color: '#6a5a3a' });
    y += 30;
  } else {
    text(ctx, 'Select a Chartkeeper to give orders.', x + 22, y + 8, { size: 16, font: FONT });
    y += 44;
  }

  // Forecast when hovering an enemy the selected unit can strike.
  const sel = g.selectedId ? byId(g, g.selectedId) : null;
  const hoverUnit = g.hover ? unitAt(g, g.hover.x, g.hover.y) : null;
  let forecastShown = false;
  if (sel && hoverUnit && hoverUnit.side === 'enemy' && !sel.acted && g.phase === 'player') {
    const from = g.reachable.has(key(g.hover.x, g.hover.y)) ? sel : sel;
    const f = forecast(g, sel, hoverUnit, from.x, from.y);
    const dist = Math.abs(sel.x - hoverUnit.x) + Math.abs(sel.y - hoverUnit.y);
    const inRange = dist >= sel.kind.range[0] && dist <= sel.kind.range[1] + (terrainAt(g, sel.x, sel.y).high ? 1 : 0);
    if (inRange) {
      forecastShown = true;
      ctx.fillStyle = 'rgba(194,86,79,0.16)';
      rr(ctx, x + 22, y - 4, w - 44, 66, 9); ctx.fill();
      text(ctx, 'FORECAST — ' + sel.kind.name + ' → ' + hoverUnit.kind.name, x + 36, y + 12, { size: 14, weight: 900, color: '#8a2f28' });
      text(ctx, f.dealt + ' damage · ' + f.hit + '% to hit' +
        (f.flank ? ' · FLANKED +2' : '') + (f.high ? ' · high ground' : '') +
        (f.cover ? ' · cover -' + f.cover : '') + (f.shielded ? ' · shielded' : ''),
        x + 36, y + 34, { size: 15, weight: 800 });
      text(ctx, f.kills ? 'This strike fells them. No counter.' :
        f.canCounter ? 'Counterattack: ' + f.counter + ' damage back.' : 'No counterattack from that range.',
        x + 36, y + 54, { size: 13.5, weight: 600, color: '#5a4436' });
      y += 74;
    }
  }
  if (!forecastShown) {
    text(ctx, g.mode === 'target-attack' ? 'Choose a target in the red tiles.' :
      g.mode === 'target-ability' ? 'Choose the ability target.' :
      sel && !sel.acted ? 'Blue tiles: move. Click an enemy in range to strike.' :
      'Tab cycles ready Chartkeepers. E ends the phase.',
      x + 22, y + 10, { size: 14, weight: 600, color: '#4a5a52' });
    y += 34;
  }

  // Battle log.
  text(ctx, 'BATTLE LOG', x + 22, y + 8, { size: 13, color: TEAL, weight: 900 });
  y += 32;
  for (const entry of g.log.slice(0, 5)) {
    const colors = { ink: '#4a4436', good: '#2e6b3a', bad: '#a03a30', gold: '#8a5f14' };
    const line = entry.text.length > 64 ? entry.text.slice(0, 63) + '…' : entry.text;
    text(ctx, '· ' + line, x + 22, y, { size: 13.5, weight: 550, color: colors[entry.tone] || colors.ink });
    y += 21;
  }

  // Action buttons.
  const by = 742;
  const canAct = g.phase === 'player' && !g.busy && g.screen === 'battle';
  const abilityReady = Boolean(sel && sel.kind.ability && sel.cd === 0 && !sel.acted);
  button(ctx, 'ability', x + 22, by, 158, 48, sel && sel.kind.ability ? '✦ ' + sel.kind.ability.name.split(' ')[0] : '✦ Ability', { enabled: canAct && abilityReady });
  button(ctx, 'wait', x + 192, by, 128, 48, 'Wait', { enabled: canAct && Boolean(sel) && !sel.acted });
  button(ctx, 'end', x + 332, by, 170, 48, 'End Phase ▸', { enabled: canAct, primary: true });
}

function drawBoard(ctx, g) {
  // Chart frame.
  const bw = BOARD.cols * BOARD.tile;
  const bh = BOARD.rows * BOARD.tile;
  ctx.fillStyle = 'rgba(10,24,28,0.55)';
  rr(ctx, BOARD.x - 14, BOARD.y - 14, bw + 28, bh + 28, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(232,179,75,0.55)';
  ctx.lineWidth = 2;
  rr(ctx, BOARD.x - 14, BOARD.y - 14, bw + 28, bh + 28, 16); ctx.stroke();
  for (let y = 0; y < BOARD.rows; y++) {
    for (let x = 0; x < BOARD.cols; x++) drawTile(ctx, g, x, y);
  }
  drawHighlights(ctx, g);
  const sorted = g.units.filter((u) => u.alive).slice().sort((a, b) => a.py - b.py);
  for (const unit of sorted) drawUnit(ctx, g, unit);
  // Particles and floating numbers.
  for (const p of g.particles) {
    const px = BOARD.x + p.x * BOARD.tile;
    const py = BOARD.y + p.y * BOARD.tile;
    ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(px, py, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of g.floats) {
    const c = tileCenter(f.x, f.y);
    const rise = f.t * 44;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - f.t / 1.15);
    ctx.font = '900 21px ' + SANS;
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(18,28,32,0.85)';
    ctx.strokeText(f.text, c.x, c.y - 40 - rise);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, c.x, c.y - 40 - rise);
    ctx.restore();
  }
}

function drawBanner(ctx, g) {
  if (!g.banner || g.bannerT <= 0) return;
  const a = Math.min(1, g.bannerT / 0.5);
  ctx.save();
  ctx.globalAlpha = a;
  ctx.fillStyle = 'rgba(18,40,46,0.88)';
  const w = 560;
  rr(ctx, VIEW.w / 2 - w / 2, 396, w, 84, 16); ctx.fill();
  ctx.strokeStyle = BRASS;
  ctx.lineWidth = 2.4;
  rr(ctx, VIEW.w / 2 - w / 2, 396, w, 84, 16); ctx.stroke();
  drawBell(ctx, VIEW.w / 2 - w / 2 + 52, 438, 24, BRASS);
  drawBell(ctx, VIEW.w / 2 + w / 2 - 52, 438, 24, BRASS);
  text(ctx, g.banner, VIEW.w / 2, 440, { size: 34, color: PARCH, font: FONT, weight: 700, align: 'center' });
  ctx.restore();
}

function overlay(ctx, alpha = 0.62) {
  ctx.fillStyle = 'rgba(10,24,28,' + alpha + ')';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
}

function drawTitle(ctx, g) {
  overlay(ctx, 0.45);
  const cx = VIEW.w / 2;
  drawBell(ctx, cx, 168, 54, BRASS);
  text(ctx, 'THE NINTH BELL', cx, 262, { size: 84, color: PARCH, font: FONT, weight: 700, align: 'center' });
  text(ctx, 'tactics of the flooded archive', cx, 316, { size: 25, color: '#bcd6cd', font: FONT, weight: 400, align: 'center' });
  wrap(ctx, 'Five Chartkeepers hold the causeways of a drowned archive against the Wreckborn, ' +
    'who climb from the shallows whenever a bell-shrine tolls. Three maps, one tide-clock, ' +
    'and a choir that must be silenced before the twelfth bell.',
    cx - 430, 362, 860, 27, { size: 18, color: '#e6dcc0', weight: 500, align: 'left' });
  // Mission cards.
  MISSIONS.forEach((m, i) => {
    const x = cx - 510 + i * 350;
    const unlocked = i === 0 || g.cleared[i - 1];
    ctx.fillStyle = unlocked ? 'rgba(239,227,194,0.96)' : 'rgba(120,130,125,0.75)';
    rr(ctx, x, 470, 320, 168, 14); ctx.fill();
    ctx.strokeStyle = 'rgba(122,90,40,0.8)';
    ctx.lineWidth = 2;
    rr(ctx, x, 470, 320, 168, 14); ctx.stroke();
    text(ctx, m.name, x + 22, 502, { size: 20, font: FONT, weight: 700 });
    wrap(ctx, m.objective, x + 22, 532, 276, 21, { size: 15, weight: 600, color: '#4a5a52' });
    text(ctx, g.cleared[i] ? '✓ channel closed' : unlocked ? '▸ click to play' : '🔒 clear the map before',
      x + 22, 606, { size: 15, weight: 800, color: g.cleared[i] ? '#2e6b3a' : TEAL });
    ui.buttons.push({ id: 'mission-' + i, x, y: 470, w: 320, h: 168, enabled: unlocked });
  });
  let y = 686;
  for (const line of HOW_TO.slice(0, 4)) {
    text(ctx, line, cx, y, { size: 15.5, color: '#cfe0d8', align: 'center', weight: 500 });
    y += 24;
  }
  text(ctx, 'Keyboard + mouse · plays offline · M for sound', cx, y + 8, { size: 14, color: '#9fb8ae', align: 'center', weight: 600 });
}

function drawBrief(ctx, g) {
  overlay(ctx, 0.55);
  const cx = VIEW.w / 2;
  panel(ctx, cx - 440, 210, 880, 470);
  text(ctx, g.mission.name, cx, 272, { size: 40, font: FONT, weight: 700, align: 'center' });
  text(ctx, g.mission.objective, cx, 318, { size: 19, color: TEAL, weight: 800, align: 'center' });
  wrap(ctx, g.mission.briefing, cx - 380, 362, 760, 27, { size: 18, weight: 500, color: '#3d4a42' });
  let y = 492;
  for (const line of HOW_TO.slice(3, 7)) {
    text(ctx, '·  ' + line, cx - 380, y, { size: 15.5, weight: 550, color: '#4a5a52' });
    y += 25;
  }
  button(ctx, 'begin', cx - 150, 606, 300, 56, 'Ring the bell — begin ▸', { primary: true });
}

function drawEnd(ctx, g, victory) {
  overlay(ctx, 0.58);
  const cx = VIEW.w / 2;
  drawBell(ctx, cx, 196, 44, victory ? BRASS : '#8a9a94');
  const title = g.screen === 'campaign' ? 'THE CHANNEL IS CLOSED' : victory ? 'THE BELL RINGS CLEAR' : 'THE BELLS FALL SILENT';
  text(ctx, title, cx, 286, { size: 56, color: PARCH, font: FONT, weight: 700, align: 'center' });
  const sub = g.screen === 'campaign'
    ? 'The Cantor is silent, the tide turns, and the archive dries its pages in the sun. Nine bells, all counted.'
    : victory
      ? g.mission.name + ' is held. The water retreats from the causeway, for now.'
      : (g.defeatReason || 'The Wreckborn hold the causeway tonight.');
  wrap(ctx, sub, cx - 420, 336, 840, 27, { size: 18, color: '#e6dcc0', weight: 500 });
  panel(ctx, cx - 320, 420, 640, 150);
  const s = g.stats;
  const rows = [
    ['Turns taken', String(g.turn)],
    ['Wreckborn felled', String(s.felled)],
    ['Chartkeepers lost', String(s.lost)],
    ['Damage dealt / taken', s.dealt + ' / ' + s.taken],
  ];
  rows.forEach(([label, value], i) => {
    const y = 452 + i * 30;
    text(ctx, label, cx - 280, y, { size: 16, weight: 600, color: '#4a5a52' });
    text(ctx, value, cx + 280, y, { size: 16, weight: 900, align: 'right' });
  });
  if (victory && g.screen !== 'campaign') {
    button(ctx, 'next', cx - 310, 610, 300, 56, 'Next map ▸', { primary: true });
    button(ctx, 'title', cx + 10, 610, 300, 56, 'Chart room (title)');
  } else if (g.screen === 'campaign') {
    button(ctx, 'again', cx - 310, 610, 300, 56, 'Play the campaign again', { primary: true });
    button(ctx, 'title', cx + 10, 610, 300, 56, 'Chart room (title)');
  } else {
    button(ctx, 'retry', cx - 310, 610, 300, 56, 'Try the map again', { primary: true });
    button(ctx, 'title', cx + 10, 610, 300, 56, 'Chart room (title)');
  }
}

export function render(ctx, g) {
  ui.buttons = [];
  drawBackdrop(ctx, g);
  drawHeader(ctx, g);
  if (g.mission) {
    drawBoard(ctx, g);
    if (g.screen === 'battle') drawSidePanel(ctx, g);
  }
  if (g.message && g.messageT > 0 && g.screen === 'battle') {
    ctx.fillStyle = 'rgba(18,40,46,0.88)';
    const w = Math.min(880, 60 + g.message.length * 9.4);
    rr(ctx, 64, 838, w, 42, 21); ctx.fill();
    text(ctx, g.message, 92, 860, { size: 16.5, color: PARCH, weight: 650 });
  }
  drawBanner(ctx, g);
  if (g.screen === 'title') drawTitle(ctx, g);
  else if (g.screen === 'brief') drawBrief(ctx, g);
  else if (g.screen === 'victory' || g.screen === 'campaign') drawEnd(ctx, g, true);
  else if (g.screen === 'defeat') drawEnd(ctx, g, false);
}
