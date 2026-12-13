// Oathline main: game state, the campaign flow (title, three
// battles, boon drafts, the road map, victory or defeat), turn
// activations in speed order, combat resolution with animation,
// and mouse plus keyboard input. Rules live in rules.js, enemy
// choices in ai.js, pixels in render.js, sound in audio.js.

import { KNIGHTS, RAIDERS, MAPS, BOONS } from './data.js';
import {
  reachableTiles, attackableEnemies, abilityAimTiles, abilityFootprint,
  previewAttack, applyDamage, oathPartners, threatTiles, unitAt, key,
} from './rules.js';
import { planEnemyActivation } from './ai.js';
import { drawGame, tileCenter, BOARD_X, BOARD_Y, CELL } from './render.js';
import { makeRng, rollPercent, pickSome } from './rng.js';
import { sfx, setMuted } from './audio.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');

const game = {
  screen: 'title',
  seed: Number(params.get('seed')) || 7,
  rng: makeRng(Number(params.get('seed')) || 7),
  shot: params.get('shot') || null,
  time: 0,
  buttons: [],
  hover: null,
  mode: 'move',
  showThreat: false,
  showHelp: false,
  muted: false,
  shake: 0,
  party: [],
  boons: {},
  boonNames: [],
  battle: null,
  stage: 0,
  routeTaken: [],
  draftChoices: [],
  draftTitle: '',
  routeNodes: [],
  mapTitle: '',
  endStats: [],
  stats: { rounds: 0, kills: 0, battlesWon: 0 },
  eliteReward: false,
};
window.__oathline = game;

// ---- campaign setup ------------------------------------------

function freshParty() {
  return KNIGHTS.map((def) => ({
    cls: def.cls, name: def.name, label: def.label, tag: def.tag,
    hp: def.hp, maxHp: def.hp, alive: true, shield: 0, burn: 0,
    poison: 0, flash: 0, side: 'player',
  }));
}

function startCampaign() {
  game.rng = makeRng(game.seed);
  game.party = freshParty();
  game.boons = {};
  game.boonNames = [];
  game.stage = 0;
  game.routeTaken = [];
  game.stats = { rounds: 0, kills: 0, battlesWon: 0 };
  game.eliteReward = false;
  startBattle('flats');
}

function makeUnit(def, side, x, y, id, name, partyIndex) {
  const center = tileCenter(x, y);
  return {
    id, side, partyIndex,
    cls: def.cls, name: name || def.label, label: def.label, tag: def.tag,
    weapon: def.weapon, ability: def.ability, abilityLabel: def.abilityLabel,
    abilityText: def.abilityText || '',
    x, y, px: center.x, py: center.y,
    hp: def.hp, maxHp: def.hp,
    move: def.move + (side === 'player' && game.boons.sandals ? 1 : 0),
    range: def.range.slice(), dmg: def.dmg, speed: def.speed,
    cd: 0, shield: side === 'player' && game.boons.aegis ? 4 : 0,
    burn: 0, poison: 0, flash: 0, alive: true,
  };
}

function startBattle(mapId) {
  const map = MAPS[mapId];
  const units = [];
  let nextId = 1;
  KNIGHTS.forEach((def, i) => {
    const member = game.party[i];
    if (!member.alive) return;
    const [x, y] = map.playerSpawns[i];
    const unit = makeUnit(def, 'player', x, y, nextId++, def.name, i);
    unit.hp = member.hp;
    unit.maxHp = member.maxHp;
    units.push(unit);
  });
  for (const spawn of map.enemies) {
    const def = RAIDERS[spawn.cls];
    units.push(makeUnit(def, 'enemy', spawn.x, spawn.y, nextId++, def.label, -1));
  }
  game.battle = {
    map, units, round: 1, queue: [], queueIdx: 0, activeId: null,
    phase: 'player', hasMoved: false, reach: null, attackable: [],
    aimTiles: [], threat: null, log: [], floaters: [], projectiles: [],
    pending: [], anim: null, banner: null, over: false,
  };
  game.screen = 'battle';
  game.mode = 'move';
  game.hover = null;
  log(map.battle + ': ' + map.name + ' - ' + map.objective + '.');
  setBanner(map.name, map.objective + ' · oathlines add +2 damage', 2.6);
  buildQueue();
  refreshThreat();
  beginActivation();
}

