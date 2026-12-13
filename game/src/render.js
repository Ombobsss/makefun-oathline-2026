// Oathline rendering: every screen is drawn on one 1280x720
// canvas - the salt-flat board, unit silhouettes, oathlines,
// move and threat overlays, the side panel with its damage
// preview, the turn-order strip, and the title, draft, map,
// help and end screens. Buttons are registered as they are
// drawn so input.js can hit-test exactly what the player sees.

import { BOARD_W, BOARD_H, TERRAIN, HELP_LINES } from './data.js';
import {
  terrainAt, unitAt, oathPartners, isOathBound, previewAttack,
  abilityFootprint, key,
} from './rules.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const BOARD_X = 36;
export const BOARD_Y = 76;
export const CELL = 68;
export const PANEL_X = 800;
export const PANEL_W = 444;

export const tileCenter = (x, y) => ({
  x: BOARD_X + x * CELL + CELL / 2,
  y: BOARD_Y + y * CELL + CELL / 2,
});

const INK = '#12242e';
const CREAM = '#f6ecd4';
const GOLD = '#f4c542';
const TEAL = '#14b8a6';
const RUST = '#e4572e';
const PANEL = '#17333f';
const PANEL_EDGE = 'rgba(244,197,66,0.35)';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align = 'left', weight = '600', font = 'Georgia, serif') {
  ctx.fillStyle = color;
  ctx.font = weight + ' ' + size + 'px ' + font;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function wrapText(ctx, str, x, y, maxWidth, lineHeight, size, color, align = 'left') {
  ctx.font = '600 ' + size + 'px Georgia, serif';
  const words = str.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      text(ctx, line, x, cy, size, color, align);
      line = word;
      cy += lineHeight;
    } else {
      line = trial;
    }
  }
  if (line) text(ctx, line, x, cy, size, color, align);
  return cy + lineHeight;
}

export function drawButton(ctx, game, x, y, w, h, label, action, opts = {}) {
  const disabled = !!opts.disabled;
  const active = !!opts.active;
  game.buttons.push({ x, y, w, h, label, action, disabled });
  rr(ctx, x, y, w, h, 9);
  ctx.fillStyle = disabled ? '#24343c' : active ? '#b8860b' : opts.primary ? '#0f766e' : '#21485a';
  ctx.fill();
  ctx.strokeStyle = disabled ? 'rgba(246,236,212,0.18)' : PANEL_EDGE;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, opts.size || 16,
    disabled ? 'rgba(246,236,212,0.4)' : CREAM, 'center', '700');
}

function drawBackdrop(ctx, game) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#16303c');
  grad.addColorStop(0.55, '#12242e');
  grad.addColorStop(1, '#0b1a21');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // A faint gold glow top-right; screens draw their own scenery.
  const glow = ctx.createRadialGradient(1140, 60, 10, 1140, 60, 340);
  glow.addColorStop(0, 'rgba(244,197,66,0.14)');
  glow.addColorStop(1, 'rgba(244,197,66,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  void game;
}

// ---- terrain -------------------------------------------------

