// Deterministic screenshot states (?shot=cover|battle|shrine|cantor).
// Each shot is the real game dealt a fixed hand — same seed, same orders —
// so the four screenshots are honest renders of this code, and anyone can
// reproduce them from shots.json.

import { byId, key, logLine, reachableTiles, startMission } from './engine.js';

function place(g, kindId, x, y, hp) {
  const unit = g.units.find((u) => u.kindId === kindId && u.alive);
  if (!unit) return null;
  unit.x = x; unit.y = y; unit.px = x; unit.py = y;
  if (hp !== undefined) unit.hp = hp;
  return unit;
}

function select(g, unit, hover) {
  g.selectedId = unit.id;
  g.mode = 'move';
  g.reachable = reachableTiles(g, unit);
  g.cursor = { x: unit.x, y: unit.y };
  if (hover) {
    g.hover = hover;
    const stop = g.reachable.get(key(hover.x, hover.y));
    g.pathPreview = stop ? stop.path : [];
  }
}

export function applyShot(g, shot) {
  g.shotMode = true;
  g.t = 6.4; // a fixed, lively moment for waves, kelp and whirlpools
  g.banner = null;
  g.bannerT = 0;

  if (shot === 'cover') {
    startMission(g, 0);
    // Mid-battle dressing behind the title: both lines advanced.
    place(g, 'captain', 4, 4); place(g, 'harpooner', 3, 2);
    place(g, 'tidecaller', 3, 6); place(g, 'runner', 5, 5);
    place(g, 'bulwark', 4, 3);
    place(g, 'husk', 7, 3, 11); place(g, 'brute', 8, 4, 24);
    g.cleared = [true, false, false];
    g.screen = 'title';
    g.banner = null; g.bannerT = 0;
    return true;
  }

  if (shot === 'battle') {
    startMission(g, 0);
    g.turn = 3;
    place(g, 'captain', 5, 4);
    const harpooner = place(g, 'harpooner', 4, 2);
    place(g, 'tidecaller', 3, 6);
    place(g, 'runner', 6, 6);
    place(g, 'bulwark', 5, 3, 29);
    place(g, 'husk', 7, 3, 9);
    place(g, 'brute', 8, 4, 21);
    const spitter = g.units.filter((u) => u.kindId === 'spitter')[0];
    spitter.x = 7; spitter.y = 1; spitter.px = 7; spitter.py = 1; spitter.hp = 14;
    logLine(g, 'The Captain hits Husk for 8.', 'good');
    logLine(g, 'Brute counters for 5.', 'bad');
    select(g, harpooner, { x: 6, y: 2 });
    g.message = 'Blue tiles are the Harpooner’s reach — the red marks are harpoon range.';
    g.messageT = 99;
    g.banner = null; g.bannerT = 0;
    return true;
  }

  if (shot === 'shrine') {
    startMission(g, 1);
    g.turn = 5;
    g.holdCount = 2;
    const captain = place(g, 'captain', 6, 3, 19);
    place(g, 'bulwark', 5, 4, 26);
    place(g, 'tidecaller', 5, 5);
    place(g, 'harpooner', 4, 4);
    place(g, 'runner', 7, 5, 13);
    const husk = g.units.filter((u) => u.kindId === 'husk')[0];
    husk.x = 7; husk.y = 3; husk.px = 7; husk.py = 3; husk.hp = 12;
    const brute = place(g, 'brute', 6, 1, 30);
    brute.pinned = true;
    const spitter = g.units.filter((u) => u.kindId === 'spitter')[0];
    spitter.x = 9; spitter.y = 4; spitter.px = 9; spitter.py = 4;
    logLine(g, 'The bell tolls! (2 of 3)', 'gold');
    logLine(g, 'A harpoon pins Brute to the planks.', 'good');
    select(g, captain, { x: 7, y: 3 });
    g.hover = { x: 7, y: 3 };
    g.message = 'One more toll closes the channel — hold the shrine!';
    g.messageT = 99;
    g.banner = null; g.bannerT = 0;
    return true;
  }

  if (shot === 'cantor') {
    startMission(g, 2);
    g.turn = 8;
    place(g, 'captain', 7, 4, 17);
    place(g, 'harpooner', 6, 2);
    place(g, 'tidecaller', 5, 5, 12);
    place(g, 'runner', 8, 6, 9);
    const bulwark = place(g, 'bulwark', 7, 5, 22);
    place(g, 'cantor', 10, 4, 23);
    const brutes = g.units.filter((u) => u.kindId === 'brute');
    brutes[0].x = 9; brutes[0].y = 3; brutes[0].px = 9; brutes[0].py = 3; brutes[0].hp = 18;
    brutes[1].x = 9; brutes[1].y = 5; brutes[1].px = 9; brutes[1].py = 5;
    logLine(g, 'The Cantor hymns, and the Wreckborn knit back together.', 'bad');
    logLine(g, 'The Runner hits Husk for 6 (flanked!).', 'good');
    const captain = g.units.find((u) => u.kindId === 'captain');
    select(g, captain, { x: 8, y: 4 });
    bulwark.shield = 6;
    g.message = 'Turn 8 of 12 — break the guard and silence the Cantor.';
    g.messageT = 99;
    g.banner = null; g.bannerT = 0;
    return true;
  }

  return false;
}