function buildQueue() {
  const battle = game.battle;
  battle.queue = battle.units
    .filter((u) => u.alive)
    .sort((a, b) => b.speed - a.speed
      || (a.side === b.side ? a.id - b.id : a.side === 'player' ? -1 : 1))
    .map((u) => u.id);
  battle.queueIdx = 0;
}

function activeUnit() {
  return game.battle.units.find((u) => u.id === game.battle.activeId) || null;
}

function log(line) {
  game.battle.log.push(line);
  if (game.battle.log.length > 40) game.battle.log.shift();
}

function setBanner(text, sub, seconds) {
  game.battle.banner = { text, sub, until: game.time + seconds };
}

function floater(unit, text, color, size = 21) {
  game.battle.floaters.push({
    x: unit.px, y: unit.py - 52, text, color, size, life: 1.25,
  });
}

function refreshThreat() {
  game.battle.threat = threatTiles(game.battle);
}

function refreshPlayerOptions() {
  const battle = game.battle;
  const unit = activeUnit();
  if (!unit || unit.side !== 'player') return;
  battle.reach = battle.hasMoved ? new Map() : reachableTiles(battle, unit);
  battle.attackable = attackableEnemies(battle, unit);
  battle.aimTiles = abilityAimTiles(battle, unit);
}

// ---- turn flow ------------------------------------------------

function beginActivation() {
  const battle = game.battle;
  if (battle.over) return;
  while (battle.queueIdx < battle.queue.length) {
    const unit = battle.units.find((u) => u.id === battle.queue[battle.queueIdx]);
    if (unit && unit.alive) break;
    battle.queueIdx++;
  }
  if (battle.queueIdx >= battle.queue.length) {
    battle.round++;
    game.stats.rounds++;
    buildQueue();
    setBanner('ROUND ' + battle.round, 'Speed order reshuffles; oathlines hold', 1.7);
    sfx.turn();
    beginActivation();
    return;
  }
  const unit = battle.units.find((u) => u.id === battle.queue[battle.queueIdx]);
  battle.activeId = unit.id;
  battle.hasMoved = false;
  game.mode = 'move';
  if (unit.cd > 0) unit.cd--;

  // Status ticks at the start of the sufferer's activation.
  let ticked = 0;
  if (unit.burn > 0) { ticked += 2; unit.burn--; }
  if (unit.poison > 0) { ticked += 2; unit.poison--; }
  if (ticked > 0) {
    const result = applyDamage(battle, unit, ticked);
    floater(unit, '-' + ticked + (unit.burn >= 0 && ticked > 2 ? ' burn+poison' : ' status'), '#ffb59d', 18);
    log(unit.name + ' suffers ' + ticked + ' from status effects.');
    if (result.died) {
      onUnitDeath(unit, null);
      if (!battle.over) schedule(0.7, endActivation);
      return;
    }
  }

  refreshThreat();
  if (unit.side === 'player') {
    battle.phase = 'player';
    refreshPlayerOptions();
    game.hover = { x: unit.x, y: unit.y };
    log(unit.name + ' to act. Move, strike, use ' + unit.abilityLabel + ', or wait.');
  } else {
    battle.phase = 'enemy';
    log(unit.name + ' (' + unit.label + ') is acting...');
    schedule(0.62, () => runEnemyActivation(unit));
  }
}

function schedule(delay, fn) {
  game.battle.pending.push({ at: game.time + delay, fn });
}

function endActivation() {
  const battle = game.battle;
  if (battle.over) return;
  battle.queueIdx++;
  refreshThreat();
  beginActivation();
}

function onUnitDeath(unit, killer) {
  log(unit.name + ' falls' + (killer ? ' to ' + killer.name : '') + '.');
  floater(unit, 'FALLEN', '#ff8a70', 20);
  sfx.death();
  game.shake = Math.max(game.shake, 5);
  if (unit.side === 'enemy') game.stats.kills++;
  checkBattleEnd();
}

