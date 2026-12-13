// Oathline rules: movement reach, line of sight, the oathline,
// damage previews and ability targeting. Pure functions over the
// battle state; main.js owns time, ai.js owns enemy choices,
// render.js owns pixels. No function here mutates a unit except
// applyDamage, which every damage path shares.

import { BOARD_W, BOARD_H, TERRAIN } from './data.js';

export const key = (x, y) => x + ',' + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < BOARD_W && y < BOARD_H;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function terrainAt(battle, x, y) {
  if (!inBounds(x, y)) return TERRAIN.r;
  return TERRAIN[battle.map.grid[y][x]] || TERRAIN['.'];
}

export function unitAt(battle, x, y) {
  return battle.units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

export function livingUnits(battle, side) {
  return battle.units.filter((u) => u.alive && (!side || u.side === side));
}

// Allies standing orthogonally adjacent: the oathline itself.
// A unit with at least one partner is "oath-bound".
export function oathPartners(battle, unit) {
  return battle.units.filter((u) =>
    u.alive && u.id !== unit.id && u.side === unit.side && manhattan(u, unit) === 1);
}

export function isOathBound(battle, unit) {
  return oathPartners(battle, unit).length > 0;
}

// Dijkstra reach over terrain costs. Allies may be passed through
// but not stopped on; enemies block the path entirely. Returns a
// Map of "x,y" -> {x, y, cost, path} including the start tile.
export function reachableTiles(battle, unit) {
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] };
  best.set(key(unit.x, unit.y), start);
  const frontier = [start];
  while (frontier.length > 0) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    if (best.get(key(cur.x, cur.y)).cost < cur.cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const terrain = terrainAt(battle, nx, ny);
      if (!terrain.passable) continue;
      const occupant = unitAt(battle, nx, ny);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = cur.cost + terrain.moveCost;
      if (cost > unit.move) continue;
      const seen = best.get(key(nx, ny));
      if (seen && seen.cost <= cost) continue;
      const node = { x: nx, y: ny, cost, path: cur.path.concat([{ x: nx, y: ny }]) };
      best.set(key(nx, ny), node);
      frontier.push(node);
    }
  }
  // Tiles occupied by allies are corridors, not destinations.
  for (const [k, node] of best) {
    const occupant = unitAt(battle, node.x, node.y);
    if (occupant && occupant.id !== unit.id) best.delete(k);
  }
  return best;
}

// Bresenham sight line; only boulders block, units never do.
export function hasLineOfSight(battle, x1, y1, x2, y2) {
  let dx = Math.abs(x2 - x1);
  let dy = Math.abs(y2 - y1);
  const sx = x1 < x2 ? 1 : -1;
  const sy = y1 < y2 ? 1 : -1;
  let err = dx - dy;
  let x = x1;
  let y = y1;
  for (let guard = 0; guard < 64; guard++) {
    if (x === x2 && y === y2) return true;
    if (!(x === x1 && y === y1) && terrainAt(battle, x, y).blocksSight) return false;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
  }
  return true;
}

// Effective weapon range, with the mesa-top bonus for ranged arms.
export function effectiveRange(battle, unit) {
  const [min, max] = unit.range;
  const highBonus = max > 1 && terrainAt(battle, unit.x, unit.y).high ? 1 : 0;
  return [min, max + highBonus];
}

export function canAttackFrom(battle, attacker, fromX, fromY, defender) {
  const dist = Math.abs(fromX - defender.x) + Math.abs(fromY - defender.y);
  const [min, max] = effectiveRange(battle, { ...attacker, x: fromX, y: fromY });
  if (dist < min || dist > max) return false;
  if (dist > 1 && !hasLineOfSight(battle, fromX, fromY, defender.x, defender.y)) return false;
  return true;
}

export function attackableEnemies(battle, unit) {
  return livingUnits(battle, unit.side === 'player' ? 'enemy' : 'player')
    .filter((foe) => canAttackFrom(battle, unit, unit.x, unit.y, foe));
}

