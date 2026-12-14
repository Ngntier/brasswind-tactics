// Brasswind Tactics — canvas renderer. Every pixel is drawn in code:
// dawn sky, cloud sea, plank-and-brass dock tiles, hand-drawn unit figures,
// range overlays, turn ribbon, side panel and overlays. No image assets.
import { BOARD_W, BOARD_H, TERRAIN } from './data.js';
import {
  terrainAt, unitAt, living, selected, reachableTiles, targetsInRange,
  previewAttack, byId, key, manhattan,
} from './engine.js';

export const VIEW = { w: 1280, h: 800 };
export const BOARD = { x: 28, y: 118, tile: 74 };
BOARD.w = BOARD_W * BOARD.tile;
BOARD.h = BOARD_H * BOARD.tile;
export const PANEL = { x: 788, y: 118, w: 464, h: 592 };

export const tileCenter = (x, y) => ({
  px: BOARD.x + x * BOARD.tile + BOARD.tile / 2,
  py: BOARD.y + y * BOARD.tile + BOARD.tile / 2,
});
export function tileAtPixel(px, py) {
  const x = Math.floor((px - BOARD.x) / BOARD.tile);
  const y = Math.floor((py - BOARD.y) / BOARD.tile);
  return x >= 0 && y >= 0 && x < BOARD_W && y < BOARD_H ? { x, y } : null;
}

// Clickable panel buttons; the input layer hit-tests these same rects.
export function buttonRects() {
  const x = PANEL.x + 18, w = (PANEL.w - 48) / 2;
  return [
    { id: 'attack', label: 'Attack', x, y: 434, w, h: 44 },
    { id: 'ability', label: 'Ability', x: x + w + 12, y: 434, w, h: 44 },
    { id: 'wait', label: 'Wait', x, y: 488, w, h: 40 },
    { id: 'end', label: 'End Turn  (E)', x: x + w + 12, y: 488, w, h: 40 },
    { id: 'help', label: '?', x: PANEL.x + PANEL.w - 52, y: 126, w: 36, h: 36 },
  ];
}