function checkBattleEnd() {
  const battle = game.battle;
  if (battle.over) return true;
  const knightsAlive = battle.units.some((u) => u.alive && u.side === 'player');
  const raidersAlive = battle.units.some((u) => u.alive && u.side === 'enemy');
  if (knightsAlive && raidersAlive) return false;
  battle.over = true;
  battle.phase = 'over';
  // Sync the party before any screen reads it.
  for (const unit of battle.units) {
    if (unit.side === 'player' && unit.partyIndex >= 0) {
      const member = game.party[unit.partyIndex];
      member.hp = unit.hp;
      member.alive = unit.alive;
      member.shield = 0;
      member.burn = 0;
      member.poison = 0;
    }
  }
  if (!raidersAlive) {
    game.stats.battlesWon++;
    setBanner('VICTORY', battle.map.name + ' is yours', 2.4);
    sfx.victory();
    schedule(1.7, afterVictory);
  } else {
    setBanner('DEFEAT', 'The oath breaks on the salt', 2.4);
    sfx.defeat();
    schedule(1.7, () => {
      game.endStats = campaignStats();
      game.screen = 'defeat';
    });
  }
  return true;
}

function campaignStats() {
  const survivors = game.party.filter((m) => m.alive).length;
  return [
    'Battles won: ' + game.stats.battlesWon + ' of 3',
    'Raiders felled: ' + game.stats.kills,
    'Knights standing: ' + survivors + ' of 4',
    'Boons sworn: ' + (game.boonNames.length ? game.boonNames.join(', ') : 'none'),
  ];
}

function afterVictory() {
  // Survivors catch their breath between battles.
  for (const member of game.party) {
    if (member.alive) {
      const heal = Math.ceil(member.maxHp * (game.eliteReward ? 0.4 : 0.25));
      member.hp = Math.min(member.maxHp, member.hp + heal);
    }
  }
  game.eliteReward = false;
  if (game.stage >= 2) {
    game.endStats = campaignStats();
    game.screen = 'victory';
    return;
  }
  const pool = BOONS.filter((boon) => {
    if (['gilded', 'aegis', 'keen', 'hands'].includes(boon.id) && game.boons[boon.id]) return false;
    return true;
  });
  game.draftChoices = pickSome(game.rng, pool, 3);
  game.draftTitle = 'The raiders break and run. Survivors recover; draft one boon for the road ahead.';
  game.screen = 'draft';
}

function applyBoon(boon) {
  game.boons[boon.id] = true;
  game.boonNames.push(boon.name);
  if (boon.id === 'dressings') {
    for (const member of game.party) {
      if (member.alive) member.hp = Math.min(member.maxHp, member.hp + Math.ceil(member.maxHp * 0.4));
    }
  }
  if (boon.id === 'cloaks') {
    for (const member of game.party) {
      member.maxHp += 4;
      if (member.alive) member.hp += 4;
    }
  }
  buildRouteMap();
  game.screen = 'map';
}

function buildRouteMap() {
  const stage = game.stage;
  const node = (mapId, label, desc, icon, x, y, state) =>
    ({ mapId, label, desc, icon, x, y, state });
  game.routeNodes = [
    [node('flats', 'The Salt Flats', 'Battle 1 - the first oath', '1', 250, 338,
      stage >= 0 ? 'done' : 'open')],
    [
      node('aqueduct', 'Broken Aqueduct', 'Battle 2 - cross the brine channel', '2', 560, 252,
        stage === 0 ? 'open' : game.routeTaken.includes('aqueduct') ? 'done' : 'locked'),
      node('dunes', 'Dune Ambush', 'Battle 2 elite - richer recovery', '!', 560, 428,
        stage === 0 ? 'open' : game.routeTaken.includes('dunes') ? 'done' : 'locked'),
    ],
    [node('mesa', "Chief Varg's Mesa", 'Battle 3 - defeat the chief', '3', 880, 338,
      stage === 1 ? 'open' : 'locked')],
  ];
  game.mapTitle = stage === 0
    ? 'Choose your road: the aqueduct crossing, or the elite dune ambush.'
    : 'One road remains. Chief Varg waits on the mesa.';
}

// ---- combat ---------------------------------------------------

function animateMove(unit, path, onDone) {
  if (!path || path.length <= 1) {
    const center = tileCenter(unit.x, unit.y);
    unit.px = center.x;
    unit.py = center.y;
    onDone();
    return;
  }
  game.battle.anim = {
    type: 'move', unit, path, segment: 0, t: 0,
    segmentTime: 0.13, onDone,
  };
  sfx.move();
}

