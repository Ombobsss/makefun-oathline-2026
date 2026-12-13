// Staged screenshot states for Oathline, reached with
// ?shot=cover|ability|map. Each one is a real battle or screen
// state of the game's own code, arranged mid-story so the three
// screenshots show the oathline, a damage preview, an area
// ability footprint and the campaign road. Nothing is composited.

import { tileCenter } from './render.js';

function place(battle, cls, x, y, hp, extra = {}) {
  const unit = battle.units.find((u) => u.cls === cls && u.alive);
  if (!unit) return null;
  unit.x = x;
  unit.y = y;
  const center = tileCenter(x, y);
  unit.px = center.x;
  unit.py = center.y;
  if (hp !== undefined) unit.hp = hp;
  Object.assign(unit, extra);
  return unit;
}

function setQueue(battle, classes) {
  const used = new Set();
  battle.queue = classes
    .map((cls) => battle.units.find((u) => u.cls === cls && !used.has(u.id)))
    .filter(Boolean)
    .map((u) => {
      used.add(u.id);
      return u.id;
    });
  battle.queueIdx = 0;
}

function freezeBattle(game, helpers, activeCls, hover, mode, logLine) {
  const battle = game.battle;
  const active = battle.units.find((u) => u.cls === activeCls);
  battle.activeId = active.id;
  battle.queueIdx = battle.queue.indexOf(active.id);
  battle.phase = 'player';
  battle.hasMoved = false;
  battle.banner = null;
  battle.pending = [];
  battle.log = [logLine];
  game.mode = mode;
  game.hover = hover;
  helpers.refreshThreat();
  helpers.refreshPlayerOptions();
  return active;
}

export function stageShot(game, shot, helpers) {
  game.boons = {};
  game.boonNames = [];
  game.stage = 0;
  game.routeTaken = [];

  if (shot === 'map') {
    // After Battle 1: boon drafted, road choice open, party worn.
    game.party[0].hp = 24;
    game.party[1].hp = 18;
    game.party[2].hp = 20;
    game.party[3].hp = 15;
    game.boons = { gilded: true };
    game.boonNames = ['Gilded Oath'];
    helpers.buildRouteMap();
    game.screen = 'map';
    return;
  }

  if (shot === 'ability') {
    game.stage = 1;
    game.routeTaken = ['aqueduct'];
    helpers.startBattle('aqueduct');
    const battle = game.battle;
    battle.round = 3;
    place(battle, 'vanguard', 6, 3, 23, { shield: 4 });
    place(battle, 'lancer', 6, 4, 17);
    place(battle, 'arbalest', 4, 3, 16);
    place(battle, 'mender', 3, 4, 19);
    place(battle, 'brute', 8, 3, 22);
    // Two skirmishers spawn here; place both by hand.
    const skirmishers = battle.units.filter((u) => u.cls === 'skirmisher');
    const spots = [[7, 4, 12], [10, 5, 20]];
    skirmishers.forEach((unit, i) => {
      const [x, y, hp] = spots[i];
      unit.x = x; unit.y = y; unit.hp = hp;
      const center = tileCenter(x, y);
      unit.px = center.x; unit.py = center.y;
      if (i === 0) unit.burn = 1;
    });
    place(battle, 'raiderArcher', 10, 2, 19);
    place(battle, 'hexer', 9, 4, 10);
    setQueue(battle, ['skirmisher', 'skirmisher', 'lancer', 'hexer', 'mender',
      'arbalest', 'raiderArcher', 'vanguard', 'brute']);
    const active = freezeBattle(game, helpers, 'arbalest', { x: 8, y: 3 }, 'ability',
      'Ivo aims a Bolt Volley at the bridge guard: three raiders in the red patch.');
    battle.floaters = [
      { x: battle.units.find((u) => u.cls === 'vanguard').px, y: battle.units.find((u) => u.cls === 'vanguard').py - 54, text: '+4 shield', color: '#7dd3fc', size: 18, life: 1.2 },
    ];
    void active;
    return;
  }

  // Cover: Battle 1, round 2, Ivo oath-bound and lining up a
  // lethal shot on the Hexer while Sella's hit still floats.
  helpers.startBattle('flats');
  const battle = game.battle;
  battle.round = 2;
  place(battle, 'vanguard', 5, 3, 26, { shield: 3 });
  place(battle, 'lancer', 5, 4, 21);
  place(battle, 'arbalest', 4, 3, 20);
  place(battle, 'mender', 4, 4, 19);
  place(battle, 'brute', 7, 3, 27);
  place(battle, 'skirmisher', 7, 5, 14);
  place(battle, 'raiderArcher', 9, 1, 19);
  place(battle, 'hexer', 7, 4, 7);
  setQueue(battle, ['skirmisher', 'lancer', 'hexer', 'mender',
    'arbalest', 'raiderArcher', 'vanguard', 'brute']);
  freezeBattle(game, helpers, 'arbalest', { x: 7, y: 4 }, 'move',
    'Sella strikes the Skirmisher for 6 (oathline). Ivo to act: the Hexer is in range.');
  const skirmisher = battle.units.find((u) => u.cls === 'skirmisher');
  const brute = battle.units.find((u) => u.cls === 'brute');
  battle.floaters = [
    { x: skirmisher.px + 46, y: skirmisher.py - 8, text: '-6', color: '#ff8a70', size: 23, life: 1.2 },
    { x: brute.px + 44, y: brute.py - 30, text: 'OATH +2', color: '#f4c542', size: 17, life: 1.2 },
  ];
}
