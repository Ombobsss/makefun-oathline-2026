// Oathline data: unit classes, terrain, the three-battle campaign
// maps, the boons drafted between battles, and the help text.
// Everything here is plain data; rules.js reads it, render.js
// draws it, and no other file hard-codes a stat.

export const BOARD_W = 11;
export const BOARD_H = 8;

// Terrain keyed by the character used in the map grids below.
// cover: hit-chance penalty for a defender standing here.
// high:  ranged units here gain range and accuracy.
// blocksSight: rocks stop arrows and bolts.
export const TERRAIN = {
  '.': { name: 'Salt crust', moveCost: 1, cover: 0, passable: true },
  s: { name: 'Pale salt', moveCost: 1, cover: 0, passable: true },
  f: { name: 'Brush', moveCost: 2, cover: 15, passable: true },
  h: { name: 'Mesa top', moveCost: 2, cover: 0, high: true, passable: true },
  r: { name: 'Boulders', moveCost: 99, cover: 0, passable: false, blocksSight: true },
  w: { name: 'Brine pool', moveCost: 99, cover: 0, passable: false },
  b: { name: 'Plank bridge', moveCost: 1, cover: 0, passable: true },
};

// The four banner-knights the player leads. range is [min, max]
// in Manhattan tiles; ability is the key rules.js resolves.
export const KNIGHTS = [
  {
    cls: 'vanguard', name: 'Bram', label: 'Vanguard', tag: 'VAN',
    hp: 30, move: 4, range: [1, 1], dmg: 8, speed: 5,
    ability: 'shieldwall', abilityLabel: 'Shieldwall',
    abilityText: 'Gain 6 shield; oath-neighbours gain 3.',
    weapon: 'Tower shield and short sword',
  },
  {
    cls: 'lancer', name: 'Sella', label: 'Lancer', tag: 'LAN',
    hp: 24, move: 5, range: [1, 2], dmg: 7, speed: 8,
    ability: 'pierce', abilityLabel: 'Piercing Line',
    abilityText: 'Strike every raider in a line of 3 tiles, ignoring cover.',
    weapon: 'Long lance, reach 2',
  },
  {
    cls: 'arbalest', name: 'Ivo', label: 'Arbalest', tag: 'ARB',
    hp: 20, move: 4, range: [2, 4], dmg: 7, speed: 6,
    ability: 'volley', abilityLabel: 'Bolt Volley',
    abilityText: 'Rain bolts on a 3x3 patch at range 2-4 for 4 damage.',
    weapon: 'Heavy crossbow, range 2-4',
  },
  {
    cls: 'mender', name: 'Tamsin', label: 'Mender', tag: 'MEN',
    hp: 21, move: 4, range: [1, 2], dmg: 5, speed: 7,
    ability: 'mend', abilityLabel: 'Mend',
    abilityText: 'Heal an ally within 3 tiles for 9 and cleanse burn or poison.',
    weapon: 'Field staff and poultices',
  },
];

// The raider force. Same stat shape as the knights so one rules
// path resolves both sides; ai.js adds the temperament.
export const RAIDERS = {
  brute: {
    cls: 'brute', label: 'Brute', tag: 'BRU',
    hp: 34, move: 3, range: [1, 1], dmg: 9, speed: 4,
    ability: 'shove', abilityLabel: 'Shove',
    weapon: 'Iron maul',
  },
  skirmisher: {
    cls: 'skirmisher', label: 'Skirmisher', tag: 'SKI',
    hp: 20, move: 6, range: [1, 1], dmg: 6, speed: 9,
    ability: 'dart', abilityLabel: 'Dart',
    weapon: 'Twin knives',
  },
  raiderArcher: {
    cls: 'raiderArcher', label: 'Raider Archer', tag: 'ARC',
    hp: 19, move: 4, range: [2, 4], dmg: 6, speed: 6,
    ability: 'volley', abilityLabel: 'Arrow Volley',
    weapon: 'Short bow, range 2-4',
  },
  hexer: {
    cls: 'hexer', label: 'Hexer', tag: 'HEX',
    hp: 18, move: 4, range: [1, 3], dmg: 5, speed: 7,
    ability: 'hex', abilityLabel: 'Salt Hex',
    weapon: 'Hex bolts that poison',
  },
  chief: {
    cls: 'chief', label: 'Chief Varg', tag: 'CHIEF',
    hp: 46, move: 4, range: [1, 2], dmg: 10, speed: 6,
    ability: 'warcry', abilityLabel: 'Warcry',
    weapon: 'Banner-axe, reach 2',
  },
};