function moveUnitTo(unit, node, onDone) {
  unit.x = node.x;
  unit.y = node.y;
  animateMove(unit, node.path, onDone);
}

function launchProjectile(from, to, color, onHit) {
  const dx = to.px - from.px;
  const dy = (to.py - 18) - (from.py - 18);
  const dist = Math.hypot(dx, dy);
  const speed = 620;
  game.battle.projectiles.push({
    x: from.px, y: from.py - 18,
    vx: dx / dist * speed, vy: dy / dist * speed,
    tx: to.px, ty: to.py - 18,
    left: dist / speed, color, onHit,
  });
}

function dealDamage(attacker, defender, amount, label) {
  const result = applyDamage(game.battle, defender, amount);
  const parts = [];
  if (result.absorbed > 0) parts.push(result.absorbed + ' shield');
  if (result.hpLost > 0) parts.push('-' + result.hpLost);
  floater(defender, parts.join(' ') || '0', label === 'crit' ? '#ffd60a' : '#ff8a70',
    label === 'crit' ? 27 : 22);
  if (result.died) onUnitDeath(defender, attacker);
  return result;
}

function resolveAttack(attacker, defender, onDone) {
  const battle = game.battle;
  const preview = previewAttack(battle, attacker, defender, game.boons);
  const ranged = Math.abs(attacker.x - defender.x) + Math.abs(attacker.y - defender.y) > 1;
  const strike = () => {
    if (!defender.alive) { onDone(); return; }
    const roll = rollPercent(game.rng);
    if (roll > preview.hit) {
      const cover = preview.lines.some((l) => l.includes('brush cover'));
      floater(defender, cover ? 'MISS - cover!' : 'MISS', '#dbeafe', 20);
      log(attacker.name + ' misses ' + defender.name + ' (' + preview.hit + '% hit'
        + (cover ? ', brush cover' : '') + ').');
      sfx.miss();
      schedule(0.5, onDone);
      return;
    }
    const crit = roll <= 8;
    const amount = preview.dmg + (crit ? 3 : 0);
    log(attacker.name + ' hits ' + defender.name + ' for ' + amount
      + (preview.oath ? ' (oathline)' : '') + (crit ? ' - critical!' : '') + '.');
    if (attacker.cls === 'hexer' && defender.alive) defender.poison = 2;
    dealDamage(attacker, defender, amount, crit ? 'crit' : 'hit');
    if (crit) sfx.crit(); else sfx.hit();
    game.shake = Math.max(game.shake, crit ? 6 : 3.5);
    if (battle.over) return;
    if (preview.counter && defender.alive && attacker.alive) {
      schedule(0.55, () => {
        log(defender.name + ' counterattacks ' + attacker.name + ' for ' + preview.counter + '.');
        dealDamage(defender, attacker, preview.counter, 'hit');
        sfx.hit();
        if (!battle.over) schedule(0.5, onDone);
      });
    } else {
      schedule(0.55, onDone);
    }
  };
  if (ranged) {
    launchProjectile(attacker, defender,
      attacker.side === 'player' ? '#7dd3fc' : '#ffb59d', strike);
  } else {
    // Melee lunge: a quick shake toward the defender.
    game.shake = Math.max(game.shake, 2.5);
    schedule(0.22, strike);
  }
}

function abilityCooldown(unit) {
  const base = 3;
  return unit.side === 'player' && game.boons.hands ? Math.max(2, base - 1) : base;
}

