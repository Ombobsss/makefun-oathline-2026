// Raider AI for Oathline: each enemy activation scores every tile
// it can reach against every knight it could strike from there,
// valuing expected damage, kills, cover, high ground and its own
// oath-pack, and fearing the knights' answering threat. When no
// strike is reachable it advances toward the nearest knight and
// prefers brush, mesa tops and standing beside a packmate.

import {
  reachableTiles, canAttackFrom, previewAttack, terrainAt,
  livingUnits, manhattan, key,
} from './rules.js';

function tileValue(battle, unit, x, y) {
  let value = 0;
  const terrain = terrainAt(battle, x, y);
  if (terrain.cover > 0) value += 2.2; // brush hides the raider
  if (terrain.high && unit.range[1] > 1) value += 2.0;
  // Pack bonus: ending beside a fellow raider swears the oath.
  const packmates = battle.units.filter((u) =>
    u.alive && u.id !== unit.id && u.side === 'enemy'
    && Math.abs(u.x - x) + Math.abs(u.y - y) === 1);
  if (packmates.length > 0) value += 2.6;
  return value;
}

function dangerAt(battle, x, y) {
  // Knights who could reach and hit this tile next activation.
  let danger = 0;
  for (const knight of livingUnits(battle, 'player')) {
    const reach = knight.move + knight.range[1];
    if (Math.abs(knight.x - x) + Math.abs(knight.y - y) <= reach) {
      danger += knight.dmg * 0.32;
    }
  }
  return danger;
}

// Returns {moveTo, action} where action is one of:
// {type:'attack', targetId} {type:'ability', aimX, aimY, targetId?}
// {type:'wait'}. main.js animates and resolves it.
export function planEnemyActivation(battle, unit, boons) {
  const knights = livingUnits(battle, 'player');
  const reach = reachableTiles(battle, unit);
  let best = null;

  const consider = (score, plan) => {
    if (!best || score > best.score) best = { score, plan };
  };

  for (const node of reach.values()) {
    const ghost = { ...unit, x: node.x, y: node.y };
    const ground = tileValue(battle, unit, node.x, node.y)
      - dangerAt(battle, node.x, node.y) * (unit.hp <= unit.maxHp * 0.35 ? 0.9 : 0.45);

    for (const knight of knights) {
      if (!canAttackFrom(battle, unit, node.x, node.y, knight)) continue;
      // Preview from the ghost position so cover and oath read true.
      const saved = { x: unit.x, y: unit.y };
      unit.x = node.x; unit.y = node.y;
      const preview = previewAttack(battle, unit, knight, boons);
      unit.x = saved.x; unit.y = saved.y;
      let score = ground + preview.dmg * (preview.hit / 100) * 1.6;
      if (preview.kills) score += 14;
      if (knight.cls === 'mender') score += 2.5; // raiders hunt the healer
      if (preview.counter) score -= preview.counter * 0.5;
      consider(score, {
        moveTo: { x: node.x, y: node.y, path: node.path },
        action: { type: 'attack', targetId: knight.id },
      });
      void ghost;
    }

    // Ability plays the AI understands: hex, volley, warcry.
    if (unit.cd <= 0) {
      if (unit.ability === 'hex') {
        for (const knight of knights) {
          const d = Math.abs(node.x - knight.x) + Math.abs(node.y - knight.y);
          if (d >= 1 && d <= 3 && !knight.poison) {
            consider(ground + 7.5, {
              moveTo: { x: node.x, y: node.y, path: node.path },
              action: { type: 'ability', aimX: knight.x, aimY: knight.y, targetId: knight.id },
            });
          }
        }
      }
      if (unit.ability === 'volley') {
        for (const knight of knights) {
          const d = Math.abs(node.x - knight.x) + Math.abs(node.y - knight.y);
          if (d < 2 || d > 4) continue;
          const caught = knights.filter((k) =>
            Math.abs(k.x - knight.x) <= 1 && Math.abs(k.y - knight.y) <= 1).length;
          if (caught >= 2) {
            consider(ground + caught * 4.6, {
              moveTo: { x: node.x, y: node.y, path: node.path },
              action: { type: 'ability', aimX: knight.x, aimY: knight.y },
            });
          }
        }
      }
      if (unit.ability === 'warcry' && battle.round >= 2) {
        const near = livingUnits(battle, 'enemy')
          .filter((u) => u.id !== unit.id && manhattan(u, { x: node.x, y: node.y }) <= 2).length;
        if (near >= 2) {
          consider(ground + near * 3.4, {
            moveTo: { x: node.x, y: node.y, path: node.path },
            action: { type: 'ability', aimX: node.x, aimY: node.y },
          });
        }
      }
    }
  }

  if (best && best.score > 1.2) return best.plan;

  // No worthwhile strike: advance on the nearest knight, keeping
  // to cover and packmates where the ground allows.
  let advance = null;
  for (const node of reach.values()) {
    const nearest = Math.min(...knights.map((k) =>
      Math.abs(k.x - node.x) + Math.abs(k.y - node.y)));
    const score = -nearest * 2 + tileValue(battle, unit, node.x, node.y)
      - dangerAt(battle, node.x, node.y) * 0.3;
    if (!advance || score > advance.score) {
      advance = { score, node };
    }
  }
  const node = advance ? advance.node : reach.get(key(unit.x, unit.y));
  return {
    moveTo: { x: node.x, y: node.y, path: node.path },
    action: { type: 'wait' },
  };
}
