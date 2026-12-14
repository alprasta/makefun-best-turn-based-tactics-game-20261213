// The Ninth Bell — data tables.
// A flooded archive of chart-isles, defended by five Chartkeepers against
// the Wreckborn: drowned sailors who climb out of the shallows whenever a
// bell-shrine tolls. Everything the engine and renderer need to know about
// terrain, unit kinds and the three campaign maps lives in this file.

export const VIEW = { w: 1600, h: 900 };
export const BOARD = { x: 64, y: 132, tile: 76, cols: 12, rows: 9 };

// Terrain legend used by the mission maps below.
//   .  charted sand      plain ground, cost 1
//   ~  shallows          wading is slow, cost 2, no cover
//   #  reef rock         impassable, blocks the tile completely
//   f  kelpwood          cost 2, cover: attacks into it deal 3 less
//   ^  bell-tower rise   cost 2, high ground: +1 attack range, +2 damage
//   B  bell-shrine       cost 1, objective tile, heals its occupant by 2
//   o  whirlpool         cost 1, occupant takes 3 damage at phase start
//   =  causeway planks   cost 1, raised walkway over the water
export const TERRAIN = {
  '.': { name: 'Charted sand', cost: 1, cover: 0 },
  '~': { name: 'Shallows', cost: 2, cover: 0 },
  '#': { name: 'Reef rock', cost: 99, cover: 0, solid: true },
  f: { name: 'Kelpwood', cost: 2, cover: 3 },
  '^': { name: 'Bell-tower rise', cost: 2, cover: 0, high: true },
  B: { name: 'Bell-shrine', cost: 1, cover: 1, shrine: true },
  o: { name: 'Whirlpool', cost: 1, cover: 0, hazard: 3 },
  '=': { name: 'Causeway', cost: 1, cover: 0 },
};

// Unit kinds. `range` is [min, max] in Manhattan tiles. Every kind has one
// signature ability on a cooldown; `speed` orders the turn ribbon.
export const KINDS = {
  captain: {
    name: 'Captain', title: 'Keeper of the Ninth Bell', side: 'player',
    hp: 30, move: 5, atk: 10, def: 3, range: [1, 1], speed: 7,
    weapon: 'Brass sabre', glyph: 'C', hue: '#e8b34b',
    ability: { id: 'rally', name: 'Rally the Watch', cd: 3,
      text: 'Every ally within 2 tiles gains +2 move this phase and shakes off Pin.' },
    blurb: 'Counts the bells. Has never once lost count.',
  },
  harpooner: {
    name: 'Harpooner', title: 'Long arm of the causeway', side: 'player',
    hp: 23, move: 5, atk: 9, def: 2, range: [2, 3], speed: 6,
    weapon: 'Whalebone harpoon', glyph: 'H', hue: '#57c7d4',
    ability: { id: 'pin', name: 'Pinning Throw', cd: 2,
      text: 'A harpoon through the coat-tails: the target cannot move next phase.' },
    blurb: 'Can thread a harpoon through a keyhole at thirty paces.',
  },
  tidecaller: {
    name: 'Tidecaller', title: 'Reads the water like a ledger', side: 'player',
    hp: 21, move: 4, atk: 8, def: 2, range: [1, 2], speed: 5,
    weapon: 'Saltwater surge', glyph: 'T', hue: '#7fd08c',
    ability: { id: 'mend', name: 'Mending Tide', cd: 2,
      text: 'Restore 9 HP to an ally within 3 tiles (or herself).' },
    blurb: 'The tide owes her money. It pays in small mercies.',
  },
  runner: {
    name: 'Runner', title: 'Fastest feet on the causeway', side: 'player',
    hp: 22, move: 7, atk: 8, def: 2, range: [1, 1], speed: 9,
    weapon: 'Twin chart-knives', glyph: 'R', hue: '#e8845a',
    ability: { id: 'dash', name: 'Second Wind', cd: 2,
      text: 'Move again, up to 4 tiles, after acting.' },
    blurb: 'Delivers the charts. Outruns the weather doing it.',
  },
  bulwark: {
    name: 'Bulwark', title: 'A door that learned to walk', side: 'player',
    hp: 38, move: 4, atk: 9, def: 5, range: [1, 1], speed: 3,
    weapon: 'Archive door, sharpened', glyph: 'B', hue: '#b8a6e8',
    ability: { id: 'guard', name: 'Stand Behind Me', cd: 2,
      text: 'Shield an adjacent ally: the next hit on them deals 6 less.' },
    blurb: 'Carries the old archive door. It has opinions about arrows.',
  },
  husk: {
    name: 'Husk', title: 'Wreckborn deckhand', side: 'enemy',
    hp: 14, move: 5, atk: 6, def: 1, range: [1, 1], speed: 5,
    weapon: 'Rusty cutlass', glyph: 'h', hue: '#9db4a0',
    ability: null,
    blurb: 'Still wearing its oilskin. Still reporting for duty.',
  },
  spitter: {
    name: 'Spitter', title: 'Wreckborn gunner', side: 'enemy',
    hp: 12, move: 4, atk: 6, def: 0, range: [2, 3], speed: 4,
    weapon: 'Brackish spit', glyph: 's', hue: '#a8c256',
    ability: null,
    blurb: 'The sea taught it one trick and it practises constantly.',
  },
  brute: {
    name: 'Brute', title: 'Wreckborn bosun', side: 'enemy',
    hp: 26, move: 4, atk: 9, def: 2, range: [1, 1], speed: 2,
    weapon: 'Anchor on a chain', glyph: 'b', hue: '#c2564f',
    ability: null,
    blurb: 'Swings the anchor first and asks the tide later.',
  },
  cantor: {
    name: 'The Cantor', title: 'Voice of the sunken choir', side: 'enemy',
    hp: 34, move: 4, atk: 9, def: 2, range: [1, 3], speed: 6,
    weapon: 'Drowned hymn', glyph: 'K', hue: '#e05a8a',
    ability: { id: 'hymn', name: 'Hymn of the Deep', cd: 3,
      text: 'Every Wreckborn within 3 tiles regains 5 HP.' },
    blurb: 'It sings the ships down. The bells sing back.',
  },
};