function resolveAbility(unit, aimX, aimY, onDone) {
  const battle = game.battle;
  unit.cd = abilityCooldown(unit);
  const target = unitAt(battle, aimX, aimY);

  if (unit.ability === 'shieldwall') {
    unit.shield = Math.min(12, unit.shield + 6);
    floater(unit, '+6 shield', '#7dd3fc', 20);
    for (const partner of oathPartners(battle, unit)) {
      partner.shield = Math.min(12, partner.shield + 3);
      floater(partner, '+3 shield', '#7dd3fc', 17);
    }
    log(unit.name + ' raises the Shieldwall over the oathline.');
    sfx.shield();
    schedule(0.6, onDone);
    return;
  }
  if (unit.ability === 'mend' && target) {
    const healed = Math.min(9, target.maxHp - target.hp);
    target.hp += healed;
    target.burn = 0;
    target.poison = 0;
    floater(target, '+' + healed + ' HP', '#7ee8c7', 22);
    log(unit.name + ' mends ' + target.name + ' for ' + healed + ' and cleanses status.');
    sfx.mend();
    schedule(0.6, onDone);
    return;
  }
  if (unit.ability === 'pierce') {
    const footprint = abilityFootprint(battle, unit, aimX, aimY);
    const struck = footprint.map((t) => unitAt(battle, t.x, t.y))
      .filter((u) => u && u.side !== unit.side);
    log(unit.name + ' drives a Piercing Line through ' + struck.length + ' raider(s).');
    sfx.volley();
    for (const foe of struck) {
      if (rollPercent(game.rng) <= 95) {
        dealDamage(unit, foe, unit.dmg + 2, 'hit');
      } else {
        floater(foe, 'MISS', '#dbeafe', 18);
      }
    }
    game.shake = Math.max(game.shake, 4);
    if (!battle.over) schedule(0.65, onDone);
    return;
  }
  if (unit.ability === 'volley') {
    const footprint = abilityFootprint(battle, unit, aimX, aimY);
    const caught = footprint.map((t) => unitAt(battle, t.x, t.y))
      .filter((u) => u && u.id !== unit.id);
    log(unit.name + ' calls a volley onto ' + caught.length + ' unit(s) - friendly fire is real.');
    sfx.volley();
    schedule(0.35, () => {
      for (const victim of caught) {
        if (!victim.alive) continue;
        if (rollPercent(game.rng) <= 80) dealDamage(unit, victim, 4, 'hit');
        else floater(victim, 'MISS', '#dbeafe', 17);
      }
      game.shake = Math.max(game.shake, 4.5);
      if (!battle.over) schedule(0.6, onDone);
    });
    return;
  }
  if (unit.ability === 'hex' && target) {
    launchProjectile(unit, target, '#c77dbb', () => {
      log(unit.name + ' hexes ' + target.name + ': poison takes hold.');
      target.poison = 2;
      dealDamage(unit, target, 4, 'hit');
      sfx.hit();
      if (!battle.over) schedule(0.55, onDone);
    });
    return;
  }
  if (unit.ability === 'warcry') {
    let rallied = 0;
    for (const ally of battle.units) {
      if (!ally.alive || ally.side !== unit.side) continue;
      if (Math.abs(ally.x - unit.x) + Math.abs(ally.y - unit.y) <= 2) {
        ally.shield = Math.min(12, ally.shield + 4);
        floater(ally, '+4 shield', '#ffb59d', 17);
        rallied++;
      }
    }
    log(unit.name + ' bellows a Warcry; ' + rallied + ' raider(s) gain shield.');
    sfx.shield();
    game.shake = Math.max(game.shake, 4);
    schedule(0.65, onDone);
    return;
  }
  schedule(0.3, onDone);
}

function runEnemyActivation(unit) {
  const battle = game.battle;
  if (battle.over || !unit.alive) { endActivation(); return; }
  const plan = planEnemyActivation(battle, unit, game.boons);
  const act = () => {
    if (battle.over) return;
    const action = plan.action;
    if (action.type === 'attack') {
      const target = battle.units.find((u) => u.id === action.targetId);
      if (target && target.alive) {
        resolveAttack(unit, target, endActivation);
        return;
      }
    }
    if (action.type === 'ability') {
      resolveAbility(unit, action.aimX, action.aimY, endActivation);
      return;
    }
    log(unit.name + ' advances and holds.');
    schedule(0.4, endActivation);
  };
  if (plan.moveTo.x !== unit.x || plan.moveTo.y !== unit.y) {
    moveUnitTo(unit, plan.moveTo, () => schedule(0.28, act));
  } else {
    act();
  }
}

// ---- input ----------------------------------------------------

function playerCanAct() {
  const battle = game.battle;
  if (!battle || game.screen !== 'battle') return false;
  const unit = activeUnit();
  return battle.phase === 'player'
    && unit && unit.alive && unit.side === 'player' && !battle.anim;
}