// Campaign maps. Rows are strings of terrain characters, 11x8.
// playerSpawns are [x, y] for Bram, Sella, Ivo, Tamsin in order.
export const MAPS = {
  flats: {
    id: 'flats', name: 'The Salt Flats', battle: 'Battle 1 of 3',
    objective: 'Rout the raider band',
    grid: [
      '..f....f...',
      '.s..rr...s.',
      '....rr..f..',
      '.f...hh....',
      '.....hh..f.',
      '..f......s.',
      '.s...rr....',
      '....f....f.',
    ],
    playerSpawns: [[1, 3], [1, 4], [0, 2], [0, 5]],
    enemies: [
      { cls: 'brute', x: 9, y: 3 },
      { cls: 'skirmisher', x: 8, y: 5 },
      { cls: 'raiderArcher', x: 10, y: 1 },
      { cls: 'hexer', x: 9, y: 6 },
    ],
  },
  aqueduct: {
    id: 'aqueduct', name: 'The Broken Aqueduct', battle: 'Battle 2 of 3',
    objective: 'Cross the brine channel and rout the guard',
    grid: [
      '....w..f...',
      '.f..w..rr..',
      '....w......',
      '..f.bbb.hh.',
      '....w..hh..',
      '.s..w...f..',
      '....w..rr..',
      '..f.w......',
    ],
    playerSpawns: [[1, 3], [2, 4], [0, 2], [0, 5]],
    enemies: [
      { cls: 'brute', x: 8, y: 3 },
      { cls: 'skirmisher', x: 7, y: 5 },
      { cls: 'raiderArcher', x: 10, y: 2 },
      { cls: 'hexer', x: 9, y: 6 },
      { cls: 'skirmisher', x: 10, y: 5 },
    ],
  },
  dunes: {
    id: 'dunes', name: 'The Dune Ambush', battle: 'Battle 2 of 3 - elite',
    objective: 'Survive the ambush for a richer boon',
    grid: [
      '.f....hh...',
      '...rr.hh.f.',
      '..f........',
      '.hh..rr..f.',
      '.hh.....s..',
      '....f..rr..',
      '.s.....f...',
      '..f....hh..',
    ],
    playerSpawns: [[1, 3], [1, 4], [0, 2], [0, 5]],
    enemies: [
      { cls: 'brute', x: 8, y: 4 },
      { cls: 'skirmisher', x: 7, y: 2 },
      { cls: 'skirmisher', x: 9, y: 6 },
      { cls: 'raiderArcher', x: 10, y: 1 },
      { cls: 'hexer', x: 9, y: 3 },
      { cls: 'brute', x: 10, y: 5 },
    ],
  },
  mesa: {
    id: 'mesa', name: "Chief Varg's Mesa", battle: 'Battle 3 of 3',
    objective: 'Defeat Chief Varg and his guard',
    grid: [
      '..f..hh..f.',
      '....hhhh...',
      '.rr.hh...s.',
      '....hh..rr.',
      '.f......f..',
      '...rr......',
      '.s....f..f.',
      '....f......',
    ],
    playerSpawns: [[1, 4], [1, 5], [0, 3], [0, 6]],
    enemies: [
      { cls: 'chief', x: 8, y: 2 },
      { cls: 'brute', x: 7, y: 4 },
      { cls: 'skirmisher', x: 9, y: 5 },
      { cls: 'raiderArcher', x: 10, y: 1 },
      { cls: 'hexer', x: 9, y: 6 },
      { cls: 'skirmisher', x: 6, y: 1 },
    ],
  },
};

// Boons drafted after each won battle; main.js applies the pick.
export const BOONS = [
  { id: 'gilded', name: 'Gilded Oath', text: 'The oathline adds +1 more damage (now +3 in all).' },
  { id: 'aegis', name: 'Aegis Banners', text: 'Every knight starts each battle with 4 shield.' },
  { id: 'dressings', name: 'Field Dressings', text: 'Heal the whole party for 40% right now.' },
  { id: 'sandals', name: 'Swift Sandals', text: 'Every knight moves +1 tile each activation.' },
  { id: 'keen', name: 'Keen Eyes', text: 'Every knight gains +10% hit chance.' },
  { id: 'cloaks', name: 'Thick Cloaks', text: 'Every knight gains +4 max HP and heals 4.' },
  { id: 'hands', name: 'Quick Hands', text: 'Abilities recharge 1 round sooner.' },
];

export const HELP_LINES = [
  'THE OATHLINE - allies standing shoulder to shoulder are linked',
  'by a golden line: their attacks deal +2 damage and hits on',
  'them land 2 softer. Break formation and the oath breaks.',
  '',
  'ACTIVATIONS - units act in speed order, shown along the',
  'bottom. On a knight\'s turn: move (blue tiles), then attack',
  'a red-ringed raider, use the ability, or wait. Space waits.',
  '',
  'TERRAIN - brush gives cover (-15% to be hit) but costs 2',
  'move. Mesa tops give ranged units +1 range and +10% hit.',
  'Boulders block sight and movement; brine pools cannot be',
  'crossed except by the plank bridge.',
  '',
  'PREVIEW - hover any raider to see damage, hit chance, cover,',
  'oath and counterattack before you commit. A melee defender',
  'who survives strikes back for half damage.',
  '',
  'CAMPAIGN - win three battles. Draft a boon after each win,',
  'choose your road on the map, and bring Chief Varg down.',
  'HP carries between battles; fallen knights stay fallen.',
];