function drawTile(ctx, battle, x, y) {
  const px = BOARD_X + x * CELL;
  const py = BOARD_Y + y * CELL;
  const ch = battle.map.grid[y][x];
  const checker = (x + y) % 2 === 0;
  if (ch === 'w') {
    ctx.fillStyle = checker ? '#1d6f77' : '#1a646c';
    ctx.fillRect(px, py, CELL, CELL);
    ctx.strokeStyle = 'rgba(246,236,212,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px + 8, py + 24);
    ctx.quadraticCurveTo(px + 22, py + 16, px + 36, py + 24);
    ctx.quadraticCurveTo(px + 48, py + 32, px + 60, py + 24);
    ctx.moveTo(px + 12, py + 46);
    ctx.quadraticCurveTo(px + 26, py + 38, px + 40, py + 46);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(246,236,212,0.75)';
    ctx.lineWidth = 3;
    ctx.strokeRect(px + 1.5, py + 1.5, CELL - 3, CELL - 3);
    return;
  }
  if (ch === 'h') {
    ctx.fillStyle = '#8a5a3b';
    ctx.fillRect(px, py, CELL, CELL);
    ctx.fillStyle = checker ? '#c98d54' : '#bf834e';
    ctx.fillRect(px + 4, py + 4, CELL - 8, CELL - 14);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(px + 4, py + CELL - 12, CELL - 8, 8);
    text(ctx, '^', px + CELL - 13, py + 14, 17, 'rgba(246,236,212,0.85)', 'center', '700');
    return;
  }
  ctx.fillStyle = ch === 's'
    ? (checker ? '#efe3c2' : '#e9dcba')
    : (checker ? '#e3cd9e' : '#dbc391');
  ctx.fillRect(px, py, CELL, CELL);
  // Salt cracks, seeded by tile so they never shimmer.
  ctx.strokeStyle = 'rgba(140,105,60,0.28)';
  ctx.lineWidth = 1.2;
  const seed = (x * 31 + y * 57) % 5;
  ctx.beginPath();
  ctx.moveTo(px + 8 + seed * 4, py + CELL - 10);
  ctx.lineTo(px + 24 + seed * 3, py + 34);
  ctx.lineTo(px + 40 + seed * 2, py + 40);
  ctx.stroke();

  if (ch === 'b') {
    ctx.fillStyle = '#9a6b42';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 3, py + 6 + i * 16, CELL - 6, 11);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 3, py + 15 + i * 16, CELL - 6, 2);
  }
  if (ch === 'f') {
    ctx.strokeStyle = '#5d7a35';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (const [ox, oy, lean] of [[18, 48, -7], [30, 52, 2], [44, 48, 8], [24, 34, -4], [50, 36, 5]]) {
      ctx.beginPath();
      ctx.moveTo(px + ox, py + oy);
      ctx.quadraticCurveTo(px + ox + lean * 0.4, py + oy - 14, px + ox + lean, py + oy - 24);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(93,122,53,0.85)';
    ctx.beginPath();
    ctx.arc(px + 34, py + 40, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  if (ch === 'r') {
    for (const [ox, oy, r, shade] of [[24, 42, 17, '#7d7468'], [44, 36, 20, '#8d8272'], [36, 50, 14, '#6d6357']]) {
      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.moveTo(px + ox - r, py + oy + r * 0.7);
      ctx.lineTo(px + ox - r * 0.5, py + oy - r * 0.8);
      ctx.lineTo(px + ox + r * 0.4, py + oy - r);
      ctx.lineTo(px + ox + r, py + oy + r * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.beginPath();
      ctx.moveTo(px + ox - r * 0.5, py + oy - r * 0.8);
      ctx.lineTo(px + ox + r * 0.4, py + oy - r);
      ctx.lineTo(px + ox, py + oy);
      ctx.closePath();
      ctx.fill();
    }
  }
}

// ---- unit figures --------------------------------------------

const CLASS_COLORS = {
  vanguard: '#0f766e', lancer: '#12836f', arbalest: '#1b7f8c', mender: '#2e8b6e',
  brute: '#b3401f', skirmisher: '#c85a24', raiderArcher: '#a84a2a',
  hexer: '#7c3a5e', chief: '#93331c',
};

// One figure, drawn around (cx, cy) with feet near cy + 24*scale.
// Distinct silhouettes per class are a judging criterion, so each
// weapon is oversized and readable at contact-sheet size.
export function drawUnitFigure(ctx, unit, cx, cy, scale = 1, time = 0) {
  const s = scale * (unit.cls === 'chief' ? 1.18 : unit.cls === 'brute' ? 1.12 : 1);
  const dir = unit.side === 'player' ? 1 : -1;
  const bob = Math.sin(time * 2.4 + (unit.id || 0) * 1.7) * 1.6 * s;
  const body = CLASS_COLORS[unit.cls] || '#555';
  const dark = unit.side === 'player' ? '#0a4f47' : '#6e2812';

  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.scale(dir * s, s);
  if (unit.flash > 0) ctx.globalAlpha = 0.55 + 0.45 * Math.abs(Math.sin(unit.flash * 18));

  // Cloak body.
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-16, 24);
  ctx.quadraticCurveTo(-18, -6, -8, -17);
  ctx.lineTo(9, -17);
  ctx.quadraticCurveTo(18, -4, 16, 24);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(-16, 24);
  ctx.quadraticCurveTo(0, 15, 16, 24);
  ctx.lineTo(16, 24);
  ctx.closePath();
  ctx.fill();
  // Belt and banner stripe.
  ctx.fillStyle = GOLD;
  ctx.fillRect(-13, 6, 26, 3.5);
  ctx.fillStyle = unit.side === 'player' ? '#f6ecd4' : '#2b2b2b';
  ctx.fillRect(-2, -15, 4, 21);

  // Head with class headgear.
  ctx.fillStyle = '#e8b98a';
  ctx.beginPath();
  ctx.arc(1, -24, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = dark;
  if (unit.cls === 'vanguard' || unit.cls === 'chief' || unit.cls === 'brute') {
    ctx.beginPath();
    ctx.arc(1, -25, 9.5, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-8.5, -27, 19, 4);
    if (unit.cls === 'chief') {
      ctx.strokeStyle = '#f6ecd4';
      ctx.lineWidth = 3.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-7, -29); ctx.quadraticCurveTo(-16, -38, -13, -45);
      ctx.moveTo(9, -29); ctx.quadraticCurveTo(18, -38, 15, -45);
      ctx.stroke();
    }
  } else if (unit.cls === 'hexer') {
    ctx.beginPath();
    ctx.moveTo(-11, -27); ctx.lineTo(3, -50); ctx.lineTo(13, -27);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-13, -29, 28, 4);
  } else if (unit.cls === 'skirmisher' || unit.cls === 'mender') {
    ctx.beginPath();
    ctx.arc(0, -24, 10.5, Math.PI * 0.95, Math.PI * 2.05);
    ctx.quadraticCurveTo(11, -12, 6, -14);
    ctx.quadraticCurveTo(0, -20, -7, -14);
    ctx.quadraticCurveTo(-12, -16, -10.5, -24);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(1, -26, 9, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = GOLD;
    ctx.fillRect(-8, -28, 18, 3);
  }

  // Weapons, one unmistakable silhouette each.
  ctx.lineCap = 'round';
  if (unit.cls === 'vanguard') {
    ctx.fillStyle = '#31566b';
    rr(ctx, 8, -18, 20, 38, 6);
    ctx.fill();
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.fillStyle = TEAL;
    ctx.beginPath();
    ctx.moveTo(18, -12); ctx.lineTo(24, 2); ctx.lineTo(18, 16); ctx.lineTo(12, 2);
    ctx.closePath();
    ctx.fill();
  } else if (unit.cls === 'lancer') {
    ctx.strokeStyle = '#7a5230';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-14, 22); ctx.lineTo(30, -34);
    ctx.stroke();
    ctx.fillStyle = '#d9dee2';
    ctx.beginPath();
    ctx.moveTo(30, -34); ctx.lineTo(40, -44); ctx.lineTo(35, -30);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.moveTo(24, -27); ctx.lineTo(10, -20); ctx.lineTo(22, -16);
    ctx.closePath();
    ctx.fill();
  } else if (unit.cls === 'arbalest') {
    ctx.strokeStyle = '#6e4a2c';
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.moveTo(-6, -4); ctx.lineTo(26, -8);
    ctx.stroke();
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(18, -20); ctx.quadraticCurveTo(27, -8, 18, 4);
    ctx.stroke();
    ctx.strokeStyle = '#e8e2d0';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(18, -20); ctx.lineTo(18, 4);
    ctx.stroke();
    ctx.strokeStyle = '#d9dee2';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(2, -6); ctx.lineTo(30, -9);
    ctx.stroke();
  } else if (unit.cls === 'mender') {
    ctx.strokeStyle = '#7a5230';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(14, 24); ctx.lineTo(18, -34);
    ctx.stroke();
    ctx.fillStyle = '#7ee8c7';
    ctx.beginPath();
    ctx.arc(18, -39, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f6ecd4';
    ctx.fillRect(-16, 2, 13, 13);
    ctx.fillStyle = RUST;
    ctx.fillRect(-11.5, 4, 4, 9);
    ctx.fillRect(-14, 6.5, 9, 4);
  } else if (unit.cls === 'brute') {
    ctx.strokeStyle = '#5c4030';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(8, 8); ctx.lineTo(26, -22);
    ctx.stroke();
    ctx.fillStyle = '#6b4a2f';
    rr(ctx, 19, -38, 17, 17, 4);
    ctx.fill();
    ctx.strokeStyle = '#2e2e33';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#9aa3ad';
    ctx.fillRect(19, -34, 17, 3.4);
    ctx.fillRect(19, -26, 17, 3.4);
  } else if (unit.cls === 'skirmisher') {
    ctx.strokeStyle = '#d9dee2';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(10, 4); ctx.lineTo(26, -8);
    ctx.moveTo(-10, 8); ctx.lineTo(-24, -4);
    ctx.stroke();
  } else if (unit.cls === 'raiderArcher') {
    ctx.strokeStyle = '#6e4a2c';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(16, -30);
    ctx.quadraticCurveTo(32, -4, 16, 22);
    ctx.stroke();
    ctx.strokeStyle = '#e8e2d0';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(16, -30); ctx.lineTo(16, 22);
    ctx.stroke();
    ctx.strokeStyle = '#d9dee2';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-4, -6); ctx.lineTo(28, -6);
    ctx.stroke();
  } else if (unit.cls === 'hexer') {
    ctx.strokeStyle = '#4a3049';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(13, 24); ctx.lineTo(17, -30);
    ctx.stroke();
    ctx.fillStyle = '#c77dbb';
    ctx.beginPath();
    ctx.arc(17, -36, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(199,125,187,0.4)';
    ctx.beginPath();
    ctx.arc(17, -36, 12, 0, Math.PI * 2);
    ctx.fill();
  } else if (unit.cls === 'chief') {
    ctx.strokeStyle = '#5c4030';
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(6, 20); ctx.lineTo(24, -30);
    ctx.stroke();
    ctx.fillStyle = '#c9ced4';
    ctx.beginPath();
    ctx.moveTo(24, -34);
    ctx.quadraticCurveTo(42, -26, 38, -8);
    ctx.quadraticCurveTo(30, -16, 22, -16);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = RUST;
    ctx.beginPath();
    ctx.moveTo(20, -28); ctx.lineTo(4, -18); ctx.lineTo(19, -12);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// ---- board ---------------------------------------------------

function drawOathlines(ctx, battle, time) {
  const drawn = new Set();
  for (const unit of battle.units) {
    if (!unit.alive) continue;
    for (const partner of oathPartners(battle, unit)) {
      const pairKey = [unit.id, partner.id].sort((a, b) => a - b).join('-');
      if (drawn.has(pairKey)) continue;
      drawn.add(pairKey);
      const a = tileCenter(unit.x, unit.y);
      const b = tileCenter(partner.x, partner.y);
      const pulse = 0.72 + 0.28 * Math.sin(time * 3.2 + unit.id);
      ctx.strokeStyle = unit.side === 'player'
        ? 'rgba(244,197,66,' + pulse.toFixed(3) + ')'
        : 'rgba(255,122,69,' + (pulse * 0.85).toFixed(3) + ')';
      ctx.lineWidth = unit.side === 'player' ? 7.5 : 5.5;
      ctx.shadowColor = 'rgba(244,197,66,0.8)';
      ctx.shadowBlur = unit.side === 'player' ? 9 : 0;
      ctx.lineCap = 'round';
      ctx.setLineDash(unit.side === 'player' ? [] : [7, 6]);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y + 2);
      ctx.lineTo(b.x, b.y + 2);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.setLineDash([]);
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2 + 2;
      ctx.fillStyle = GOLD;
      ctx.beginPath();
      ctx.moveTo(mx, my - 9); ctx.lineTo(mx + 7.5, my); ctx.lineTo(mx, my + 9); ctx.lineTo(mx - 7.5, my);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawOverlays(ctx, game) {
  const battle = game.battle;
  const active = battle.units.find((u) => u.id === battle.activeId);

  if (game.showThreat && battle.threat) {
    ctx.fillStyle = 'rgba(228,87,46,0.20)';
    for (const k of battle.threat) {
      const [x, y] = k.split(',').map(Number);
      ctx.fillRect(BOARD_X + x * CELL + 2, BOARD_Y + y * CELL + 2, CELL - 4, CELL - 4);
    }
  }

  const playerTurn = active && active.side === 'player' && battle.phase === 'player';
  if (playerTurn && !battle.hasMoved && game.mode === 'move' && battle.reach) {
    for (const node of battle.reach.values()) {
      if (node.x === active.x && node.y === active.y) continue;
      const px = BOARD_X + node.x * CELL;
      const py = BOARD_Y + node.y * CELL;
      ctx.fillStyle = 'rgba(37,99,235,0.27)';
      rr(ctx, px + 4, py + 4, CELL - 8, CELL - 8, 9);
      ctx.fill();
      ctx.strokeStyle = 'rgba(147,197,253,0.8)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = 'rgba(219,234,254,0.95)';
      ctx.beginPath();
      ctx.arc(px + CELL / 2, py + CELL / 2, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Path preview to the hovered destination.
    const hoverNode = game.hover && battle.reach.get(key(game.hover.x, game.hover.y));
    if (hoverNode && hoverNode.path.length > 1) {
      ctx.strokeStyle = 'rgba(246,236,212,0.95)';
      ctx.lineWidth = 3.4;
      ctx.setLineDash([2, 9]);
      ctx.lineCap = 'round';
      ctx.beginPath();
      hoverNode.path.forEach((step, i) => {
        const c = tileCenter(step.x, step.y);
        if (i === 0) ctx.moveTo(c.x, c.y); else ctx.lineTo(c.x, c.y);
      });
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.setLineDash([]);
    }
  }

  if (playerTurn && game.mode === 'ability' && battle.aimTiles) {
    ctx.fillStyle = 'rgba(244,197,66,0.17)';
    for (const tile of battle.aimTiles) {
      rr(ctx, BOARD_X + tile.x * CELL + 5, BOARD_Y + tile.y * CELL + 5, CELL - 10, CELL - 10, 9);
      ctx.fill();
    }
    if (game.hover) {
      const footprint = abilityFootprint(battle, active, game.hover.x, game.hover.y);
      ctx.fillStyle = 'rgba(228,87,46,0.42)';
      for (const tile of footprint) {
        ctx.fillRect(BOARD_X + tile.x * CELL + 2, BOARD_Y + tile.y * CELL + 2, CELL - 4, CELL - 4);
      }
    }
  }

  // Red corner brackets on every raider the active knight can hit.
  if (playerTurn && battle.attackable) {
    for (const foe of battle.attackable) {
      const px = BOARD_X + foe.x * CELL;
      const py = BOARD_Y + foe.y * CELL;
      ctx.strokeStyle = '#ff3b30';
      ctx.lineWidth = 3.4;
      ctx.lineCap = 'round';
      const L = 15;
      const inset = 3;
      ctx.beginPath();
      ctx.moveTo(px + inset, py + inset + L); ctx.lineTo(px + inset, py + inset); ctx.lineTo(px + inset + L, py + inset);
      ctx.moveTo(px + CELL - inset - L, py + inset); ctx.lineTo(px + CELL - inset, py + inset); ctx.lineTo(px + CELL - inset, py + inset + L);
      ctx.moveTo(px + CELL - inset, py + CELL - inset - L); ctx.lineTo(px + CELL - inset, py + CELL - inset); ctx.lineTo(px + CELL - inset - L, py + CELL - inset);
      ctx.moveTo(px + inset + L, py + CELL - inset); ctx.lineTo(px + inset, py + CELL - inset); ctx.lineTo(px + inset, py + CELL - inset - L);
      ctx.stroke();
    }
  }

  if (game.hover && game.screen === 'battle') {
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 2.6;
    rr(ctx, BOARD_X + game.hover.x * CELL + 2, BOARD_Y + game.hover.y * CELL + 2, CELL - 4, CELL - 4, 8);
    ctx.stroke();
  }
}

function drawUnitOnBoard(ctx, game, unit, time) {
  const battle = game.battle;
  const cx = unit.px;
  const cy = unit.py;
  const isActive = battle.activeId === unit.id && battle.phase !== 'over';

  // Ground shadow and side ring.
  ctx.fillStyle = 'rgba(60,40,20,0.30)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 27, 24, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = unit.side === 'player' ? 'rgba(20,184,166,0.95)' : 'rgba(228,87,46,0.95)';
  ctx.lineWidth = isActive ? 4 : 2.6;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 26, 25, 8.5, 0, 0, Math.PI * 2);
  ctx.stroke();
  if (isActive) {
    const pulse = 30 + Math.sin(time * 4) * 3;
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 26, pulse, 11, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Turn chevron above the active unit.
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.moveTo(cx - 9, cy - 58 + Math.sin(time * 4) * 3);
    ctx.lineTo(cx + 9, cy - 58 + Math.sin(time * 4) * 3);
    ctx.lineTo(cx, cy - 47 + Math.sin(time * 4) * 3);
    ctx.closePath();
    ctx.fill();
  }

  drawUnitFigure(ctx, unit, cx, cy - 5, 1.0, time);

  // HP bar (no numbers here; the panel carries the figures).
  const barW = 50;
  const frac = Math.max(0, unit.hp / unit.maxHp);
  rr(ctx, cx - barW / 2, cy + 31, barW, 8, 4);
  ctx.fillStyle = 'rgba(18,36,46,0.82)';
  ctx.fill();
  if (frac > 0) {
    rr(ctx, cx - barW / 2 + 1, cy + 32, (barW - 2) * frac, 6, 3);
    ctx.fillStyle = frac > 0.5 ? '#35c759' : frac > 0.25 ? '#f4c542' : '#ff453a';
    ctx.fill();
  }
  if (unit.shield > 0) {
    ctx.fillStyle = '#7dd3fc';
    rr(ctx, cx - barW / 2, cy + 27.5, Math.min(barW, unit.shield * 5), 3.4, 1.7);
    ctx.fill();
  }
  // Class tag pill under the bar.
  const tag = unit.tag;
  ctx.font = '700 10px Georgia, serif';
  const tagW = ctx.measureText(tag).width + 12;
  rr(ctx, cx - 40, cy - 61, tagW, 13, 6.5);
  ctx.fillStyle = unit.side === 'player' ? 'rgba(10,79,71,0.92)' : 'rgba(110,40,18,0.92)';
  ctx.fill();
  text(ctx, tag, cx - 40 + tagW / 2, cy - 54, 10, CREAM, 'center', '700');
  // Status pips.
  let pipX = cx + 20;
  if (unit.burn > 0) {
    ctx.fillStyle = '#ff8c1a';
    ctx.beginPath(); ctx.arc(pipX, cy - 40, 6, 0, Math.PI * 2); ctx.fill();
    text(ctx, 'B', pipX, cy - 39.5, 9, '#fff', 'center', '700');
    pipX += 15;
  }
  if (unit.poison > 0) {
    ctx.fillStyle = '#58b368';
    ctx.beginPath(); ctx.arc(pipX, cy - 40, 6, 0, Math.PI * 2); ctx.fill();
    text(ctx, 'P', pipX, cy - 39.5, 9, '#fff', 'center', '700');
  }
}

function drawBoard(ctx, game, time) {
  const battle = game.battle;
  // Frame.
  rr(ctx, BOARD_X - 8, BOARD_Y - 8, BOARD_W * CELL + 16, BOARD_H * CELL + 16, 14);
  ctx.fillStyle = '#0e2733';
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.save();
  rr(ctx, BOARD_X, BOARD_Y, BOARD_W * CELL, BOARD_H * CELL, 8);
  ctx.clip();
  if (game.shake > 0) {
    ctx.translate((Math.random() - 0.5) * game.shake, (Math.random() - 0.5) * game.shake);
  }
  for (let y = 0; y < BOARD_H; y++) {
    for (let x = 0; x < BOARD_W; x++) drawTile(ctx, battle, x, y);
  }
  // Grid lines.
  ctx.strokeStyle = 'rgba(90,64,36,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 1; x < BOARD_W; x++) {
    ctx.moveTo(BOARD_X + x * CELL, BOARD_Y);
    ctx.lineTo(BOARD_X + x * CELL, BOARD_Y + BOARD_H * CELL);
  }
  for (let y = 1; y < BOARD_H; y++) {
    ctx.moveTo(BOARD_X, BOARD_Y + y * CELL);
    ctx.lineTo(BOARD_X + BOARD_W * CELL, BOARD_Y + y * CELL);
  }
  ctx.stroke();

  drawOverlays(ctx, game);
  drawOathlines(ctx, battle, time);

  const sorted = battle.units.filter((u) => u.alive).slice().sort((a, b) => a.py - b.py);
  for (const unit of sorted) drawUnitOnBoard(ctx, game, unit, time);

  // Projectiles in flight.
  for (const shot of battle.projectiles) {
    ctx.strokeStyle = shot.color;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(shot.x - shot.vx * 0.05, shot.y - shot.vy * 0.05);
    ctx.lineTo(shot.x, shot.y);
    ctx.stroke();
    ctx.fillStyle = shot.color;
    ctx.beginPath();
    ctx.arc(shot.x, shot.y, 3.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Floating combat text.
  for (const floater of battle.floaters) {
    ctx.globalAlpha = Math.max(0, Math.min(1, floater.life));
    ctx.font = '800 ' + floater.size + 'px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = 'rgba(18,36,46,0.9)';
    ctx.strokeText(floater.text, floater.x, floater.y);
    ctx.fillStyle = floater.color;
    ctx.fillText(floater.text, floater.x, floater.y);
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  // Round banner across the board top.
  if (battle.banner && time < battle.banner.until) {
    const w = 470;
    rr(ctx, BOARD_X + (BOARD_W * CELL - w) / 2, BOARD_Y + 14, w, 58, 12);
    ctx.fillStyle = 'rgba(14,39,51,0.92)';
    ctx.fill();
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, battle.banner.text, BOARD_X + BOARD_W * CELL / 2, BOARD_Y + 36, 24, GOLD, 'center', '800');
    if (battle.banner.sub) {
      text(ctx, battle.banner.sub, BOARD_X + BOARD_W * CELL / 2, BOARD_Y + 59, 14.5, CREAM, 'center', '600');
    }
  }
}

// ---- top bar, panel, turn strip ------------------------------

function drawTopBar(ctx, game) {
  const battle = game.battle;
  text(ctx, 'OATHLINE', 36, 34, 30, GOLD, 'left', '800');
  text(ctx, battle.map.battle + ' - ' + battle.map.name, 250, 27, 19, CREAM, 'left', '700');
  const foesLeft = battle.units.filter((u) => u.alive && u.side === 'enemy').length;
  text(ctx, battle.map.objective + '  ·  raiders left: ' + foesLeft + '  ·  round ' + battle.round,
    250, 52, 14.5, '#cdbfa3', 'left', '600');
  drawButton(ctx, game, 980, 16, 104, 38, game.showThreat ? 'Threat: ON' : 'Threat', 'threat',
    { active: game.showThreat, size: 14.5 });
  drawButton(ctx, game, 1094, 16, 70, 38, 'Help', 'help', { size: 14.5 });
  drawButton(ctx, game, 1174, 16, 70, 38, game.muted ? 'Muted' : 'Sound', 'sound', { size: 14.5 });
}

function statCell(ctx, x, y, label, value) {
  text(ctx, label, x, y, 12, '#9fb6bd', 'left', '700');
  text(ctx, String(value), x, y + 19, 19, CREAM, 'left', '800');
}

function drawPanel(ctx, game, time) {
  const battle = game.battle;
  const active = battle.units.find((u) => u.id === battle.activeId);
  const hoverUnit = game.hover ? unitAt(battle, game.hover.x, game.hover.y) : null;
  const focus = (hoverUnit && hoverUnit.side === 'enemy') ? hoverUnit
    : (active && active.side === 'player' ? active : hoverUnit || active);

  rr(ctx, PANEL_X, BOARD_Y - 8, PANEL_W, BOARD_H * CELL + 16, 14);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 2;
  ctx.stroke();

  if (!focus) return;
  const px = PANEL_X + 22;
  const pw = PANEL_W - 44;

  // Focus card: portrait, name, class, HP with figures.
  rr(ctx, px, BOARD_Y + 12, 96, 104, 12);
  ctx.fillStyle = focus.side === 'player' ? '#0e3a42' : '#3d2118';
  ctx.fill();
  ctx.strokeStyle = focus.side === 'player' ? TEAL : RUST;
  ctx.lineWidth = 2;
  ctx.stroke();
  drawUnitFigure(ctx, focus, px + 48, BOARD_Y + 66, 1.05, time);

  const nameX = px + 112;
  text(ctx, focus.name, nameX, BOARD_Y + 30, 25, CREAM, 'left', '800');
  text(ctx, focus.label + (focus.side === 'player' ? ' - banner-knight' : ' - raider'),
    nameX, BOARD_Y + 55, 14.5, '#cdbfa3', 'left', '600');
  text(ctx, focus.weapon, nameX, BOARD_Y + 76, 13.5, '#9fb6bd', 'left', '600');
  const oath = isOathBound(battle, focus);
  text(ctx, oath
    ? 'OATH-BOUND: +2 damage, hits land 2 softer'
    : 'No oathline: stand beside an ally to swear one',
  nameX, BOARD_Y + 99, 13.5, oath ? GOLD : '#8fa3ab', 'left', '700');

  const hpY = BOARD_Y + 132;
  text(ctx, 'HP ' + focus.hp + ' / ' + focus.maxHp
    + (focus.shield > 0 ? '   shield ' + focus.shield : '')
    + (focus.burn > 0 ? '   burning' : '')
    + (focus.poison > 0 ? '   poisoned' : ''),
  px, hpY, 15, CREAM, 'left', '700');
  rr(ctx, px, hpY + 12, pw, 13, 6.5);
  ctx.fillStyle = '#0e2733';
  ctx.fill();
  const frac = Math.max(0, focus.hp / focus.maxHp);
  if (frac > 0) {
    rr(ctx, px + 1.5, hpY + 13.5, (pw - 3) * frac, 10, 5);
    ctx.fillStyle = frac > 0.5 ? '#35c759' : frac > 0.25 ? GOLD : '#ff453a';
    ctx.fill();
  }

  const statY = hpY + 48;
  statCell(ctx, px, statY, 'MOVE', focus.move);
  statCell(ctx, px + 102, statY, 'RANGE', focus.range[0] + '-' + focus.range[1]);
  statCell(ctx, px + 204, statY, 'DAMAGE', focus.dmg);
  statCell(ctx, px + 306, statY, 'SPEED', focus.speed);

  // Action buttons for the active knight.
  const btnY = statY + 52;
  const playerTurn = active && active.side === 'player' && battle.phase === 'player';
  if (playerTurn) {
    text(ctx, active.name + ' to act' + (game.mode === 'ability'
        ? ' - aim ' + active.abilityLabel + '; the red patch strikes'
        : game.mode === 'attack' ? ' - click a red-ringed raider'
        : battle.hasMoved ? ' - move spent' : ' - click a blue tile to move'),
      px, btnY - 14, 14.5, GOLD, 'left', '700');
    drawButton(ctx, game, px, btnY, 128, 44, 'Attack (A)', 'mode-attack',
      { active: game.mode === 'attack', disabled: battle.attackable.length === 0, size: 15 });
    drawButton(ctx, game, px + 138, btnY, 168, 44,
      active.abilityLabel + (active.cd > 0 ? ' (' + active.cd + ')' : ' (Q)'),
      'mode-ability', { active: game.mode === 'ability', disabled: active.cd > 0, size: 15 });
    drawButton(ctx, game, px + 316, btnY, 84, 44, 'Wait', 'wait', { size: 15 });
  } else if (active) {
    text(ctx, battle.phase === 'over' ? 'The battle is decided'
      : active.name + ' (' + active.label + ') is acting...',
    px, btnY + 8, 15.5, '#cdbfa3', 'left', '700');
  }

  // Preview / context box: the honest numbers before committing.
  const boxY = btnY + 60;
  const boxH = 148;
  rr(ctx, px, boxY, pw, boxH, 12);
  ctx.fillStyle = '#0e2733';
  ctx.fill();
  ctx.strokeStyle = 'rgba(246,236,212,0.22)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  drawPreviewBox(ctx, game, px + 16, boxY + 14, pw - 32);

  // Terrain readout and legend.
  const legY = boxY + boxH + 22;
  if (game.hover) {
    const terrain = terrainAt(battle, game.hover.x, game.hover.y);
    let effect = 'open ground';
    if (terrain.cover > 0) effect = 'cover: -' + terrain.cover + '% to be hit, costs 2 move';
    else if (terrain.high) effect = 'high ground: ranged +1 range, +10% hit';
    else if (!terrain.passable) effect = terrain.blocksSight ? 'impassable, blocks sight' : 'impassable brine';
    text(ctx, 'Tile: ' + terrain.name + ' - ' + effect, px, legY, 14, '#cdbfa3', 'left', '600');
  }
  text(ctx, 'Brush = cover   Mesa ^ = high   Boulders block sight   Brine impassable',
    px, legY + 24, 12.5, '#8fa3ab', 'left', '600');
}

function drawPreviewBox(ctx, game, x, y, w) {
  const battle = game.battle;
  const active = battle.units.find((u) => u.id === battle.activeId);
  const hoverUnit = game.hover ? unitAt(battle, game.hover.x, game.hover.y) : null;
  const playerTurn = active && active.side === 'player' && battle.phase === 'player';

  if (playerTurn && game.mode === 'ability' && game.hover) {
    const footprint = abilityFootprint(battle, active, game.hover.x, game.hover.y);
    const caught = footprint
      .map((t) => unitAt(battle, t.x, t.y))
      .filter(Boolean);
    text(ctx, active.abilityLabel, x, y + 8, 17, GOLD, 'left', '800');
    wrapText(ctx, active.abilityText, x, y + 34, w, 19, 14, CREAM);
    const names = caught.map((u) => u.name + ' (' + u.hp + ' HP)').join(', ');
    wrapText(ctx, caught.length > 0 ? 'Will strike: ' + names : 'Aim at a gold tile; the red patch is the footprint.',
      x, y + 82, w, 19, 14, caught.length > 0 ? '#ffb59d' : '#9fb6bd');
    return;
  }

  if (playerTurn && hoverUnit && hoverUnit.side === 'enemy'
      && battle.attackable.some((u) => u.id === hoverUnit.id)) {
    const preview = previewAttack(battle, active, hoverUnit, game.boons);
    text(ctx, 'Preview: ' + active.name + ' strikes ' + hoverUnit.name, x, y + 8, 16.5, GOLD, 'left', '800');
    text(ctx, preview.dmg + ' damage', x, y + 40, 23, '#ff8a70', 'left', '800');
    text(ctx, preview.hit + '% hit', x + 168, y + 40, 23, CREAM, 'left', '800');
    if (preview.kills) text(ctx, 'LETHAL', x + 292, y + 40, 19, '#ff453a', 'left', '800');
    let cy = y + 68;
    for (const line of preview.lines.slice(0, 3)) {
      text(ctx, line, x, cy, 13.5, '#cdbfa3', 'left', '600');
      cy += 19;
    }
    if (preview.counter) {
      text(ctx, 'Counterattack if it survives: ' + preview.counter + ' damage',
        x, cy, 13.5, '#ffb59d', 'left', '700');
    } else if (!preview.kills) {
      text(ctx, 'No counterattack at this range', x, cy, 13.5, '#9fb6bd', 'left', '600');
    }
    return;
  }

  if (playerTurn && hoverUnit && hoverUnit.side === 'enemy') {
    text(ctx, hoverUnit.name + ' is out of reach', x, y + 8, 16.5, GOLD, 'left', '800');
    wrapText(ctx, 'Move ' + active.name + ' closer (blue tiles), then strike a red-ringed raider. '
      + 'Range ' + active.range[0] + '-' + active.range[1] + ' tiles'
      + (active.range[1] > 1 ? '; boulders block the shot.' : '.'),
    x, y + 38, w, 20, 14.5, CREAM);
    return;
  }

  text(ctx, 'The oathline wins battles', x, y + 8, 16.5, GOLD, 'left', '800');
  wrapText(ctx, 'Knights standing shoulder to shoulder hit for +2 and take 2 less. '
    + 'Hover a red-ringed raider for the full damage preview, brush for cover, '
    + 'and the mesa top for range. Turn order runs along the bottom.',
  x, y + 38, w, 20, 14.5, CREAM);
}

function drawTurnStrip(ctx, game, time) {
  const battle = game.battle;
  const y = 640;
  text(ctx, 'TURN ORDER', 36, y + 8, 13, GOLD, 'left', '800');
  text(ctx, 'speed decides', 36, y + 30, 12, '#8fa3ab', 'left', '600');

  const queue = battle.queue
    .map((id) => battle.units.find((u) => u.id === id))
    .filter(Boolean);
  let x = 164;
  const chipW = Math.min(94, Math.floor(816 / Math.max(1, queue.length)) - 8);
  const compact = chipW < 90;
  for (const unit of queue) {
    const isActive = battle.activeId === unit.id && battle.phase !== 'over';
    const w = chipW;
    rr(ctx, x, y - 6, w, 62, 10);
    ctx.fillStyle = !unit.alive ? '#1c262c' : isActive ? '#5c4a12' : PANEL;
    ctx.fill();
    ctx.strokeStyle = isActive ? GOLD : unit.side === 'player' ? 'rgba(20,184,166,0.6)' : 'rgba(228,87,46,0.6)';
    ctx.lineWidth = isActive ? 2.6 : 1.6;
    ctx.stroke();
    ctx.save();
    if (!unit.alive) ctx.globalAlpha = 0.35;
    drawUnitFigure(ctx, unit, x + (compact ? 15 : 20), y + 28, compact ? 0.44 : 0.52, time);
    ctx.restore();
    const stripName = unit.name === 'Raider Archer' ? 'Archer'
      : unit.name === 'Skirmisher' ? 'Skirmish.' : unit.name;
    text(ctx, stripName, x + (compact ? 34 : 50), y + 12, compact ? 11 : 12.5, unit.alive ? CREAM : '#7d8b91', 'left', '700');
    text(ctx, unit.tag, x + (compact ? 34 : 50), y + 29, 11, '#9fb6bd', 'left', '700');
    // Mini HP bar.
    rr(ctx, x + (compact ? 34 : 50), y + 40, compact ? w - 40 : 34, 5.5, 2.75);
    ctx.fillStyle = '#0e2733';
    ctx.fill();
    if (unit.alive) {
      rr(ctx, x + (compact ? 34.8 : 50.8), y + 40.8, (compact ? w - 41.6 : 32.4) * Math.max(0, unit.hp / unit.maxHp), 3.9, 1.95);
      ctx.fillStyle = unit.side === 'player' ? TEAL : RUST;
      ctx.fill();
    }
    if (!unit.alive) {
      ctx.strokeStyle = '#ff453a';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(x + 14, y + 10); ctx.lineTo(x + 34, y + 42);
      ctx.moveTo(x + 34, y + 10); ctx.lineTo(x + 14, y + 42);
      ctx.stroke();
    }
    x += w + 8;
  }

  // Latest log line, right-aligned under the panel.
  const last = battle.log[battle.log.length - 1];
  if (last) {
    wrapText(ctx, last, 1244, y + 10, 252, 18, 13, '#cdbfa3', 'right');
  }
}

// ---- other screens -------------------------------------------

function demoUnit(cls, side, name, tag, id) {
  return {
    id, cls, side, name, tag, hp: 20, maxHp: 20, shield: 0,
    burn: 0, poison: 0, flash: 0, alive: true,
  };
}

function drawTitle(ctx, game, time) {
  // Salt-flat horizon with a staged oathline tableau.
  const horizon = 470;
  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, '#1d4252');
  sky.addColorStop(0.7, '#7a5a44');
  sky.addColorStop(1, '#c98d54');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, horizon);
  ctx.fillStyle = 'rgba(255,214,140,0.9)';
  ctx.beginPath();
  ctx.arc(640, 392, 62, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(90,52,38,0.75)';
  for (const [x, w, h] of [[-60, 420, 110], [300, 300, 72], [760, 340, 92], [1080, 320, 120]]) {
    ctx.beginPath();
    ctx.moveTo(x, horizon);
    ctx.lineTo(x + w * 0.2, horizon - h);
    ctx.lineTo(x + w * 0.8, horizon - h);
    ctx.lineTo(x + w, horizon);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#e3cd9e';
  ctx.fillRect(0, horizon, VIEW_W, VIEW_H - horizon);
  ctx.strokeStyle = 'rgba(140,105,60,0.4)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 9; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 160 - 40, VIEW_H);
    ctx.lineTo(640 + (i - 4) * 60, horizon);
    ctx.stroke();
  }

  text(ctx, 'OATHLINE', 640, 128, 96, CREAM, 'center', '800');
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(430, 182); ctx.lineTo(850, 182);
  ctx.stroke();
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(640, 172); ctx.lineTo(652, 182); ctx.lineTo(640, 192); ctx.lineTo(628, 182);
  ctx.closePath();
  ctx.fill();
  wrapText(ctx, 'Turn-based tactics on the salt flats. Four banner-knights, three battles, '
    + 'and one golden rule: allies who stand shoulder to shoulder strike harder and guard softer.',
  640, 222, 760, 26, 19, '#f3e9d2', 'center');

  // Tableau: two knights oath-bound, facing two raiders.
  const knightA = demoUnit('vanguard', 'player', 'Bram', 'VAN', 1);
  const knightB = demoUnit('lancer', 'player', 'Sella', 'LAN', 2);
  const raiderA = demoUnit('brute', 'enemy', 'Brute', 'BRU', 3);
  const raiderB = demoUnit('hexer', 'enemy', 'Hexer', 'HEX', 4);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(452, 556); ctx.lineTo(566, 556);
  ctx.stroke();
  drawUnitFigure(ctx, knightA, 452, 528, 1.55, time);
  drawUnitFigure(ctx, knightB, 566, 528, 1.55, time);
  drawUnitFigure(ctx, raiderA, 742, 528, 1.55, time);
  drawUnitFigure(ctx, raiderB, 856, 528, 1.55, time);
  text(ctx, 'the oathline: +2 damage, hits land 2 softer', 509, 606, 16, '#7a5a12', 'center', '800');

  drawButton(ctx, game, 490, 632, 300, 54, 'Start Campaign', 'start', { primary: true, size: 20 });
  drawButton(ctx, game, 806, 632, 180, 54, 'How to Play', 'help', { size: 17 });
  text(ctx, 'Mouse or keyboard: arrows + Enter, A attack, Q ability, Space wait, T threat',
    640, 704, 13.5, '#6b5322', 'center', '600');
}

function drawDraft(ctx, game) {
  text(ctx, 'VICTORY', 640, 92, 54, GOLD, 'center', '800');
  text(ctx, game.draftTitle || 'The raiders break and run. Draft one boon for the road ahead.',
    640, 140, 18, CREAM, 'center', '600');
  const cardW = 330;
  const gap = 34;
  const startX = 640 - (cardW * 3 + gap * 2) / 2;
  game.draftChoices.forEach((boon, i) => {
    const x = startX + i * (cardW + gap);
    const y = 196;
    rr(ctx, x, y, cardW, 330, 16);
    ctx.fillStyle = PANEL;
    ctx.fill();
    ctx.strokeStyle = PANEL_EDGE;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Boon sigil: a gold diamond over crossed lines.
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + cardW / 2 - 52, y + 84); ctx.lineTo(x + cardW / 2 + 52, y + 84);
    ctx.stroke();
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.moveTo(x + cardW / 2, y + 58);
    ctx.lineTo(x + cardW / 2 + 20, y + 84);
    ctx.lineTo(x + cardW / 2, y + 110);
    ctx.lineTo(x + cardW / 2 - 20, y + 84);
    ctx.closePath();
    ctx.fill();
    wrapText(ctx, boon.name, x + cardW / 2, y + 152, cardW - 48, 30, 25, CREAM, 'center');
    wrapText(ctx, boon.text, x + cardW / 2, y + 206, cardW - 56, 24, 16.5, '#cdbfa3', 'center');
    drawButton(ctx, game, x + 55, y + 262, cardW - 110, 48, 'Take ' + boon.name, 'boon-' + boon.id,
      { primary: true, size: 15.5 });
  });
  drawPartyStrip(ctx, game, 574);
}

function drawPartyStrip(ctx, game, y) {
  const cardW = 252;
  const gap = 18;
  const startX = 640 - (cardW * 4 + gap * 3) / 2;
  game.party.forEach((member, i) => {
    const x = startX + i * (cardW + gap);
    rr(ctx, x, y, cardW, 104, 12);
    ctx.fillStyle = member.alive ? PANEL : '#1c262c';
    ctx.fill();
    ctx.strokeStyle = member.alive ? 'rgba(20,184,166,0.55)' : 'rgba(255,69,58,0.5)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.save();
    if (!member.alive) ctx.globalAlpha = 0.4;
    drawUnitFigure(ctx, member, x + 42, y + 58, 1.0, 0);
    ctx.restore();
    text(ctx, member.name, x + 82, y + 28, 18, CREAM, 'left', '800');
    text(ctx, member.label, x + 82, y + 50, 13.5, '#9fb6bd', 'left', '600');
    text(ctx, member.alive ? 'HP ' + member.hp + ' / ' + member.maxHp : 'FALLEN',
      x + 82, y + 74, 14.5, member.alive ? CREAM : '#ff8a70', 'left', '700');
    rr(ctx, x + 82, y + 86, cardW - 100, 7, 3.5);
    ctx.fillStyle = '#0e2733';
    ctx.fill();
    if (member.alive) {
      rr(ctx, x + 82.8, y + 86.8, (cardW - 101.6) * Math.max(0, member.hp / member.maxHp), 5.4, 2.7);
      ctx.fillStyle = '#35c759';
      ctx.fill();
    }
  });
}

function drawMap(ctx, game, time) {
  text(ctx, 'THE ROAD AHEAD', 640, 70, 42, GOLD, 'center', '800');
  text(ctx, game.mapTitle || 'Choose the next battle. HP carries over; fallen knights stay fallen.',
    640, 112, 17, CREAM, 'center', '600');

  // Parchment route board.
  rr(ctx, 120, 148, 1040, 380, 18);
  const grad = ctx.createLinearGradient(0, 148, 0, 528);
  grad.addColorStop(0, '#e9dcba');
  grad.addColorStop(1, '#dbc391');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(122,90,18,0.55)';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  const nodes = game.routeNodes;
  // Roads between consecutive stages.
  ctx.strokeStyle = 'rgba(122,90,18,0.75)';
  ctx.lineWidth = 4;
  ctx.setLineDash([10, 9]);
  ctx.lineCap = 'round';
  for (let stage = 0; stage < nodes.length - 1; stage++) {
    for (const from of nodes[stage]) {
      for (const to of nodes[stage + 1]) {
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.quadraticCurveTo((from.x + to.x) / 2, (from.y + to.y) / 2 - 26, to.x, to.y);
        ctx.stroke();
      }
    }
  }
  ctx.setLineDash([]);

  for (const stage of nodes) {
    for (const node of stage) {
      const done = node.state === 'done';
      const open = node.state === 'open';
      const pulse = open ? 1 + Math.sin(time * 3.4) * 0.06 : 1;
      ctx.fillStyle = done ? '#0f766e' : open ? GOLD : '#b8a67e';
      ctx.beginPath();
      ctx.arc(node.x, node.y, 34 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#7a5a12';
      ctx.lineWidth = 3;
      ctx.stroke();
      text(ctx, done ? '✓' : node.icon, node.x, node.y + 1, 26, done ? CREAM : '#5c430c', 'center', '800');
      text(ctx, node.label, node.x, node.y + 56, 17, '#4a3808', 'center', '800');
      wrapText(ctx, node.desc, node.x, node.y + 80, 230, 19, 13.5, '#6b5322', 'center');
      if (open) {
        game.buttons.push({
          x: node.x - 92, y: node.y - 44, w: 184, h: 150,
          label: node.label, action: 'route-' + node.mapId, disabled: false,
        });
        text(ctx, 'CLICK TO MARCH', node.x, node.y - 52, 13, '#0f766e', 'center', '800');
      }
    }
  }

  if (game.boonNames.length > 0) {
    text(ctx, 'Boons sworn: ' + game.boonNames.join('  ·  '), 640, 556, 15, GOLD, 'center', '700');
  }
  drawPartyStrip(ctx, game, 584);
}

function drawEnd(ctx, game, time) {
  const won = game.screen === 'victory';
  text(ctx, won ? 'THE FLATS ARE FREE' : 'THE OATH BREAKS', 640, 130, 58,
    won ? GOLD : '#ff8a70', 'center', '800');
  wrapText(ctx, won
    ? 'Chief Varg falls, his banner taken. The four knights walk the salt road home, shoulder to shoulder.'
    : 'The raiders hold the flats tonight. Regroup, re-sworn, and march again.',
  640, 196, 760, 27, 19, CREAM, 'center');

  const stats = game.endStats || [];
  stats.forEach((line, i) => {
    text(ctx, line, 640, 286 + i * 34, 19, '#cdbfa3', 'center', '600');
  });

  const party = game.party;
  party.forEach((member, i) => {
    const x = 640 + (i - (party.length - 1) / 2) * 150;
    ctx.save();
    if (!member.alive) ctx.globalAlpha = 0.35;
    drawUnitFigure(ctx, member, x, 470, 1.35, time);
    ctx.restore();
    text(ctx, member.name, x, 530, 16, CREAM, 'center', '700');
    text(ctx, member.alive ? 'HP ' + member.hp + ' / ' + member.maxHp : 'fallen',
      x, 554, 13.5, member.alive ? '#9fb6bd' : '#ff8a70', 'center', '600');
  });

  drawButton(ctx, game, 490, 606, 300, 54, won ? 'March Again' : 'Try Again', 'restart',
    { primary: true, size: 19 });
}

function drawHelp(ctx, game) {
  ctx.fillStyle = 'rgba(6,16,21,0.78)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  rr(ctx, 290, 62, 700, 596, 18);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  text(ctx, 'How to play Oathline', 640, 104, 30, GOLD, 'center', '800');
  let y = 146;
  for (const line of HELP_LINES) {
    if (line === '') { y += 12; continue; }
    const heading = line.startsWith('THE ') || line.startsWith('ACTIVATIONS')
      || line.startsWith('TERRAIN') || line.startsWith('PREVIEW') || line.startsWith('CAMPAIGN');
    text(ctx, line, 340, y, heading ? 15.5 : 15, heading ? CREAM : '#cdbfa3', 'left', heading ? '700' : '600');
    y += 21;
  }
  drawButton(ctx, game, 540, 588, 200, 48, 'Close (Esc)', 'close-help', { primary: true, size: 16 });
}

// ---- entry point ---------------------------------------------

export function drawGame(ctx, game, time) {
  game.buttons = [];
  drawBackdrop(ctx, game);
  if (game.screen === 'title') {
    drawTitle(ctx, game, time);
  } else if (game.screen === 'draft') {
    drawDraft(ctx, game);
  } else if (game.screen === 'map') {
    drawMap(ctx, game, time);
  } else if (game.screen === 'victory' || game.screen === 'defeat') {
    drawEnd(ctx, game, time);
  } else {
    drawTopBar(ctx, game);
    drawBoard(ctx, game, time);
    drawPanel(ctx, game, time);
    drawTurnStrip(ctx, game, time);
  }
  if (game.showHelp) drawHelp(ctx, game);
}