function clickTile(x, y) {
  if (!playerCanAct()) return;
  const battle = game.battle;
  const unit = activeUnit();
  const clicked = unitAt(battle, x, y);

  if (game.mode === 'ability') {
    const valid = battle.aimTiles.some((t) => t.x === x && t.y === y);
    if (valid) {
      if (unit.ability === 'mend' && (!clicked || clicked.side !== 'player')) return;
      if (unit.ability === 'pierce'
          && !abilityFootprint(battle, unit, x, y)
            .some((t) => { const u = unitAt(battle, t.x, t.y); return u && u.side === 'enemy'; })) {
        log('Aim the Piercing Line at a raider.');
        return;
      }
      battle.phase = 'anim';
      resolveAbility(unit, x, y, endActivation);
      return;
    }
    game.mode = battle.hasMoved ? 'attack' : 'move';
    return;
  }

  if (clicked && clicked.side === 'enemy'
      && battle.attackable.some((u) => u.id === clicked.id)) {
    battle.phase = 'anim';
    resolveAttack(unit, clicked, endActivation);
    return;
  }

  if (!battle.hasMoved && battle.reach && battle.reach.has(key(x, y))
      && !(x === unit.x && y === unit.y)) {
    const node = battle.reach.get(key(x, y));
    battle.phase = 'anim';
    moveUnitTo(unit, node, () => {
      battle.hasMoved = true;
      battle.phase = 'player';
      game.mode = 'attack';
      refreshPlayerOptions();
      refreshThreat();
      const oath = oathPartners(battle, unit).length > 0;
      log(unit.name + ' moves' + (oath ? ' into the oathline (+2 damage).' : '.')
        + (battle.attackable.length ? ' Strike a red-ringed raider, or wait.' : ' No raider in range; wait or use the ability.'));
    });
    return;
  }

  if (clicked && clicked.id === unit.id) {
    game.mode = game.mode === 'attack' ? 'move' : 'attack';
    sfx.select();
  }
}

function handleAction(action) {
  if (action === 'start' || action === 'restart') {
    if (action === 'restart' && !params.get('seed')) {
      game.seed = Math.floor(Math.random() * 100000) + 1;
    }
    sfx.select();
    startCampaign();
    return;
  }
  if (action === 'help') { game.showHelp = true; return; }
  if (action === 'close-help') { game.showHelp = false; return; }
  if (action === 'sound') {
    game.muted = !game.muted;
    setMuted(game.muted);
    return;
  }
  if (action === 'threat') {
    game.showThreat = !game.showThreat;
    if (game.battle) refreshThreat();
    return;
  }
  if (action.startsWith('boon-')) {
    const boon = BOONS.find((b) => b.id === action.slice(5));
    if (boon) { sfx.mend(); applyBoon(boon); }
    return;
  }
  if (action.startsWith('route-')) {
    const mapId = action.slice(6);
    game.routeTaken.push(mapId);
    if (mapId === 'dunes') game.eliteReward = true;
    game.stage++;
    sfx.select();
    startBattle(mapId);
    return;
  }
  if (!playerCanAct()) return;
  const unit = activeUnit();
  if (action === 'mode-attack') { game.mode = 'attack'; sfx.select(); }
  if (action === 'mode-ability') {
    if (unit.ability === 'shieldwall') {
      game.battle.phase = 'anim';
      resolveAbility(unit, unit.x, unit.y, endActivation);
    } else {
      game.mode = 'ability';
      refreshPlayerOptions();
      sfx.select();
    }
  }
  if (action === 'wait') {
    log(unit.name + ' waits, holding the line.');
    endActivation();
  }
}

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (1280 / rect.width),
    y: (event.clientY - rect.top) * (720 / rect.height),
  };
}

canvas.addEventListener('mousemove', (event) => {
  const point = canvasPoint(event);
  const tx = Math.floor((point.x - BOARD_X) / CELL);
  const ty = Math.floor((point.y - BOARD_Y) / CELL);
  game.hover = (game.screen === 'battle' && tx >= 0 && ty >= 0 && tx < 11 && ty < 8)
    ? { x: tx, y: ty } : null;
});