// The full honest preview the panel shows before a player commits:
// base damage, oath bonus, cover and high-ground hit modifiers,
// whether it kills, and the counterattack it invites.
export function previewAttack(battle, attacker, defender, boons) {
  const oath = isOathBound(battle, attacker);
  const oathBonus = oath ? 2 + (attacker.side === 'player' && boons.gilded ? 1 : 0) : 0;
  const guarded = isOathBound(battle, defender);
  let dmg = attacker.dmg + oathBonus - (guarded ? 2 : 0);
  dmg = Math.max(1, dmg);

  const cover = terrainAt(battle, defender.x, defender.y).cover;
  const high = terrainAt(battle, attacker.x, attacker.y).high && attacker.range[1] > 1;
  let hit = 90 - cover + (high ? 10 : 0);
  if (attacker.side === 'player' && boons.keen) hit += 10;
  hit = Math.max(35, Math.min(100, hit));

  const lines = [];
  lines.push(attacker.dmg + ' base damage');
  if (oathBonus > 0) lines.push('+' + oathBonus + ' oathline (shoulder to shoulder)');
  if (guarded) lines.push('-2 defender is oath-guarded');
  if (cover > 0) lines.push('-' + cover + '% hit: brush cover');
  if (high) lines.push('+10% hit: mesa top');
  if (attacker.side === 'player' && boons.keen) lines.push('+10% hit: Keen Eyes');

  const kills = dmg >= defender.hp + defender.shield;
  let counter = null;
  if (!kills && manhattan(attacker, defender) === 1 && defender.range[0] === 1) {
    counter = Math.max(1, Math.floor(defender.dmg / 2));
  }
  return { dmg, hit, lines, kills, counter, oath, guarded };
}

// One damage path for weapons, abilities and status ticks.
// Shield absorbs first; returns what actually landed.
export function applyDamage(battle, unit, amount) {
  let left = amount;
  const absorbed = Math.min(unit.shield, left);
  unit.shield -= absorbed;
  left -= absorbed;
  unit.hp -= left;
  unit.flash = 1;
  if (unit.hp <= 0) {
    unit.hp = 0;
    unit.alive = false;
  }
  return { absorbed, hpLost: left, died: !unit.alive };
}

// Tiles an ability may be aimed at, by ability kind. Targeting
// rules live here so the overlay, the AI and the resolver agree.
export function abilityAimTiles(battle, unit) {
  const tiles = [];
  const push = (x, y) => { if (inBounds(x, y)) tiles.push({ x, y }); };
  switch (unit.ability) {
    case 'shieldwall':
    case 'warcry':
      push(unit.x, unit.y);
      break;
    case 'pierce':
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        push(unit.x + dx, unit.y + dy);
      }
      break;
    case 'volley':
      for (let y = 0; y < BOARD_H; y++) {
        for (let x = 0; x < BOARD_W; x++) {
          const d = Math.abs(x - unit.x) + Math.abs(y - unit.y);
          if (d >= 2 && d <= 4 && hasLineOfSight(battle, unit.x, unit.y, x, y)) push(x, y);
        }
      }
      break;
    case 'mend':
      for (const ally of livingUnits(battle, unit.side)) {
        if (manhattan(unit, ally) <= 3) push(ally.x, ally.y);
      }
      break;
    case 'hex':
      for (const foe of livingUnits(battle, unit.side === 'player' ? 'enemy' : 'player')) {
        const d = manhattan(unit, foe);
        if (d >= 1 && d <= 3 && hasLineOfSight(battle, unit.x, unit.y, foe.x, foe.y)) {
          push(foe.x, foe.y);
        }
      }
      break;
    default:
      break;
  }
  return tiles;
}

// The footprint an aimed ability will strike, for the overlay.
export function abilityFootprint(battle, unit, aimX, aimY) {
  const tiles = [];
  const push = (x, y) => { if (inBounds(x, y)) tiles.push({ x, y }); };
  if (unit.ability === 'volley') {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) push(aimX + dx, aimY + dy);
    }
  } else if (unit.ability === 'pierce') {
    const dx = Math.sign(aimX - unit.x);
    const dy = Math.sign(aimY - unit.y);
    for (let step = 1; step <= 3; step++) push(unit.x + dx * step, unit.y + dy * step);
  } else {
    push(aimX, aimY);
  }
  return tiles;
}

// Enemy threat: every tile a raider could strike next activation,
// used by the Threat overlay so positioning reads honestly.
export function threatTiles(battle) {
  const threatened = new Set();
  for (const foe of livingUnits(battle, 'enemy')) {
    const reach = reachableTiles(battle, foe);
    const [min, max] = foe.range;
    for (const node of reach.values()) {
      for (let y = 0; y < BOARD_H; y++) {
        for (let x = 0; x < BOARD_W; x++) {
          const d = Math.abs(x - node.x) + Math.abs(y - node.y);
          if (d >= min && d <= max) threatened.add(key(x, y));
        }
      }
    }
  }
  return threatened;
}