export const PLAYER_ROSTER = ['captain', 'harpooner', 'tidecaller', 'runner', 'bulwark'];

// Three campaign maps. Each one ends: rout the Wreckborn, hold the shrine,
// or silence the Cantor before the tide-clock runs out.
export const MISSIONS = [
  {
    id: 'causeway',
    name: 'I. The Causeway Toll',
    objective: 'Rout the Wreckborn',
    briefing: 'The dawn watch found wet footprints on the causeway planks. ' +
      'Five Chartkeepers, one narrow road, and whatever climbed out of the shallows.',
    turnLimit: 14,
    map: [
      '~~~....f.~~~',
      '~~..ff...#~~',
      '~..=====...~',
      '..f.=.o=.f..',
      '....=.=.^...',
      '.ff.=.=..f..',
      '~~..=====..~',
      '~~~..f...~~~',
      '~~~~....~~~~',
    ],
    players: [[1, 4], [1, 2], [0, 5], [2, 6], [1, 3]],
    enemies: [
      ['husk', 9, 3], ['husk', 10, 5], ['spitter', 10, 2],
      ['husk', 8, 6], ['spitter', 9, 7], ['brute', 10, 4],
    ],
  },
  {
    id: 'shrine',
    name: 'II. Hold the Bell-Shrine',
    objective: 'Hold the shrine for 3 of your phases, or rout the Wreckborn',
    briefing: 'The shrine bell must toll three times to close the channel. ' +
      'Stand a Chartkeeper on the shrine at the end of your phase to ring it. ' +
      'The Wreckborn would rather it stayed silent.',
    turnLimit: 16,
    holdNeeded: 3,
    map: [
      'f...~~~...f.',
      '..ff.~.~.ff.',
      '....~...~...',
      '.f..~.B.~.f.',
      '....~...~...',
      '..^......^..',
      '.ff..o..ff..',
      '....~~~.....',
      '~~..~~~..~~~',
    ],
    players: [[4, 6], [3, 7], [5, 7], [6, 6], [5, 5]],
    enemies: [
      ['husk', 1, 1], ['husk', 10, 1], ['spitter', 0, 3], ['spitter', 11, 3],
      ['husk', 2, 0], ['husk', 9, 0], ['brute', 5, 0], ['spitter', 6, 1],
    ],
  },
  {
    id: 'cantor',
    name: 'III. Silence the Cantor',
    objective: 'Defeat the Cantor before turn 12',
    briefing: 'Something in the flooded choir is singing the tide in. ' +
      'Cross the whirlpool flats, break its guard, and stop the hymn ' +
      'before the twelfth bell.',
    turnLimit: 12,
    bossKind: 'cantor',
    map: [
      '~~..f...f.~~',
      '~..##...##..',
      '....o...o...',
      '.f...===..f.',
      '.....=B=....',
      '.f...===..f.',
      '....o...o...',
      '..^.......^.',
      '~~~..f..f~~~',
    ],
    players: [[1, 7], [2, 8], [0, 6], [3, 7], [1, 5]],
    enemies: [
      ['cantor', 10, 4], ['brute', 9, 3], ['brute', 9, 5],
      ['spitter', 11, 2], ['spitter', 11, 6],
      ['husk', 7, 2], ['husk', 7, 6],
    ],
  },
];

export const HOW_TO = [
  'Click a Chartkeeper, then a blue tile to move. Red tiles are attack range.',
  'Hover an enemy in range to see the forecast before you commit.',
  'Each unit moves and acts once per phase. Abilities recharge over turns.',
  'Kelpwood is cover (-3 damage taken). High ground: +1 range, +2 damage.',
  'Flanking: +2 damage when an ally stands on the far side of your target.',
  'Defenders counterattack if you strike from inside their range.',
  'Keys: arrows move the cursor, Enter selects, Tab cycles units,',
  'Q uses the ability, E ends your phase, Esc cancels, M mutes.',
];