canvas.addEventListener('click', (event) => {
  const point = canvasPoint(event);
  for (let i = game.buttons.length - 1; i >= 0; i--) {
    const button = game.buttons[i];
    if (point.x >= button.x && point.x <= button.x + button.w
        && point.y >= button.y && point.y <= button.y + button.h) {
      if (!button.disabled) handleAction(button.action);
      return;
    }
  }
  if (game.showHelp) return;
  const tx = Math.floor((point.x - BOARD_X) / CELL);
  const ty = Math.floor((point.y - BOARD_Y) / CELL);
  if (tx >= 0 && ty >= 0 && tx < 11 && ty < 8) clickTile(tx, ty);
});

window.addEventListener('keydown', (event) => {
  const k = event.key.toLowerCase();
  if (k === 'escape') {
    if (game.showHelp) game.showHelp = false;
    else if (game.mode === 'ability') game.mode = 'move';
    return;
  }
  if (k === 'h') { game.showHelp = !game.showHelp; return; }
  if (k === 'm') { handleAction('sound'); return; }
  if (k === 't') { handleAction('threat'); return; }
  if (game.screen === 'title' && (k === 'enter' || k === ' ')) {
    handleAction('start');
    return;
  }
  if (!playerCanAct()) return;
  const unit = activeUnit();
  if (!game.hover) game.hover = { x: unit.x, y: unit.y };
  const moves = {
    arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
    arrowleft: [-1, 0], a: null, arrowright: [1, 0], d: [1, 0],
  };
  if (k === 'a') { handleAction('mode-attack'); return; }
  if (k === 'q') { handleAction('mode-ability'); return; }
  if (k === ' ') { event.preventDefault(); handleAction('wait'); return; }
  if (k === 'enter') { clickTile(game.hover.x, game.hover.y); return; }
  const delta = moves[k];
  if (delta) {
    event.preventDefault();
    game.hover = {
      x: Math.max(0, Math.min(10, game.hover.x + delta[0])),
      y: Math.max(0, Math.min(7, game.hover.y + delta[1])),
    };
  }
});

// ---- update loop ----------------------------------------------

function update(dt) {
  const battle = game.battle;
  if (game.shake > 0) game.shake = Math.max(0, game.shake - dt * 26);
  if (!battle) return;

  for (const unit of battle.units) {
    if (unit.flash > 0) unit.flash = Math.max(0, unit.flash - dt * 2.2);
  }
  battle.floaters = battle.floaters.filter((f) => {
    f.y -= dt * 34;
    f.life -= dt * 0.85;
    return f.life > 0;
  });
  battle.projectiles = battle.projectiles.filter((shot) => {
    shot.x += shot.vx * dt;
    shot.y += shot.vy * dt;
    shot.left -= dt;
    if (shot.left <= 0) {
      shot.onHit();
      return false;
    }
    return true;
  });

  if (battle.anim && battle.anim.type === 'move') {
    const anim = battle.anim;
    anim.t += dt;
    const from = tileCenter(anim.path[anim.segment].x, anim.path[anim.segment].y);
    const to = tileCenter(anim.path[anim.segment + 1].x, anim.path[anim.segment + 1].y);
    const frac = Math.min(1, anim.t / anim.segmentTime);
    anim.unit.px = from.x + (to.x - from.x) * frac;
    anim.unit.py = from.y + (to.y - from.y) * frac;
    if (frac >= 1) {
      anim.segment++;
      anim.t = 0;
      if (anim.segment >= anim.path.length - 1) {
        const center = tileCenter(anim.unit.x, anim.unit.y);
        anim.unit.px = center.x;
        anim.unit.py = center.y;
        const done = anim.onDone;
        battle.anim = null;
        done();
      }
    }
  }

  const due = battle.pending.filter((item) => game.time >= item.at);
  battle.pending = battle.pending.filter((item) => game.time < item.at);
  for (const item of due) item.fn();
}

let lastTimestamp = performance.now();
function frame(timestamp) {
  const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
  lastTimestamp = timestamp;
  if (!game.shot) {
    game.time += dt;
    update(dt);
  }
  drawGame(ctx, game, game.shot ? 12.4 : game.time);
  requestAnimationFrame(frame);
}

// Boot: title screen, or a staged screenshot state.
game.party = freshParty();
if (game.shot) {
  stageShot(game, game.shot, {
    startBattle, buildQueue, refreshThreat, refreshPlayerOptions,
    buildRouteMap, log, setBanner,
  });
  game.time = 12.4;
}
requestAnimationFrame(frame);