const FONT = 'Georgia, "Times New Roman", serif';
function text(ctx, str, x, y, size, color, align = 'left', weight = 'bold') {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function panelBox(ctx, x, y, w, h, fill = 'rgba(24,30,48,0.92)') {
  roundRect(ctx, x, y, w, h, 12);
  ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,233,176,0.35)'; ctx.lineWidth = 1;
  roundRect(ctx, x + 4, y + 4, w - 8, h - 8, 9); ctx.stroke();
}
// Stable pseudo-random from tile coords, for plank grain and cloud puffs.
function hash(x, y, n = 0) {
  let h = (x * 374761393 + y * 668265263 + n * 974634) >>> 0;
  h = (h ^ (h >> 13)) * 1274126177 >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

function drawSky(ctx, t) {
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  sky.addColorStop(0, '#7fb2dd'); sky.addColorStop(0.45, '#a8cbe8');
  sky.addColorStop(0.75, '#f2d9a7'); sky.addColorStop(1, '#f7e3ba');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // Low dawn sun with a soft halo.
  const sun = ctx.createRadialGradient(1130, 120, 8, 1130, 120, 190);
  sun.addColorStop(0, 'rgba(255,244,200,0.95)'); sun.addColorStop(0.25, 'rgba(255,226,150,0.55)');
  sun.addColorStop(1, 'rgba(255,226,150,0)');
  ctx.fillStyle = sun; ctx.fillRect(900, 0, 380, 340);
  ctx.beginPath(); ctx.arc(1130, 120, 34, 0, Math.PI * 2);
  ctx.fillStyle = '#fff3c4'; ctx.fill();
  drawAirship(ctx, 150 + Math.sin(t * 0.05) * 14, 58, 1, '#8a5a3a');
  drawAirship(ctx, 1010 + Math.cos(t * 0.04) * 18, 700, 0.8, '#6a4a5e');
  drawAirship(ctx, 620 + Math.sin(t * 0.03 + 2) * 20, 42, 0.55, '#7a6a4a');
  // Cloud sea: layered drifting puffs along the bottom and edges.
  for (let layer = 0; layer < 3; layer++) {
    const baseY = 716 + layer * 30, speed = 6 + layer * 5;
    ctx.fillStyle = ['rgba(255,255,255,0.55)', 'rgba(255,251,240,0.8)', 'rgba(255,255,255,0.95)'][layer];
    for (let i = -2; i < 16; i++) {
      const cx = ((i * 110 + t * speed) % 1420) - 70;
      const cy = baseY + hash(i, layer) * 16;
      const r = 34 + hash(layer, i) * 30;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.arc(cx + r * 0.8, cy + 6, r * 0.72, 0, Math.PI * 2);
      ctx.arc(cx - r * 0.8, cy + 8, r * 0.66, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawAirship(ctx, x, y, s, hull) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.beginPath(); ctx.ellipse(0, 0, 58, 19, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#e8dcc0'; ctx.fill();
  ctx.strokeStyle = 'rgba(90,70,40,0.6)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-58, 0); ctx.lineTo(58, 0); ctx.stroke();
  ctx.fillStyle = hull;
  ctx.beginPath(); ctx.moveTo(-26, 22); ctx.lineTo(26, 22); ctx.lineTo(16, 36); ctx.lineTo(-16, 36); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(60,45,25,0.8)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(-24, 14); ctx.lineTo(-18, 24); ctx.moveTo(24, 14); ctx.lineTo(18, 24); ctx.stroke();
  ctx.fillStyle = '#c9a24d'; ctx.fillRect(52, -10, 10, 20);
  ctx.restore();
}

function drawTile(ctx, state, x, y, t) {
  const px = BOARD.x + x * BOARD.tile, py = BOARD.y + y * BOARD.tile, s = BOARD.tile;
  const glyph = state.rows[y][x];
  if (glyph === 'G') {
    // Open sky: cloud wisps below the dock level, warning chevrons.
    const g = ctx.createLinearGradient(px, py, px, py + s);
    g.addColorStop(0, '#9fc6e8'); g.addColorStop(1, '#eef6ff');
    ctx.fillStyle = g; ctx.fillRect(px, py, s, s);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(px + 14 + hash(x, y, i) * 46, py + 34 + hash(y, x, i) * 30, 13 + hash(x + i, y) * 9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(180,60,50,0.55)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(px + 8, py + 8); ctx.lineTo(px + s - 8, py + s - 8);
    ctx.moveTo(px + s - 8, py + 8); ctx.lineTo(px + 8, py + s - 8); ctx.stroke();
    return;
  }
  // Dock planks with grain, alternating warm tones in a checker rhythm.
  const warm = (x + y) % 2 === 0;
  ctx.fillStyle = glyph === 'B' ? '#9a7a52' : warm ? '#b08a5c' : '#a37c50';
  ctx.fillRect(px, py, s, s);
  ctx.strokeStyle = 'rgba(70,48,26,0.45)'; ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath(); ctx.moveTo(px, py + i * s / 4); ctx.lineTo(px + s, py + i * s / 4); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(90,62,32,0.35)';
  for (let i = 0; i < 3; i++) {
    const gy = py + 8 + hash(x, y, i) * (s - 16);
    ctx.beginPath(); ctx.moveTo(px + 4, gy);
    ctx.bezierCurveTo(px + s * 0.35, gy + 3, px + s * 0.65, gy - 3, px + s - 4, gy + 1); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(60,40,20,0.7)';
  for (const [nx, ny] of [[6, 6], [s - 6, 6], [6, s - 6], [s - 6, s - 6]]) {
    ctx.beginPath(); ctx.arc(px + nx, py + ny, 2, 0, Math.PI * 2); ctx.fill();
  }
  if (glyph === 'B') {
    ctx.strokeStyle = '#6e5230'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(px, py + 7); ctx.lineTo(px + s, py + 7);
    ctx.moveTo(px, py + s - 7); ctx.lineTo(px + s, py + s - 7); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,220,180,0.8)'; ctx.lineWidth = 2;
    for (let i = 0; i <= 4; i++) {
      ctx.beginPath(); ctx.moveTo(px + i * s / 4, py + 3); ctx.lineTo(px + i * s / 4, py + 11); ctx.stroke();
    }
  }
  if (glyph === 'C') drawCrates(ctx, px, py, s);
  if (glyph === 'H') drawCrane(ctx, px, py, s);
  if (glyph === 'V') drawVent(ctx, px, py, s, t);
  if (glyph === 'S') drawSail(ctx, px, py, s, t);
  ctx.strokeStyle = 'rgba(46,32,18,0.55)'; ctx.lineWidth = 1.5;
  ctx.strokeRect(px + 0.5, py + 0.5, s - 1, s - 1);
}

function drawCrates(ctx, px, py, s) {
  const box = (x, y, w, h, tone) => {
    ctx.fillStyle = tone; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#5e4226'; ctx.lineWidth = 2.5; ctx.strokeRect(x, y, w, h);
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y + h);
    ctx.moveTo(x + w, y); ctx.lineTo(x, y + h); ctx.stroke();
  };
  box(px + 6, py + 22, 40, 44, '#c09a62');
  box(px + 38, py + 34, 30, 32, '#a97f4e');
  box(px + 16, py + 4, 30, 26, '#d2ac72');
  ctx.fillStyle = '#7a5a34';
  ctx.beginPath(); ctx.arc(px + 58, py + 16, 9, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#4e381e'; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(px + 50, py + 16); ctx.lineTo(px + 66, py + 16); ctx.stroke();
}

function drawCrane(ctx, px, py, s) {
  ctx.fillStyle = 'rgba(255,217,122,0.20)'; ctx.fillRect(px, py, s, s);
  ctx.strokeStyle = '#6e5230'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(px + 12, py + s - 6); ctx.lineTo(px + 12, py + 8);
  ctx.lineTo(px + s - 10, py + 8); ctx.stroke();
  ctx.lineWidth = 2.5; ctx.strokeStyle = '#8a6a3e';
  ctx.beginPath(); ctx.moveTo(px + 12, py + 30); ctx.lineTo(px + 34, py + 8); ctx.stroke();
  ctx.strokeStyle = '#3e2f1a'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(px + s - 16, py + 8); ctx.lineTo(px + s - 16, py + 30); ctx.stroke();
  ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(px + s - 16, py + 36, 6, Math.PI * 0.2, Math.PI * 1.5); ctx.stroke();
  // Height chevrons: this tile is high ground.
  ctx.fillStyle = '#ffd97a';
  for (let i = 0; i < 2; i++) {
    const cy = py + s - 12 - i * 10;
    ctx.beginPath(); ctx.moveTo(px + s / 2 - 9, cy); ctx.lineTo(px + s / 2, cy - 8);
    ctx.lineTo(px + s / 2 + 9, cy); ctx.lineTo(px + s / 2 + 9, cy + 4);
    ctx.lineTo(px + s / 2, cy - 4); ctx.lineTo(px + s / 2 - 9, cy + 4); ctx.closePath(); ctx.fill();
  }
}

function drawVent(ctx, px, py, s, t) {
  ctx.fillStyle = '#7d7468'; roundRect(ctx, px + 12, py + 16, s - 24, s - 32, 6); ctx.fill();
  ctx.strokeStyle = '#4a4238'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.strokeStyle = '#2e2822'; ctx.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath(); ctx.moveTo(px + 18, py + 24 + i * 9); ctx.lineTo(px + s - 18, py + 24 + i * 9); ctx.stroke();
  }
  // Rising steam and the eastward shove arrow.
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (let i = 0; i < 3; i++) {
    const rise = ((t * 0.7 + hash(px, i)) % 1);
    ctx.beginPath();
    ctx.arc(px + 24 + i * 14 + Math.sin(t * 2 + i) * 3, py + 16 - rise * 14, 4 + rise * 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#bfe6ff';
  ctx.beginPath();
  ctx.moveTo(px + s - 20, py + s - 14); ctx.lineTo(px + s - 6, py + s - 8); ctx.lineTo(px + s - 20, py + s - 2);
  ctx.closePath(); ctx.fill();
}

function drawSail(ctx, px, py, s, t) {
  const sway = Math.sin(t * 1.6 + px * 0.01) * 2;
  ctx.strokeStyle = '#5e4226'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(px + 12, py + s - 4); ctx.lineTo(px + 12, py + 6); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(px + 12, py + 8);
  ctx.quadraticCurveTo(px + s - 6 + sway, py + 16, px + s - 14, py + 44);
  ctx.quadraticCurveTo(px + 34, py + 34, px + 12, py + 40);
  ctx.closePath();
  ctx.fillStyle = 'rgba(244,232,205,0.92)'; ctx.fill();
  ctx.strokeStyle = '#b09a6e'; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = 'rgba(176,154,110,0.6)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(px + 14, py + 20);
  ctx.quadraticCurveTo(px + 40, py + 24, px + s - 18, py + 36); ctx.stroke();
  text(ctx, 'COVER', px + s / 2 + 6, py + s - 11, 11, '#5e4a26', 'center');
}

// One drawn figure per class: coat, head, hat and weapon give each unit a
// silhouette you can read at a glance across the dock.
function drawUnitFigure(ctx, u, cx, cy, scale = 1, dim = false) {
  ctx.save();
  ctx.translate(cx, cy); ctx.scale(scale, scale);
  if (dim) ctx.globalAlpha = 0.55;
  const big = u.cls === 'brute' || u.cls === 'shieldbearer';
  const w = big ? 21 : 16, top = big ? -16 : -13;
  // Ground shadow.
  ctx.beginPath(); ctx.ellipse(0, 24, 20, 6, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(30,22,12,0.35)'; ctx.fill();
  // Cape for duelist and captain.
  if (u.cls === 'duelist' || u.cls === 'captain') {
    ctx.beginPath(); ctx.moveTo(-w + 2, top + 4); ctx.lineTo(-w - 9, 24); ctx.lineTo(2, 24); ctx.closePath();
    ctx.fillStyle = u.cls === 'duelist' ? '#7e2436' : '#1c1936'; ctx.fill();
  }
  // Coat / body.
  ctx.beginPath();
  ctx.moveTo(-w, 24); ctx.lineTo(-w + 3, top); ctx.quadraticCurveTo(0, top - 6, w - 3, top);
  ctx.lineTo(w, 24); ctx.closePath();
  ctx.fillStyle = u.flash > 0.3 ? '#ffffff' : u.color; ctx.fill();
  ctx.strokeStyle = 'rgba(20,14,8,0.65)'; ctx.lineWidth = 2; ctx.stroke();
  // Trim sash and belt.
  ctx.strokeStyle = u.trim; ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.moveTo(-w + 4, top + 6); ctx.lineTo(w - 4, 16); ctx.stroke();
  ctx.fillStyle = '#3a2a16'; ctx.fillRect(-w + 2, 14, (w - 2) * 2, 5);
  ctx.fillStyle = '#ffd97a'; ctx.fillRect(-4, 14, 8, 5);
  // Head.
  ctx.beginPath(); ctx.arc(0, top - 11, 9.5, 0, Math.PI * 2);
  ctx.fillStyle = '#f0c8a0'; ctx.fill();
  ctx.strokeStyle = 'rgba(20,14,8,0.5)'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = '#2a2018';
  ctx.beginPath(); ctx.arc(-3.4, top - 11, 1.5, 0, Math.PI * 2); ctx.arc(3.4, top - 11, 1.5, 0, Math.PI * 2); ctx.fill();
  drawHat(ctx, u, top);
  drawWeapon(ctx, u, top);
  ctx.restore();
}

function drawHat(ctx, u, top) {
  const y = top - 18;
  ctx.lineWidth = 2;
  if (u.cls === 'gustmage') {           // tall pointed storm hat
    ctx.beginPath(); ctx.moveTo(-11, y + 2); ctx.lineTo(2, y - 24); ctx.lineTo(11, y + 2); ctx.closePath();
    ctx.fillStyle = '#54357e'; ctx.fill(); ctx.strokeStyle = '#2e1c48'; ctx.stroke();
    ctx.fillStyle = '#ffd97a'; ctx.beginPath(); ctx.arc(2, y - 24, 3.4, 0, Math.PI * 2); ctx.fill();
  } else if (u.cls === 'shieldbearer' || u.cls === 'brute') {  // brass helm
    ctx.beginPath(); ctx.arc(0, y + 3, 11, Math.PI, 0); ctx.closePath();
    ctx.fillStyle = '#c9a24d'; ctx.fill(); ctx.strokeStyle = '#7a5c22'; ctx.stroke();
    ctx.fillRect(-2, y - 13, 4, 7);
  } else if (u.cls === 'captain') {     // plumed tricorn
    ctx.beginPath(); ctx.ellipse(0, y + 2, 15, 5, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#1c1936'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(4, y); ctx.quadraticCurveTo(16, y - 16, 10, y - 20);
    ctx.quadraticCurveTo(4, y - 10, 2, y); ctx.closePath();
    ctx.fillStyle = '#d94f6a'; ctx.fill();
  } else if (u.cls === 'tinker') {      // goggles on a cap
    ctx.beginPath(); ctx.arc(0, y + 3, 10.5, Math.PI, 0); ctx.closePath();
    ctx.fillStyle = '#2e7a4a'; ctx.fill();
    ctx.strokeStyle = '#ffd97a'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(-4.5, y + 1, 3.6, 0, Math.PI * 2); ctx.arc(4.5, y + 1, 3.6, 0, Math.PI * 2); ctx.stroke();
  } else {                              // bandana / headscarf knot
    ctx.beginPath(); ctx.arc(0, y + 3, 10.5, Math.PI * 1.02, Math.PI * 1.98); ctx.closePath();
    ctx.fillStyle = u.trim; ctx.fill();
    ctx.beginPath(); ctx.moveTo(9, y); ctx.lineTo(17, y + 7); ctx.lineTo(9, y + 7); ctx.closePath(); ctx.fill();
  }
}

function drawWeapon(ctx, u, top) {
  ctx.lineCap = 'round';
  const steel = '#dfe8f0', wood = '#7a5a34';
  if (u.cls === 'harpooner') {
    ctx.strokeStyle = wood; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(10, 22); ctx.lineTo(30, -30); ctx.stroke();
    ctx.fillStyle = steel;
    ctx.beginPath(); ctx.moveTo(30, -38); ctx.lineTo(24, -26); ctx.lineTo(34, -27); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(240,230,200,0.9)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(28, -28); ctx.quadraticCurveTo(6, -6, 12, 12); ctx.stroke();
  } else if (u.cls === 'shieldbearer') {
    roundRect(ctx, 8, -14, 24, 38, 6);
    ctx.fillStyle = '#8a6a33'; ctx.fill();
    ctx.strokeStyle = '#5e451c'; ctx.lineWidth = 3; ctx.stroke();
    ctx.strokeStyle = '#ffd97a'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(20, -10); ctx.lineTo(20, 20); ctx.moveTo(11, 5); ctx.lineTo(29, 5); ctx.stroke();
    ctx.beginPath(); ctx.arc(20, 5, 5, 0, Math.PI * 2); ctx.fillStyle = '#ffd97a'; ctx.fill();
  } else if (u.cls === 'gustmage') {
    ctx.strokeStyle = wood; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(14, 22); ctx.lineTo(20, -18); ctx.stroke();
    const jar = ctx.createRadialGradient(21, -26, 2, 21, -26, 11);
    jar.addColorStop(0, '#e3ccff'); jar.addColorStop(1, '#7a4fb0');
    ctx.beginPath(); ctx.arc(21, -26, 10, 0, Math.PI * 2); ctx.fillStyle = jar; ctx.fill();
    ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(21, -26, 5.5, 0.4, 4.4); ctx.stroke();
  } else if (u.cls === 'tinker') {
    ctx.fillStyle = '#6e5230'; roundRect(ctx, -26, -8, 12, 24, 4); ctx.fill();
    ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#d94f6a'; ctx.fillRect(-23, -14, 6, 8);
    ctx.strokeStyle = steel; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(13, 6); ctx.lineTo(27, -8); ctx.stroke();
    ctx.beginPath(); ctx.arc(29, -11, 5, 0.8, 5.6); ctx.stroke();
  } else if (u.cls === 'duelist' || u.cls === 'captain') {
    ctx.strokeStyle = steel; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(12, 8); ctx.lineTo(32, -14); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-12, 10); ctx.lineTo(-28, -6); ctx.stroke();
    ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(9, 11); ctx.lineTo(15, 5); ctx.stroke();
  } else if (u.cls === 'crossbow') {
    ctx.strokeStyle = wood; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(8, 4); ctx.lineTo(30, 0); ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(26, -13); ctx.lineTo(26, 13); ctx.stroke();
    ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(26, -13); ctx.lineTo(14, 0); ctx.lineTo(26, 13); ctx.stroke();
  } else if (u.cls === 'sapper') {
    ctx.fillStyle = '#5e4226'; roundRect(ctx, 12, -2, 17, 22, 5); ctx.fill();
    ctx.strokeStyle = '#2e2012'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.strokeStyle = '#c9a24d';
    ctx.beginPath(); ctx.moveTo(12, 5); ctx.lineTo(29, 5); ctx.moveTo(12, 14); ctx.lineTo(29, 14); ctx.stroke();
    text(ctx, '!', 20.5, 9, 15, '#ffd97a', 'center');
  } else if (u.cls === 'brute') {
    ctx.strokeStyle = wood; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(14, 20); ctx.lineTo(28, -22); ctx.stroke();
    ctx.fillStyle = '#4a4a52'; roundRect(ctx, 18, -36, 22, 16, 4); ctx.fill();
    ctx.strokeStyle = '#26262c'; ctx.lineWidth = 2.5; ctx.stroke();
  } else { // plain raider axe
    ctx.strokeStyle = wood; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(12, 18); ctx.lineTo(26, -18); ctx.stroke();
    ctx.fillStyle = steel;
    ctx.beginPath(); ctx.moveTo(26, -26); ctx.quadraticCurveTo(40, -18, 34, -4);
    ctx.quadraticCurveTo(28, -12, 24, -12); ctx.closePath(); ctx.fill();
  }
}

function drawOverlays(ctx, state, t) {
  const sel = selected(state);
  if (!sel || state.phase !== 'player' || sel.side !== 'warden') return;
  const pulse = 0.16 + Math.sin(t * 4) * 0.045;
  // Movement and weapon reach show together: the whole plan at a glance.
  if (!sel.moved) {
    for (const node of reachableTiles(state, sel).values()) {
      const px = BOARD.x + node.x * BOARD.tile, py = BOARD.y + node.y * BOARD.tile;
      ctx.fillStyle = `rgba(56,148,255,${pulse + 0.22})`;
      ctx.fillRect(px + 2, py + 2, BOARD.tile - 4, BOARD.tile - 4);
      ctx.strokeStyle = 'rgba(140,205,255,0.85)'; ctx.lineWidth = 1.5;
      ctx.strokeRect(px + 2.5, py + 2.5, BOARD.tile - 5, BOARD.tile - 5);
      ctx.beginPath(); ctx.arc(px + BOARD.tile / 2, py + BOARD.tile / 2, 4, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(220,240,255,0.9)'; ctx.fill();
    }
    // Route preview to the hovered / cursor tile.
    const focus = state.hover || state.cursor;
    const node = reachableTiles(state, sel).get(key(focus.x, focus.y));
    if (node) {
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.setLineDash([7, 6]);
      ctx.beginPath();
      const start = tileCenter(sel.x, sel.y); ctx.moveTo(start.px, start.py);
      for (const step of node.path) { const c = tileCenter(step.x, step.y); ctx.lineTo(c.px, c.py); }
      ctx.stroke(); ctx.setLineDash([]);
    }
  }
  const wantsTargets = state.mode === 'attack' || state.mode === 'ability';
  if (wantsTargets && !sel.acted) {
    const ability = state.mode === 'ability' ? sel.ability : null;
    const range = ability ? ability.range : sel.range;
    const side = ability && ability.id === 'patch' ? 'warden' : 'raider';
    const color = ability ? '190,130,255' : '255,90,70';
    // Range ring over every tile in weapon reach.
    for (let y = 0; y < BOARD_H; y++) for (let x = 0; x < BOARD_W; x++) {
      const d = Math.abs(x - sel.x) + Math.abs(y - sel.y);
      const hi = range[1] + (terrainAt(state, sel.x, sel.y) === 'H' ? 1 : 0);
      if (d < range[0] || d > hi || terrainAt(state, x, y) === 'G') continue;
      const px = BOARD.x + x * BOARD.tile, py = BOARD.y + y * BOARD.tile;
      ctx.fillStyle = `rgba(${color},${pulse + 0.13})`;
      ctx.fillRect(px + 2, py + 2, BOARD.tile - 4, BOARD.tile - 4);
    }
    for (const target of targetsInRange(state, sel, range, side)) {
      const { px, py } = tileCenter(target.x, target.y);
      const r = 30 + Math.sin(t * 5) * 2.5;
      ctx.strokeStyle = ability ? '#d9b3ff' : '#ff6a55'; ctx.lineWidth = 3.5;
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        ctx.beginPath();
        ctx.moveTo(px + sx * r, py + sy * r - sy * 13);
        ctx.lineTo(px + sx * r, py + sy * r);
        ctx.lineTo(px + sx * r - sx * 13, py + sy * r);
        ctx.stroke();
      }
      if (ability && (ability.id === 'cyclone' || ability.id === 'reel') && state.previewId === target.uid) {
        drawShoveArrow(ctx, sel, target, ability.id === 'cyclone' ? 1 : -1);
      }
    }
  }
}

// Arrow showing where a knockback / pull will send the target.
function drawShoveArrow(ctx, from, target, dirSign) {
  const horizontal = Math.abs(target.x - from.x) >= Math.abs(target.y - from.y);
  const dx = horizontal ? Math.sign(target.x - from.x) * dirSign : 0;
  const dy = horizontal ? 0 : Math.sign(target.y - from.y) * dirSign;
  const a = tileCenter(target.x, target.y);
  const b = tileCenter(target.x + dx * 2, target.y + dy * 2);
  ctx.strokeStyle = '#ffe27a'; ctx.fillStyle = '#ffe27a'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(a.px, a.py - 34); ctx.lineTo(b.px, b.py - 34); ctx.stroke();
  const ang = Math.atan2(b.py - a.py, b.px - a.px);
  ctx.beginPath();
  ctx.moveTo(b.px + Math.cos(ang) * 12, b.py - 34 + Math.sin(ang) * 12);
  ctx.lineTo(b.px + Math.cos(ang + 2.6) * 13, b.py - 34 + Math.sin(ang + 2.6) * 13);
  ctx.lineTo(b.px + Math.cos(ang - 2.6) * 13, b.py - 34 + Math.sin(ang - 2.6) * 13);
  ctx.closePath(); ctx.fill();
  text(ctx, dirSign > 0 ? 'KNOCKBACK' : 'REEL IN', (a.px + b.px) / 2, a.py - 52, 14, '#7a5410', 'center');
}

function drawUnits(ctx, state, t) {
  const sorted = [...living(state)].sort((a, b) => a.y - b.y);
  for (const u of sorted) {
    const { px, py } = tileCenter(u.x, u.y);
    const bob = Math.sin(t * 2.2 + u.uid * 1.7) * 1.6;
    const isSel = state.selectedId === u.uid;
    if (isSel) {
      ctx.beginPath(); ctx.ellipse(px, py + 26, 31, 10, 0, 0, Math.PI * 2);
      ctx.strokeStyle = '#ffd97a'; ctx.lineWidth = 4; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(px, py + 26, 36 + Math.sin(t * 4) * 2, 12, 0, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,217,122,0.5)'; ctx.lineWidth = 2; ctx.stroke();
    }
    // Faction base ring: brass for wardens, storm-grey for raiders.
    ctx.beginPath(); ctx.ellipse(px, py + 26, 24, 8, 0, 0, Math.PI * 2);
    ctx.fillStyle = u.side === 'warden' ? 'rgba(46,127,184,0.4)' : 'rgba(160,50,45,0.42)';
    ctx.fill();
    ctx.strokeStyle = u.side === 'warden' ? '#7fc4f0' : '#e08a7a'; ctx.lineWidth = 2; ctx.stroke();
    drawUnitFigure(ctx, u, px, py + 2 + bob, 1, u.side === 'warden' && u.acted && state.phase === 'player');
    // HP bar with shield segment.
    const bw = 52, bx = px - bw / 2, by = py - 44;
    roundRect(ctx, bx - 1.5, by - 1.5, bw + 3, 10, 4);
    ctx.fillStyle = 'rgba(18,22,34,0.85)'; ctx.fill();
    const frac = Math.max(0, u.hp / u.maxHp);
    ctx.fillStyle = frac > 0.5 ? '#58c96e' : frac > 0.28 ? '#e8b93e' : '#e04f3e';
    if (frac > 0) { roundRect(ctx, bx, by, bw * frac, 7, 3); ctx.fill(); }
    if (u.shield > 0) {
      ctx.fillStyle = '#9fd8ff';
      roundRect(ctx, bx, by, Math.min(bw, bw * u.shield / u.maxHp), 3.2, 2); ctx.fill();
    }
    text(ctx, `${u.hp}`, px + bw / 2 + 11, by + 3.5, 13, '#ffffff', 'center');
    ctx.strokeStyle = 'rgba(0,0,0,0.0)';
    // Class badge.
    ctx.beginPath(); ctx.arc(px - 26, py + 18, 10.5, 0, Math.PI * 2);
    ctx.fillStyle = u.color; ctx.fill();
    ctx.strokeStyle = u.trim; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, u.glyph, px - 26, py + 18.5, 13, '#ffffff', 'center');
    if (u.taunt > 0) text(ctx, 'TAUNT', px, py - 56, 12, '#ffd97a', 'center');
    if (u.side === 'warden' && u.acted && state.phase === 'player') {
      text(ctx, 'done', px + 24, py + 18, 12, '#dfe8f0', 'center', 'italic');
    }
  }
}

function drawCursor(ctx, state, t) {
  if (state.phase !== 'player') return;
  const c = state.hover || state.cursor;
  const px = BOARD.x + c.x * BOARD.tile, py = BOARD.y + c.y * BOARD.tile;
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
  const r = 4 + Math.sin(t * 5) * 1.5, len = 15;
  for (const [sx, sy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const cx = px + sx * BOARD.tile + (sx ? -r : r), cy = py + sy * BOARD.tile + (sy ? -r : r);
    ctx.beginPath();
    ctx.moveTo(cx + (sx ? -len : len), cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + (sy ? -len : len));
    ctx.stroke();
  }
}

function drawRibbon(ctx, state, t) {
  panelBox(ctx, 28, 14, VIEW.w - 56, 90, 'rgba(24,30,48,0.94)');
  text(ctx, 'BRASSWIND TACTICS', 48, 40, 27, '#ffd97a');
  text(ctx, `${state.map.name} · Turn ${state.turn} · ${state.phase === 'enemy' ? 'Raiders moving…' : 'Wardens to move'}`,
    48, 74, 17, '#cfe0f0', 'left', 'normal');
  text(ctx, 'TURN ORDER', 690, 28, 13, '#9fb6cc', 'center');
  const order = [...living(state)].sort((a, b) => b.speed - a.speed);
  order.forEach((u, i) => {
    const cx = 394 + i * 54, cy = 66;
    const active = state.selectedId === u.uid;
    roundRect(ctx, cx - 27, cy - 27, 54, 54, 10);
    ctx.fillStyle = active ? '#5a4a1e' : u.side === 'warden' ? 'rgba(46,90,130,0.75)' : 'rgba(110,52,48,0.75)';
    ctx.fill();
    ctx.strokeStyle = active ? '#ffd97a' : u.trim; ctx.lineWidth = active ? 3.5 : 1.8; ctx.stroke();
    drawUnitFigure(ctx, u, cx, cy + 8, 0.62, u.side === 'warden' && u.acted);
    const frac = Math.max(0, u.hp / u.maxHp);
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(cx - 22, cy + 19, 44, 5);
    ctx.fillStyle = frac > 0.4 ? '#58c96e' : '#e04f3e'; ctx.fillRect(cx - 22, cy + 19, 44 * frac, 5);
    if (u.side === 'warden' && u.acted) text(ctx, '✓', cx + 18, cy - 17, 17, '#8affb0', 'center');
  });
  const wardensLeft = living(state, 'warden').length, raidersLeft = living(state, 'raider').length;
  text(ctx, `Wardens ${wardensLeft}  ⚔  Raiders ${raidersLeft}`, VIEW.w - 48, 40, 20, '#f3e5c3', 'right');
  text(ctx, state.mapIndex === 0 ? 'Dock 1 of 2' : 'Final dock', VIEW.w - 48, 72, 16, '#9fb6cc', 'right', 'normal');
}

function wrapText(ctx, str, x, y, maxWidth, size, color, lineHeight = size + 5, weight = 'normal') {
  ctx.font = `${weight} ${size}px ${FONT}`;
  const words = str.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      text(ctx, line, x, yy, size, color, 'left', weight);
      line = word; yy += lineHeight;
    } else line = trial;
  }
  if (line) text(ctx, line, x, yy, size, color, 'left', weight);
  return yy + lineHeight;
}

function drawPanel(ctx, state, t) {
  panelBox(ctx, PANEL.x, PANEL.y, PANEL.w, PANEL.h);
  const x = PANEL.x + 18, w = PANEL.w - 36;
  text(ctx, 'OBJECTIVE', x, PANEL.y + 24, 14, '#9fb6cc');
  wrapText(ctx, state.map.objective, x, PANEL.y + 48, w - 44, 17.5, '#f3e5c3', 22, 'bold');
  const sel = selected(state);
  const focus = sel || (state.hover ? unitAt(state, state.hover.x, state.hover.y) : null)
    || unitAt(state, state.cursor.x, state.cursor.y);
  let y = PANEL.y + 96;
  if (focus) y = drawUnitCard(ctx, state, focus, x, y, w);
  else {
    text(ctx, 'Select a warden (click or Tab).', x, y + 16, 18, '#cfe0f0');
    text(ctx, 'Blue tiles: move. Red ring: attack range.', x, y + 44, 16, '#9fb6cc', 'left', 'normal');
    y += 76;
  }
  if (focus && focus.ability) {
    wrapText(ctx, `${focus.ability.name}: ${focus.ability.blurb}`, x, 368, w, 15.5, '#d9c8f0', 20, 'italic');
  } else if (focus && focus.bio) {
    wrapText(ctx, focus.bio, x, 368, w, 15.5, '#a8b8cc', 20, 'italic');
  }
  drawButtons(ctx, state, sel);
  y = 542;
  const preview = currentPreview(state);
  if (preview) drawPreview(ctx, preview, x, y, w);
  else {
    const c = state.hover || state.cursor;
    const info = TERRAIN[terrainAt(state, c.x, c.y)];
    text(ctx, `Terrain: ${info.name}`, x, y + 14, 16, '#ffd97a');
    wrapText(ctx, info.blurb, x, y + 38, w, 15, '#cfe0f0', 20);
  }
  drawLog(ctx, state, x, 636, w);
}

function drawUnitCard(ctx, state, u, x, y, w) {
  roundRect(ctx, x, y, w, 128, 10);
  ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.fill();
  ctx.strokeStyle = u.trim; ctx.lineWidth = 1.8; ctx.stroke();
  drawUnitFigure(ctx, u, x + 44, y + 62, 1.15);
  text(ctx, `${u.name} — ${u.title}`, x + 92, y + 24, 21, '#ffffff');
  text(ctx, u.side === 'warden' ? 'Brasswind Warden' : 'Storm Raider', x + 92, y + 48, 14.5, u.trim, 'left', 'italic');
  const stats = `HP ${u.hp}/${u.maxHp}${u.shield ? ` +${u.shield} shield` : ''}   Move ${u.move}   Range ${u.range[0]}–${u.range[1]}`;
  text(ctx, stats, x + 92, y + 72, 16.5, '#f3e5c3');
  text(ctx, `${u.weapon}: ${u.dmg[0]}–${u.dmg[1]} dmg · ${u.hit}% base hit`, x + 92, y + 95, 15.5, '#cfe0f0', 'left', 'normal');
  if (u.ability) {
    const ready = u.cd === 0;
    text(ctx, `${u.ability.name}${ready ? ' — ready' : ` — cooldown ${u.cd}`}`, x + 92, y + 116, 15.5,
      ready ? '#d9b3ff' : '#8a94a8');
  } else if (u.bio) wrapText(ctx, u.bio, x + 92, y + 116, w - 104, 14, '#9fb6cc', 18, 'italic');
  return y + 140;
}

function drawButtons(ctx, state, sel) {
  for (const b of buttonRects()) {
    let label = b.label, enabled = true, active = false;
    if (b.id === 'attack') { enabled = !!sel && !sel.acted && state.phase === 'player'; active = state.mode === 'attack'; }
    if (b.id === 'ability') {
      label = sel && sel.ability ? `${sel.ability.name}${sel.cd ? ` (${sel.cd})` : ''}` : 'Ability';
      enabled = !!sel && !sel.acted && sel.cd === 0 && state.phase === 'player';
      active = state.mode === 'ability';
    }
    if (b.id === 'wait') enabled = !!sel && state.phase === 'player' && !(sel.moved && sel.acted);
    if (b.id === 'end') enabled = state.phase === 'player';
    if (b.id === 'help') enabled = true;
    roundRect(ctx, b.x, b.y, b.w, b.h, 9);
    ctx.fillStyle = active ? '#7a5c22' : enabled ? (b.id === 'end' ? '#8a4a2e' : '#2e4a6e') : 'rgba(70,78,96,0.55)';
    ctx.fill();
    ctx.strokeStyle = active ? '#ffd97a' : enabled ? '#c9a24d' : '#5a6478';
    ctx.lineWidth = active ? 3 : 2; ctx.stroke();
    text(ctx, label, b.x + b.w / 2, b.y + b.h / 2 + 1, b.id === 'help' ? 20 : 18,
      enabled ? '#fff6dd' : '#9aa4b8', 'center');
  }
  const sel2 = selected(state);
  const hint = state.phase === 'enemy' ? 'Raiders are boarding…'
    : !sel2 ? 'Click a warden, or press Tab to cycle.'
    : state.mode === 'move' && !sel2.moved ? `${sel2.name}: click a blue tile to move, then attack.`
    : state.mode === 'attack' ? `${sel2.name}: click a ringed raider — preview first!`
    : state.mode === 'ability' ? `${sel2.ability.name}: click a ringed target.`
    : `${sel2.name} is done. Pick another warden or End Turn.`;
  text(ctx, hint, PANEL.x + PANEL.w / 2, 416, 16.5, '#ffe9b0', 'center', 'italic');
}

export function currentPreview(state) {
  const sel = selected(state);
  if (!sel || !state.previewId || state.phase !== 'player') return null;
  const target = byId(state, state.previewId);
  if (!target || target.dead) return null;
  const kind = state.mode === 'ability' && sel.ability ? sel.ability.id : 'attack';
  return previewAttack(state, sel, target, kind);
}

function drawPreview(ctx, p, x, y, w) {
  roundRect(ctx, x, y, w, 80, 10);
  ctx.fillStyle = 'rgba(90,30,26,0.55)'; ctx.fill();
  ctx.strokeStyle = '#ff9a7a'; ctx.lineWidth = 2; ctx.stroke();
  const verb = p.kind === 'patch' ? 'patches' : p.kind === 'attack' ? 'attacks' : `uses ${p.attacker.ability.name} on`;
  text(ctx, `${p.attacker.name} ${verb} ${p.defender.name}`, x + 14, y + 18, 17.5, '#ffffff');
  const dmgText = p.kind === 'patch' ? `Heal ${p.dmg.lo} HP` : `Damage ${p.dmg.lo}–${p.dmg.hi}`;
  text(ctx, `${p.hit.total}% to hit · ${dmgText}${p.lethal ? ' · LETHAL!' : p.maybeLethal ? ' · may KO' : ''}`,
    x + 14, y + 42, 17, p.lethal ? '#ff8a7a' : '#ffd97a');
  const why = p.hit.parts.filter((part) => part.value !== 0)
    .map((part) => `${part.label} ${part.value > 0 ? '+' : ''}${part.value}`).join(' · ');
  const notes = p.dmg.notes.join(' · ');
  wrapText(ctx, [why, notes].filter(Boolean).join('  |  '), x + 14, y + 64, w - 28, 13.5, '#f0d8c8', 17);
  // Dashed aim line + hit badge over the defender on the board.
  const a = tileCenter(p.attacker.x, p.attacker.y), b = tileCenter(p.defender.x, p.defender.y);
  ctx.strokeStyle = 'rgba(255,120,90,0.9)'; ctx.lineWidth = 3; ctx.setLineDash([8, 7]);
  ctx.beginPath(); ctx.moveTo(a.px, a.py - 18); ctx.lineTo(b.px, b.py - 18); ctx.stroke();
  ctx.setLineDash([]);
  roundRect(ctx, b.px - 34, b.py - 84, 68, 26, 8);
  ctx.fillStyle = 'rgba(24,30,48,0.94)'; ctx.fill();
  ctx.strokeStyle = '#ff9a7a'; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, `${p.hit.total}% · ${p.dmg.lo}–${p.dmg.hi}`, b.px, b.py - 70, 15.5, '#ffd97a', 'center');
}

function drawLog(ctx, state, x, y, w) {
  text(ctx, 'COMBAT LOG', x, y, 13, '#9fb6cc');
  const lines = state.log.slice(-3);
  ctx.font = `normal 14.5px ${FONT}`;
  lines.forEach((line, i) => {
    let shown = line;
    while (ctx.measureText(shown).width > w && shown.length > 8) shown = shown.slice(0, -2);
    if (shown !== line) shown = `${shown.trimEnd()}…`;
    text(ctx, shown, x, y + 22 + i * 21, 14.5, i === lines.length - 1 ? '#f3e5c3' : '#a8b8cc', 'left', 'normal');
  });
}

function drawFx(ctx, state) {
  for (const fx of state.fx) {
    const { px, py } = tileCenter(fx.x, fx.y);
    const k = fx.t / fx.life;
    if (fx.kind === 'text') {
      ctx.globalAlpha = 1 - k * k;
      text(ctx, fx.text, px, py - 58 - k * 34, 21, fx.color, 'center');
      ctx.globalAlpha = 1;
    } else if (fx.kind === 'burst') {
      ctx.globalAlpha = 1 - k;
      for (let i = 0; i < 10; i++) {
        const ang = i / 10 * Math.PI * 2 + fx.x;
        ctx.beginPath();
        ctx.arc(px + Math.cos(ang) * k * 38, py + Math.sin(ang) * k * 30, 4.5 * (1 - k) + 1, 0, Math.PI * 2);
        ctx.fillStyle = fx.color; ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else if (fx.kind === 'trail') {
      ctx.globalAlpha = (1 - k) * 0.6;
      ctx.beginPath(); ctx.ellipse(px, py + 24, 22, 8, 0, 0, Math.PI * 2);
      ctx.fillStyle = fx.color; ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
}

function drawBoardFrame(ctx, state) {
  ctx.strokeStyle = '#5e451c'; ctx.lineWidth = 7;
  ctx.strokeRect(BOARD.x - 4, BOARD.y - 4, BOARD.w + 8, BOARD.h + 8);
  ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = 2.5;
  ctx.strokeRect(BOARD.x - 8, BOARD.y - 8, BOARD.w + 16, BOARD.h + 16);
  for (const [cx, cy] of [[BOARD.x - 8, BOARD.y - 8], [BOARD.x + BOARD.w + 8, BOARD.y - 8],
    [BOARD.x - 8, BOARD.y + BOARD.h + 8], [BOARD.x + BOARD.w + 8, BOARD.y + BOARD.h + 8]]) {
    ctx.beginPath(); ctx.arc(cx, cy, 8, 0, Math.PI * 2);
    ctx.fillStyle = '#c9a24d'; ctx.fill();
    ctx.strokeStyle = '#5e451c'; ctx.lineWidth = 2; ctx.stroke();
  }
  // Controls strip under the board.
  panelBox(ctx, BOARD.x, BOARD.y + BOARD.h + 18, BOARD.w, 62, 'rgba(24,30,48,0.9)');
  text(ctx, 'Click: select / move / attack    Arrows or WASD: cursor    Enter: confirm    Tab: next warden',
    BOARD.x + BOARD.w / 2, BOARD.y + BOARD.h + 38, 16.5, '#f3e5c3', 'center');
  text(ctx, 'E: end turn    Esc: cancel    H: help    Cover, cranes and vents change every plan — check the preview!',
    BOARD.x + BOARD.w / 2, BOARD.y + BOARD.h + 62, 15, '#9fb6cc', 'center', 'normal');
}

function drawOverlay(ctx, state, t) {
  if (state.help) return drawHelp(ctx);
  if (state.phase === 'title') return drawTitle(ctx, t);
  if (state.outcome === 'won' || state.outcome === 'lost') return drawEnd(ctx, state);
  if (state.banner) {
    const { title, sub } = state.banner;
    ctx.fillStyle = 'rgba(16,22,38,0.45)'; ctx.fillRect(0, 300, VIEW.w, 190);
    text(ctx, title, VIEW.w / 2, 368, 54, '#ffd97a', 'center');
    text(ctx, sub, VIEW.w / 2, 422, 23, '#f3e5c3', 'center', 'normal');
  }
}

function drawTitle(ctx, t) {
  ctx.fillStyle = 'rgba(16,22,38,0.55)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  panelBox(ctx, 290, 120, 700, 540, 'rgba(22,28,46,0.96)');
  text(ctx, 'BRASSWIND', VIEW.w / 2, 196, 72, '#ffd97a', 'center');
  text(ctx, 'T A C T I C S', VIEW.w / 2, 252, 40, '#f3e5c3', 'center');
  text(ctx, 'Wardens of the cloud docks vs the storm-raider boarding parties', VIEW.w / 2, 296, 19, '#cfe0f0', 'center', 'italic');
  const lines = [
    'Five wardens, two docks, one sea of clouds below.',
    'Move on blue, strike the ringed raiders, and always read',
    'the damage preview: sail shade and cargo spoil shots,',
    'crane platforms extend range, updraft vents shove,',
    'and open sky is the rudest weapon on the dock.',
  ];
  lines.forEach((line, i) => text(ctx, line, VIEW.w / 2, 348 + i * 30, 19.5, '#e8eef6', 'center', 'normal'));
  const pulse = 0.85 + Math.sin(t * 3.5) * 0.15;
  roundRect(ctx, VIEW.w / 2 - 150, 528, 300, 58, 12);
  ctx.fillStyle = `rgba(138,74,46,${pulse})`; ctx.fill();
  ctx.strokeStyle = '#ffd97a'; ctx.lineWidth = 3; ctx.stroke();
  text(ctx, '⚔  DEFEND THE DOCK', VIEW.w / 2, 558, 24, '#fff6dd', 'center');
  text(ctx, 'Click or press Enter · H for help', VIEW.w / 2, 622, 16, '#9fb6cc', 'center', 'normal');
}

function drawHelp(ctx) {
  ctx.fillStyle = 'rgba(16,22,38,0.62)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  panelBox(ctx, 240, 86, 800, 628, 'rgba(22,28,46,0.97)');
  text(ctx, 'HOW TO DEFEND A SKY-DOCK', VIEW.w / 2, 130, 34, '#ffd97a', 'center');
  const rows = [
    ['Goal', 'Clear both boarding parties. Lose every warden and the dock falls.'],
    ['Your turn', 'Each warden moves once (blue tiles) and acts once: Attack, Ability or Wait.'],
    ['Preview', 'Hover a ringed raider to see hit %, damage and why a shot might miss.'],
    ['Cover', 'Sail shade −25% and cargo-adjacent −20% against ranged shots.'],
    ['Crane', 'High ground: +1 range and +10% to hit. Fight for the platforms.'],
    ['Vent', 'Ending a move on an updraft vent shoves that unit one tile east.'],
    ['Knockback', 'Cyclone, Reel In and brute mauls slam units into cargo (+4) or sky (+6).'],
    ['Abilities', 'Reel In pulls, Bulwark taunts + shields, Cyclone blasts, Patch Up heals,'],
    ['', 'Flourish rewards flanking. Cooldowns tick down each round.'],
    ['Keys', 'Arrows/WASD cursor · Enter confirm · Tab next warden · E end turn · Esc cancel'],
  ];
  rows.forEach(([head, body], i) => {
    const y = 182 + i * 42;
    text(ctx, head, 300, y, 19, '#ffd97a');
    text(ctx, body, 452, y, 18, '#e8eef6', 'left', 'normal');
  });
  text(ctx, 'Press H or Esc to return to the dock', VIEW.w / 2, 668, 17, '#9fb6cc', 'center', 'italic');
}

function drawEnd(ctx, state) {
  const won = state.outcome === 'won';
  ctx.fillStyle = won ? 'rgba(30,40,20,0.5)' : 'rgba(40,16,16,0.55)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  panelBox(ctx, 300, 190, 680, 400, 'rgba(22,28,46,0.96)');
  text(ctx, won ? '🏆 THE DOCKS HOLD!' : '🌩 THE DOCK FALLS', VIEW.w / 2, 268, 52, won ? '#ffd97a' : '#ff9a8a', 'center');
  const survivors = living(state, 'warden');
  const lines = won
    ? ['Captain Rook retreats into the storm, swearing revenge.',
       `${survivors.length} of 5 wardens still standing after ${state.turn} turns.`,
       'The caravan sails on above the cloud sea.']
    : ['The storm-raiders seize the mooring lines.',
       `The wardens held for ${state.turn} turns. The clouds keep the rest.`,
       'Re-rig the sails and try a different plan.'];
  lines.forEach((line, i) => text(ctx, line, VIEW.w / 2, 336 + i * 36, 20, '#e8eef6', 'center', 'normal'));
  roundRect(ctx, VIEW.w / 2 - 140, 470, 280, 54, 12);
  ctx.fillStyle = '#8a4a2e'; ctx.fill();
  ctx.strokeStyle = '#ffd97a'; ctx.lineWidth = 3; ctx.stroke();
  text(ctx, won ? '↻  SAIL AGAIN' : '↻  TRY AGAIN', VIEW.w / 2, 498, 23, '#fff6dd', 'center');
  text(ctx, 'Click or press Enter', VIEW.w / 2, 552, 16, '#9fb6cc', 'center', 'normal');
}

// Full frame. `t` is seconds for idle animation (clouds, pulses, steam).
export function draw(ctx, state, t) {
  ctx.save();
  if (state.shake > 0) {
    const s = state.shake * 9;
    ctx.translate(Math.sin(t * 70) * s, Math.cos(t * 63) * s * 0.7);
  }
  drawSky(ctx, t);
  // Dock shadow cast onto the cloud sea.
  ctx.fillStyle = 'rgba(40,50,80,0.25)';
  roundRect(ctx, BOARD.x + 14, BOARD.y + 22, BOARD.w, BOARD.h, 18); ctx.fill();
  for (let y = 0; y < BOARD_H; y++) for (let x = 0; x < BOARD_W; x++) drawTile(ctx, state, x, y, t);
  drawOverlays(ctx, state, t);
  drawUnits(ctx, state, t);
  drawCursor(ctx, state, t);
  drawFx(ctx, state);
  drawBoardFrame(ctx, state);
  drawRibbon(ctx, state, t);
  drawPanel(ctx, state, t);
  ctx.restore();
  drawOverlay(ctx, state, t);
}
