// render.js — draws Ember Banner Tactics: the board, terrain, range overlays, units,
// the side HUD (selected unit, combat forecast, turn order, battle log), the phase
// banner and the win/lose screens. Drawing only: state in, pixels out.

import { COLS, ROWS, terrainAt, terrainCharAt, isPassable } from './terrain.js';
import { TILE, BOARD_X, BOARD_Y, HUD_X, WAIT_BUTTON, END_BUTTON, RESTART_BUTTON, HELP_BUTTON } from './layout.js';
import { tilesInAttackRange, targetsInRange, healTargetsInRange, enemyDangerTiles, manhattan } from './pathfinding.js';
import { unitAt } from './units.js';
import { currentForecast } from './game.js';

function tileRect(x, y, inset) {
  return [BOARD_X + x * TILE + inset, BOARD_Y + y * TILE + inset, TILE - inset * 2, TILE - inset * 2];
}

const INK = '#f2ead8';
const DIM = '#9aa3b8';

export function drawGame(ctx, state, now) {
  ctx.clearRect(0, 0, 1024, 640);
  ctx.fillStyle = '#171a26';
  ctx.fillRect(0, 0, 1024, 640);
  drawHeader(ctx, state);
  drawBoard(ctx, state);
  drawOverlays(ctx, state);
  drawUnits(ctx, state, now);
  drawBannerFlags(ctx, state);
  drawFloaters(ctx, state, now);
  drawCursor(ctx, state);
  drawHud(ctx, state);
  drawFooter(ctx, state);
  if (state.helpOpen) drawHelp(ctx, state);
  if (state.phase === 'won' || state.phase === 'lost') drawEndScreen(ctx, state);
}

function drawHeader(ctx, state) {
  ctx.fillStyle = '#222739';
  ctx.fillRect(0, 0, 1024, 52);
  ctx.fillStyle = '#e8b34b';
  ctx.font = 'bold 24px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('EMBER BANNER TACTICS', 16, 35);
  ctx.fillStyle = INK;
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const phaseText = state.phase === 'player' ? 'DAWNWATCH PHASE' : state.phase === 'enemy' ? 'ASHEN HORDE PHASE' : state.phase.toUpperCase();
  // Phase notices live in the header band, never across the board: while a
  // banner is fresh it takes the centre of the header, then the standing
  // turn/phase line returns.
  if (state.banner && performance.now() < state.banner.until && state.phase !== 'won' && state.phase !== 'lost') {
    ctx.fillStyle = state.phase === 'enemy' ? '#ff9a86' : '#ffd34d';
    ctx.fillText(state.banner.text, 512, 34);
    ctx.fillStyle = INK;
  } else {
    ctx.fillText(`TURN ${state.turn} — ${phaseText}`, 512, 34);
  }
  ctx.textAlign = 'right';
  ctx.fillStyle = DIM;
  ctx.font = '14px system-ui, sans-serif';
  const alive = (side) => state.units.filter((u) => u.alive && u.side === side).length;
  ctx.fillText(`Dawnwatch ${alive('player')}  ·  Horde ${alive('enemy')}`, 1008, 34);
  ctx.textAlign = 'left';
}

function drawBoard(ctx, state) {
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const t = terrainAt(x, y);
      const px = BOARD_X + x * TILE, py = BOARD_Y + y * TILE;
      ctx.fillStyle = t.color;
      ctx.fillRect(px, py, TILE, TILE);
      if ((x + y) % 2 === 0) { ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fillRect(px, py, TILE, TILE); }
      drawTerrainDetail(ctx, terrainCharAt(x, y), px, py);
      drawTerrainCornerMark(ctx, terrainCharAt(x, y), px, py);
      ctx.strokeStyle = 'rgba(20,24,18,0.35)';
      ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
    }
  }
  ctx.strokeStyle = '#0e1017';
  ctx.lineWidth = 3;
  ctx.strokeRect(BOARD_X, BOARD_Y, COLS * TILE, ROWS * TILE);
  ctx.lineWidth = 1;
}

function drawTerrainDetail(ctx, ch, px, py) {
  ctx.save();
  if (ch === 'f') {
    ctx.fillStyle = '#2c5a38';
    for (const [ox, oy] of [[12, 34], [32, 22], [46, 40]]) {
      ctx.beginPath();
      ctx.moveTo(px + ox, py + oy - 18);
      ctx.lineTo(px + ox - 9, py + oy + 8);
      ctx.lineTo(px + ox + 9, py + oy + 8);
      ctx.closePath(); ctx.fill();
    }
  } else if (ch === 'h') {
    ctx.strokeStyle = 'rgba(80,62,30,0.8)';
    ctx.lineWidth = 3;
    for (const oy of [22, 36]) {
      ctx.beginPath();
      ctx.moveTo(px + 16, py + oy + 8);
      ctx.lineTo(px + 30, py + oy - 6);
      ctx.lineTo(px + 44, py + oy + 8);
      ctx.stroke();
    }
    ctx.lineWidth = 1;
  } else if (ch === 'w') {
    ctx.strokeStyle = 'rgba(220,240,255,0.55)';
    ctx.lineWidth = 2;
    for (const oy of [18, 34, 48]) {
      ctx.beginPath();
      ctx.moveTo(px + 8, py + oy);
      ctx.quadraticCurveTo(px + 22, py + oy - 6, px + 36, py + oy);
      ctx.quadraticCurveTo(px + 48, py + oy + 5, px + 56, py + oy);
      ctx.stroke();
    }
    ctx.lineWidth = 1;
  } else if (ch === '#') {
    ctx.fillStyle = '#57545e';
    ctx.fillRect(px + 10, py + 26, 18, 24);
    ctx.fillRect(px + 34, py + 16, 14, 34);
    ctx.fillStyle = '#45424c';
    ctx.fillRect(px + 14, py + 32, 6, 8);
  } else if (ch === 'r') {
    ctx.fillStyle = 'rgba(120,90,40,0.35)';
    ctx.fillRect(px + 26, py, 3, TILE);
    ctx.fillRect(px, py + 28, TILE, 3);
  }
  ctx.restore();
}

// A small terrain glyph in the tile's top-left corner, in addition to the art
// behind the unit: the corner stays visible when a unit stands on the tile, so
// a forest or hill under a unit is never mistaken for plain ground. A triangle
// for forest, a double chevron for hill, in a lighter tone than the ground.
function drawTerrainCornerMark(ctx, ch, px, py) {
  if (ch === 'f') {
    ctx.fillStyle = 'rgba(140,220,150,0.85)';
    ctx.beginPath();
    ctx.moveTo(px + 6, py + 2);
    ctx.lineTo(px + 2, py + 10);
    ctx.lineTo(px + 10, py + 10);
    ctx.closePath();
    ctx.fill();
  } else if (ch === 'h') {
    ctx.strokeStyle = 'rgba(240,215,150,0.9)';
    ctx.lineWidth = 2;
    for (const oy of [4, 8]) {
      ctx.beginPath();
      ctx.moveTo(px + 2, py + oy + 4);
      ctx.lineTo(px + 6, py + oy);
      ctx.lineTo(px + 10, py + oy + 4);
      ctx.stroke();
    }
    ctx.lineWidth = 1;
  }
}

// The gold banner marker: while a Banner Link forecast is on screen, a small
// gold flag stands at the midpoint of the edge the supporter and the target
// share — the board itself shows why the damage is higher. When the shared
// edge is the target's bottom edge, the flag shifts along it so it never sits
// on the target's HP strip.
function drawBannerFlags(ctx, state) {
  if (state.phase !== 'player' || !state.selected) return;
  const view = currentForecast(state);
  if (!view || view.kind !== 'attack' || !(view.linkBonus > 0)) return;
  const target = unitAt(state.units, state.cursor.x, state.cursor.y);
  if (!target) return;
  for (const id of view.supporterIds || []) {
    const s = state.units.find((u) => u.id === id);
    if (!s || !s.alive) continue;
    const dx = target.x - s.x, dy = target.y - s.y;
    let fx = BOARD_X + Math.max(s.x, target.x) * TILE;
    let fy = BOARD_Y + Math.max(s.y, target.y) * TILE;
    if (dx !== 0) { fy = BOARD_Y + s.y * TILE + TILE / 2; }
    if (dy !== 0) { fx = BOARD_X + s.x * TILE + TILE / 2; }
    if (dy > 0 && s.y < target.y) { /* shared edge is the target's top: fine as is */ }
    if (dy < 0) { fx += 16; fy -= 2; } // supporter below: shared edge is the HP-strip edge
    ctx.strokeStyle = '#ffd34d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(fx, fy - 7); ctx.lineTo(fx, fy + 7);
    ctx.stroke();
    ctx.fillStyle = '#ffd34d';
    ctx.beginPath();
    ctx.moveTo(fx, fy - 7); ctx.lineTo(fx + 8, fy - 4); ctx.lineTo(fx, fy - 1);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 1;
  }
}

// The danger zone is recomputed only when the board actually changes: its cache
// key is every unit's side, position and living state, so a still board costs one
// string build per frame instead of six fresh Dijkstra walks.
let dangerCache = { sig: '', tiles: null };
function dangerTilesFor(state) {
  const sig = state.units.map((u) => `${u.side}:${u.x},${u.y}:${u.alive ? 1 : 0}`).join('|');
  if (dangerCache.sig !== sig) dangerCache = { sig, tiles: enemyDangerTiles(state.units) };
  return dangerCache.tiles;
}

function drawOverlays(ctx, state) {
  const sel = state.selected;
  if (state.phase !== 'player') return;
  if (!sel) {
    // No unit selected: wash every tile the Horde can hit next phase in red, so
    // the opening board — and every moment between actions — already shows where
    // it is safe to stand. Selecting a unit swaps this for its own ranges.
    drawDangerZone(ctx, state);
    return;
  }
  if (state.mode === 'move' && state.moveTiles) {
    // Where the unit can end its move: a thin blue wash with an inner blue edge,
    // light enough that the terrain underneath still reads. The unit's own tile
    // is not painted as a destination — it is already standing there.
    for (const k of state.moveTiles.keys()) {
      const [x, y] = k.split(',').map(Number);
      if (x === sel.x && y === sel.y) continue;
      const [rx, ry, rw, rh] = tileRect(x, y, 1);
      ctx.fillStyle = 'rgba(70,140,255,0.14)';
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeStyle = 'rgba(110,175,255,0.75)';
      ctx.lineWidth = 2;
      const [ix, iy, iw, ih] = tileRect(x, y, 5);
      ctx.strokeRect(ix, iy, iw, ih);
    }
    ctx.lineWidth = 1;
    // Attack reach from where the unit stands now: an outline only, never a
    // fill, so the board stays readable through it.
    drawReachOutline(ctx, sel, 'rgba(255,110,80,0.9)');
  }
  if (state.mode === 'act') {
    // The move wash is gone; the reach is re-read from the new position, and
    // the legal targets carry the marks instead of a solid fill.
    drawReachOutline(ctx, sel, 'rgba(255,110,80,0.5)');
    for (const foe of targetsInRange(sel, state.units)) {
      drawTargetCorners(ctx, state, foe.x, foe.y, '#ff5a3c');
    }
    for (const ally of healTargetsInRange(sel, state.units)) {
      drawTargetCorners(ctx, state, ally.x, ally.y, '#5ad06a');
      const cx = BOARD_X + ally.x * TILE + TILE / 2, cy = BOARD_Y + ally.y * TILE + TILE / 2;
      ctx.strokeStyle = '#5ad06a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx - 7, cy); ctx.lineTo(cx + 7, cy);
      ctx.moveTo(cx, cy - 7); ctx.lineTo(cx, cy + 7);
      ctx.stroke();
      ctx.lineWidth = 1;
    }
  }
}

// The Horde's danger zone, drawn as one shape: a faint red-orange wash over the
// passable tiles only (rivers and ruins are never stood on, so they are never
// promised as dangerous), a dashed line where the zone ends, and short teeth on
// the boundary pointing inward, so the edge reads even where the wash is faint.
function drawDangerZone(ctx, state) {
  const danger = dangerTilesFor(state);
  const passable = new Set([...danger].filter((k) => {
    const [x, y] = k.split(',').map(Number);
    return isPassable(x, y);
  }));
  ctx.fillStyle = 'rgba(255,80,50,0.09)';
  for (const k of passable) {
    const [x, y] = k.split(',').map(Number);
    ctx.fillRect(BOARD_X + x * TILE + 1, BOARD_Y + y * TILE + 1, TILE - 2, TILE - 2);
  }
  ctx.strokeStyle = 'rgba(255,90,60,0.85)';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  for (const k of passable) {
    const [x, y] = k.split(',').map(Number);
    const px = BOARD_X + x * TILE, py = BOARD_Y + y * TILE;
    if (!passable.has(`${x},${y - 1}`)) { ctx.moveTo(px, py + 1); ctx.lineTo(px + TILE, py + 1); }
    if (!passable.has(`${x},${y + 1}`)) { ctx.moveTo(px, py + TILE - 1); ctx.lineTo(px + TILE, py + TILE - 1); }
    if (!passable.has(`${x - 1},${y}`)) { ctx.moveTo(px + 1, py); ctx.lineTo(px + 1, py + TILE); }
    if (!passable.has(`${x + 1},${y}`)) { ctx.moveTo(px + TILE - 1, py); ctx.lineTo(px + TILE - 1, py + TILE); }
  }
  ctx.stroke();
  ctx.setLineDash([]);
  // Teeth: a short tick at the middle of each boundary edge, pointing inward.
  ctx.beginPath();
  for (const k of passable) {
    const [x, y] = k.split(',').map(Number);
    const px = BOARD_X + x * TILE, py = BOARD_Y + y * TILE, mid = TILE / 2;
    if (!passable.has(`${x},${y - 1}`)) { ctx.moveTo(px + mid, py + 1); ctx.lineTo(px + mid, py + 7); }
    if (!passable.has(`${x},${y + 1}`)) { ctx.moveTo(px + mid, py + TILE - 1); ctx.lineTo(px + mid, py + TILE - 7); }
    if (!passable.has(`${x - 1},${y}`)) { ctx.moveTo(px + 1, py + mid); ctx.lineTo(px + 7, py + mid); }
    if (!passable.has(`${x + 1},${y}`)) { ctx.moveTo(px + TILE - 1, py + mid); ctx.lineTo(px + TILE - 7, py + mid); }
  }
  ctx.stroke();
  ctx.lineWidth = 1;
}

function drawReachOutline(ctx, unit, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  for (const t of tilesInAttackRange(unit, unit.x, unit.y)) {
    const [rx, ry, rw, rh] = tileRect(t.x, t.y, 3);
    ctx.strokeRect(rx, ry, rw, rh);
  }
  ctx.lineWidth = 1;
}

// Thick cut corners on a legal target. No solid fill: the unit inside stays
// fully visible. When the cursor shares the tile, the mark steps further in so
// the white cursor corners keep the outside.
function drawTargetCorners(ctx, state, x, y, color) {
  const inset = state.cursor.x === x && state.cursor.y === y ? 9 : 3;
  const px = BOARD_X + x * TILE + inset, py = BOARD_Y + y * TILE + inset;
  const size = TILE - inset * 2, L = 13;
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  for (const [ox, oy, dx, dy] of [[0, 0, 1, 1], [size, 0, -1, 1], [0, size, 1, -1], [size, size, -1, -1]]) {
    ctx.beginPath();
    ctx.moveTo(px + ox + dx * L, py + oy);
    ctx.lineTo(px + ox, py + oy);
    ctx.lineTo(px + ox, py + oy + dy * L);
    ctx.stroke();
  }
  ctx.lineWidth = 1;
}

// Unit silhouettes: one filled shape per role, drawn in tile-local coordinates
// inside x 8..52, y 5..43, so the shape itself — not a letter on a round token —
// identifies the unit, even shrunk to screenshot size. The round token and its
// emblem are gone; the letter mark survives only as a small auxiliary in the
// tile's top-right corner. Each builder leaves its path current for fill/stroke.
const SILHOUETTES = {
  // Avel — a two-pronged banner on a pole with a cape falling from it: the
  // supporter whose acted position switches Banner Link on.
  banner(ctx) {
    ctx.beginPath();
    ctx.moveTo(24, 10); ctx.lineTo(50, 14); ctx.lineTo(40, 20); ctx.lineTo(50, 25); ctx.lineTo(24, 27);
    ctx.closePath();
    ctx.moveTo(24, 27); ctx.lineTo(13, 43); ctx.lineTo(31, 43);
    ctx.closePath();
    ctx.moveTo(21, 8); ctx.lineTo(27, 8); ctx.lineTo(27, 43); ctx.lineTo(21, 43);
    ctx.closePath();
  },
  // Bram — a wide shield: flat top, point at the bottom, a spike on top.
  shield(ctx) {
    ctx.beginPath();
    ctx.moveTo(26, 10); ctx.lineTo(30, 3); ctx.lineTo(34, 10);
    ctx.closePath();
    ctx.moveTo(10, 10); ctx.lineTo(50, 10); ctx.lineTo(50, 25);
    ctx.quadraticCurveTo(50, 36, 30, 44);
    ctx.quadraticCurveTo(10, 36, 10, 25);
    ctx.closePath();
  },
  // Sella — a thick crescent opening to the right, with a small hood point.
  crescent(ctx) {
    ctx.beginPath();
    ctx.moveTo(36.5, 38.7);
    ctx.arc(28, 24, 17, Math.PI / 3, (Math.PI * 5) / 3);
    ctx.arc(38, 24, 13.4, (Math.PI * 264) / 180, (Math.PI * 96) / 180, true);
    ctx.closePath();
    ctx.moveTo(10, 8); ctx.lineTo(19, 13); ctx.lineTo(9, 17);
    ctx.closePath();
  },
  // Miren — a flame with three tips, the centre one tallest.
  flame(ctx) {
    polygon(ctx, [[14, 42], [16, 22], [19, 13], [24, 23], [30, 6], [36, 23], [41, 13], [44, 22], [46, 42], [30, 37]]);
  },
  // Pip — a big cross: the healer reads as a healer before any text.
  cross(ctx) {
    polygon(ctx, [[24, 6], [36, 6], [36, 18], [52, 18], [52, 30], [36, 30], [36, 42], [24, 42], [24, 30], [8, 30], [8, 18], [24, 18]]);
  },
  // Ash Hound — a low, wide body: two ears, a snout, a notch in the back.
  hound(ctx) {
    polygon(ctx, [[10, 32], [12, 19], [15, 10], [20, 18], [27, 15], [35, 10], [39, 18], [46, 21], [53, 27], [53, 33], [45, 41], [13, 41]]);
  },
  // Ash Raider — two high horns and a deep V between them, tapering to the waist.
  horns(ctx) {
    polygon(ctx, [[8, 6], [17, 22], [30, 31], [43, 22], [52, 6], [48, 27], [37, 43], [23, 43], [12, 27]]);
  },
  // Ash Hexer — a tall kite, hollow inside, with a long point below.
  kite(ctx) {
    polygon(ctx, [[30, 5], [48, 18], [33, 28], [30, 44], [27, 28], [12, 18]]);
  },
  // Ash Brute — the widest shape: stepped shoulders, a short head, a flat hem.
  brute(ctx) {
    polygon(ctx, [[6, 20], [20, 20], [22, 11], [38, 11], [40, 20], [54, 20], [50, 43], [10, 43]]);
  },
};

function polygon(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (const [x, y] of pts.slice(1)) ctx.lineTo(x, y);
  ctx.closePath();
}

function silhouetteFor(role) {
  if (role.includes('Blade')) return SILHOUETTES.banner;
  if (role.includes('Spear')) return SILHOUETTES.shield;
  if (role.includes('Archer')) return SILHOUETTES.crescent;
  if (role.includes('Mage')) return SILHOUETTES.flame;
  if (role.includes('Healer')) return SILHOUETTES.cross;
  if (role.includes('Hound')) return SILHOUETTES.hound;
  if (role.includes('Raider')) return SILHOUETTES.horns;
  if (role.includes('Hexer')) return SILHOUETTES.kite;
  return SILHOUETTES.brute;
}

function drawUnits(ctx, state, now) {
  for (const u of state.units) {
    if (!u.alive) continue;
    const px = BOARD_X + u.x * TILE, py = BOARD_Y + u.y * TILE;
    const spent = u.side === 'player' && state.phase === 'player' && u.acted;
    const shape = silhouetteFor(u.role);
    ctx.save();
    ctx.translate(px, py);
    shape(ctx);
    ctx.fillStyle = u.color;
    ctx.fill();
    // Faction edge, thick enough to survive shrinking: pale blue for the
    // Banner, vermillion for the Horde.
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = u.side === 'player' ? '#bcd8ff' : '#ff6a4d';
    ctx.stroke();
    if (u.role.includes('Hexer')) {
      // The Hexer's kite is hollow: a dark inner kite shows through the fill.
      polygon(ctx, [[30, 13], [40, 20], [31, 26], [30, 36], [29, 26], [20, 20]]);
      ctx.fillStyle = 'rgba(12,10,20,0.6)';
      ctx.fill();
    }
    if (u.role.includes('Healer')) {
      ctx.beginPath();
      ctx.arc(30, 24, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = '#5a3200';
      ctx.fill();
    }
    // Side mark: a small notch cut into the left edge for the Banner, a small
    // protrusion on the right edge for the Horde.
    ctx.beginPath();
    if (u.side === 'player') {
      ctx.moveTo(3, 19); ctx.lineTo(11, 24); ctx.lineTo(3, 29);
      ctx.closePath();
      ctx.fillStyle = 'rgba(10,14,24,0.55)';
    } else {
      ctx.moveTo(57, 19); ctx.lineTo(49, 24); ctx.lineTo(57, 29);
      ctx.closePath();
      ctx.fillStyle = u.color;
    }
    ctx.fill();
    if (spent) {
      // A spent unit keeps its silhouette but is dulled and stamped done, so
      // the eye skips it; its HP bar below stays at full strength.
      shape(ctx);
      ctx.fillStyle = 'rgba(22,24,34,0.5)';
      ctx.fill();
      ctx.strokeStyle = '#e8e8e8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(43, 9); ctx.lineTo(47, 13); ctx.lineTo(54, 4);
      ctx.stroke();
    }
    ctx.restore();
    ctx.lineWidth = 1;
    // Letter mark, auxiliary now: small, in the tile's top-right corner.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = 'bold 9px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(u.mark, px + TILE - 3, py + 10);
    ctx.textAlign = 'left';
    // HP bar on a black strip at the tile's foot (local y 46..58): a thin gauge
    // band at the top of the strip, and the numbers below it on the black,
    // large enough to read at screenshot size.
    const w = 46, frac = Math.max(0, u.hp / u.maxHp);
    ctx.fillStyle = '#000';
    ctx.fillRect(px + 7, py + TILE - 14, w, 12);
    ctx.fillStyle = frac > 0.5 ? '#6fe06f' : frac > 0.25 ? '#e8b34b' : '#e05a4b';
    ctx.fillRect(px + 7, py + TILE - 14, w * frac, 4);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${u.hp}/${u.maxHp}`, px + TILE / 2, py + TILE - 2.5);
    ctx.textAlign = 'left';
    if (state.selected === u) {
      ctx.strokeStyle = '#ffd34d';
      ctx.lineWidth = 3;
      const pulse = 2 + Math.sin(now / 220) * 1.2;
      ctx.strokeRect(px + 2 - pulse / 2, py + 2 - pulse / 2, TILE - 4 + pulse, TILE - 4 + pulse);
      ctx.lineWidth = 1;
    }
  }
}

function drawFloaters(ctx, state, now) {
  state.floaters = state.floaters.filter((f) => now - f.born < 1100);
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const f of state.floaters) {
    const age = (now - f.born) / 1100;
    ctx.globalAlpha = 1 - age;
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, BOARD_X + f.x * TILE + TILE / 2, BOARD_Y + f.y * TILE + 16 - age * 22);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
}

function drawCursor(ctx, state) {
  if (state.phase === 'won' || state.phase === 'lost') return;
  const px = BOARD_X + state.cursor.x * TILE, py = BOARD_Y + state.cursor.y * TILE;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  const L = 13;
  for (const [ox, oy, dx, dy] of [[0, 0, 1, 1], [TILE, 0, -1, 1], [0, TILE, 1, -1], [TILE, TILE, -1, -1]]) {
    ctx.beginPath();
    ctx.moveTo(px + ox + dx * L, py + oy);
    ctx.lineTo(px + ox, py + oy);
    ctx.lineTo(px + ox, py + oy + dy * L);
    ctx.stroke();
  }
  ctx.lineWidth = 1;
}

function panel(ctx, x, y, w, h, title) {
  ctx.fillStyle = '#222739';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#3a415c';
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  if (title) {
    ctx.fillStyle = DIM;
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.fillText(title, x + 10, y + 16);
  }
}

function drawHud(ctx, state) {
  const x = HUD_X;
  drawSelectedPanel(ctx, state, x);
  drawForecastPanel(ctx, state, x);
  drawTurnOrder(ctx, state, x);
  drawButtons(ctx, state);
  drawLog(ctx, state, x);
}

function drawSelectedPanel(ctx, state, x) {
  panel(ctx, x, 64, 248, 116, 'SELECTED UNIT');
  const u = state.selected;
  ctx.fillStyle = INK;
  if (!u) {
    const hovered = state.units.find((v) => v.alive && v.x === state.cursor.x && v.y === state.cursor.y);
    if (hovered) { drawUnitStats(ctx, hovered, x); return; }
    // Nothing selected and the cursor is on empty ground: the objective, how to
    // start, and the terrain under the cursor.
    ctx.font = '13.5px system-ui, sans-serif';
    ctx.fillStyle = INK;
    ctx.fillText('Defeat all six foes. Keep at', x + 10, 96);
    ctx.fillText('least one ally alive.', x + 10, 114);
    ctx.fillStyle = DIM;
    ctx.fillText('Select a ready ally. Red dashes', x + 10, 136);
    ctx.fillText('show current threats.', x + 10, 154);
    const t = terrainAt(state.cursor.x, state.cursor.y);
    ctx.fillStyle = '#c9d2e4';
    ctx.fillText(`${t.name} · ${terrainNote(t)}`, x + 10, 174);
    return;
  }
  drawUnitStats(ctx, u, x);
}

// One short line on what the terrain under a unit (or the cursor) does.
function terrainNote(t) {
  if (t.name === 'Forest') return 'blocks 2 · hit −5';
  if (t.name === 'Hill') return '+1 ATK from here';
  if (t.name === 'River' || t.name === 'Ruins') return 'cannot enter';
  if (t.name === 'Road') return '1 move';
  return 'open ground';
}

function drawUnitStats(ctx, u, x) {
  ctx.fillStyle = u.color;
  ctx.fillRect(x + 10, 82, 14, 14);
  ctx.fillStyle = INK;
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText(`${u.name} · ${u.role}`, x + 32, 95);
  ctx.font = '13.5px system-ui, sans-serif';
  ctx.fillText(`HP ${u.hp}/${u.maxHp} · Move ${u.move}`, x + 10, 113);
  ctx.fillText(`ATK ${u.attack} · DEF ${u.defense}`, x + 10, 130);
  const range = u.rangeMin === u.rangeMax ? `${u.rangeMax}` : `${u.rangeMin}–${u.rangeMax}`;
  ctx.fillText(`Range ${range} · Hit ${u.hit}%${u.magic ? ' · Magic' : ''}${u.healPower ? ` · Heal ${u.healPower}` : ''}`, x + 10, 147);
  // The one context line this unit needs: what its role in the link is, or how
  // the healing works. Wording is the help panel's, kept short enough to fit.
  ctx.font = '11.5px system-ui, sans-serif';
  ctx.fillStyle = '#ffd34d';
  const hint = u.link === 'supporter'
    ? 'Act beside a foe to set up Banner Link.'
    : u.link === 'receiver'
      ? 'After Avel or Bram acts, hit foes next to them for +2.'
      : u.healPower
        ? 'Pip heals another ally up to 10 HP at range 1–2.'
        : '';
  if (hint) wrapText(ctx, hint, x + 10, 163, 228, 12);
}

function drawForecastPanel(ctx, state, x) {
  panel(ctx, x, 188, 248, 122, 'COMBAT FORECAST');
  const fc = currentForecast(state);
  if (!fc) {
    // No legal target under the cursor: say why, or what the next legal step
    // is — never leave a stale damage number on screen.
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillStyle = DIM;
    const hint = forecastHint(state);
    if (hint) {
      ctx.fillStyle = '#ffd34d';
      ctx.fillText(hint, x + 10, 232);
      ctx.fillStyle = DIM;
      ctx.fillText('Move the cursor onto a marked', x + 10, 258);
      ctx.fillText('target to preview the strike.', x + 10, 278);
    } else {
      ctx.fillText('Hover or move the cursor onto', x + 10, 232);
      ctx.fillText('a foe to preview the strike:', x + 10, 254);
      ctx.fillText('damage, hit chance, terrain.', x + 10, 276);
    }
    return;
  }
  ctx.fillStyle = INK;
  if (fc.kind === 'heal') {
    const ally = unitAt(state.units, state.cursor.x, state.cursor.y);
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(`${fc.healerName} → ${fc.allyName}`, x + 10, 226);
    ctx.fillStyle = '#7de08a';
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillText(`+${fc.amount} HP · ${ally.hp} → ${ally.hp + fc.amount}`, x + 10, 254);
    return;
  }
  // The forecast in its fixed shape: who strikes whom, the totals large, then
  // the breakdown — the base already includes terrain and hill, and the Banner
  // Link addition stands apart from it, named after the supporter who set it up.
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText(`${fc.attackerName} → ${fc.defenderName}`, x + 10, 226);
  ctx.fillStyle = fc.lethal ? '#ff8a75' : '#ffd34d';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillText(`${fc.damage} DMG   ${fc.hitChance}% HIT`, x + 10, 254);
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillStyle = '#c9d2e4';
  let breakdown = '';
  if (fc.linkBonus > 0) breakdown = `${fc.baseDamage} + ${fc.linkBonus} Banner · ${fc.supporterNames.join(' & ')}`;
  else if (fc.hitModifier < 0) breakdown = `Physical hit ${state.selected.hit}% → ${fc.hitChance}% in forest`;
  else if (state.selected.magic) breakdown = 'Magic · terrain protection ignored';
  else if (fc.hillBonus > 0) breakdown = `Hill +${fc.hillBonus} ATK included`;
  if (breakdown) ctx.fillText(breakdown, x + 10, 278);
  const shield = fc.terrainShield > 0 ? ` −${fc.terrainShield}` : '';
  const target = unitAt(state.units, state.cursor.x, state.cursor.y);
  ctx.fillText(`${fc.terrainName}${shield} · HP ${target.hp} → ${fc.hpAfterHit}`, x + 10, 298);
  if (fc.lethal) {
    ctx.fillStyle = '#ff8a75';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText('LETHAL ON HIT', x + 150, 226);
  }
}

// Why the cursor's tile is not a legal target right now, in the design's short
// forms. Range only — damage and hit are never recomputed here.
function forecastHint(state) {
  const sel = state.selected;
  if (!sel || state.phase !== 'player') return '';
  const target = unitAt(state.units, state.cursor.x, state.cursor.y);
  if (!target || target === sel) return '';
  const dist = manhattan(sel.x, sel.y, target.x, target.y);
  if (target.side === 'enemy') {
    if (dist < sel.rangeMin) return `Too close · Range ${sel.rangeMin}–${sel.rangeMax}`;
    if (dist > sel.rangeMax) return 'Out of range';
  }
  if (target.side === 'player' && sel.healPower) {
    if (target.hp >= target.maxHp) return 'Already at full HP';
    if (dist < 1 || dist > 2) return 'Out of range';
  }
  return '';
}

function drawTurnOrder(ctx, state, x) {
  panel(ctx, x, 318, 248, 142, 'TURN ORDER');
  // All eleven units, two columns: the Dawnwatch on the left in free order,
  // the Horde on the right in the order it will act. Short state words and a
  // highlight on the current row — nobody is ever missing from the list.
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillStyle = DIM;
  ctx.fillText('You · any order', x + 10, 356);
  ctx.fillText('Horde · in order', x + 128, 356);
  ctx.font = '12.5px system-ui, sans-serif';
  const players = state.units.filter((u) => u.side === 'player');
  const enemies = state.units.filter((u) => u.side === 'enemy');
  const nextEnemy = enemies.find((u) => u.alive && !u.acted);
  const drawRow = (u, colX, y, stateWord, current) => {
    if (current) {
      ctx.fillStyle = 'rgba(255,211,77,0.16)';
      ctx.fillRect(colX - 4, y - 12, 118, 16);
    }
    ctx.fillStyle = !u.alive ? '#8a5a5a' : stateWord === 'done' ? DIM : INK;
    ctx.fillText(`${u.name} · ${stateWord}`, colX, y);
  };
  players.forEach((u, i) => {
    const word = !u.alive ? 'out' : u.acted ? 'done' : 'ready';
    drawRow(u, x + 10, 378 + i * 16, word, state.selected === u);
  });
  enemies.forEach((u, i) => {
    const word = !u.alive ? 'out'
      : state.phase === 'enemy' ? (u.acted ? 'done' : u === nextEnemy ? 'next' : 'wait')
        : 'wait';
    drawRow(u, x + 128, 378 + i * 16, word, state.phase === 'enemy' && u === nextEnemy);
  });
}

function drawButton(ctx, r, enabled, primary) {
  ctx.fillStyle = enabled ? (primary ? '#3f7fd1' : '#39415e') : '#2a2f45';
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.strokeStyle = '#59638a';
  ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
  ctx.fillStyle = enabled ? '#fff' : DIM;
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(r.label, r.x + r.w / 2, r.y + 26);
  ctx.textAlign = 'left';
}

function drawButtons(ctx, state) {
  // The Wait button's enabling matches the Q key exactly: a selected unit in
  // the player phase, before or after its move.
  drawButton(ctx, WAIT_BUTTON, !!(state.selected && state.phase === 'player' && !state.busy), false);
  drawButton(ctx, END_BUTTON, state.phase === 'player' && !state.busy, true);
}

function drawLog(ctx, state, x) {
  panel(ctx, x, 518, 248, 106, 'BATTLE LOG');
  ctx.font = '12.5px system-ui, sans-serif';
  ctx.fillStyle = '#c9d2e4';
  // The newest result is always on screen: choose entries from the newest
  // backwards until the panel is full, then draw that selection in time order.
  const capacity = 5;
  const chosen = [];
  let usedLines = 0;
  for (let i = state.log.length - 1; i >= 0; i--) {
    const n = wrapLines(ctx, state.log[i], 228).length;
    if (usedLines + n > capacity && chosen.length > 0) break;
    chosen.unshift(state.log[i]);
    usedLines += n;
  }
  let y = 552;
  for (const line of chosen) {
    y += wrapText(ctx, line, x + 10, y, 228, 15) * 15;
  }
}

// How many display lines a string takes at the current font and width.
function wrapLines(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = word; } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '';
  let count = 0;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, y + count * lineHeight);
      count++;
      line = word;
    } else line = test;
  }
  ctx.fillText(line, x, y + count * lineHeight);
  return count + 1;
}

// The footer strip under the board (y 604-640, board width only): one line of
// context for the state the player is in, and the Help button at its right end.
function drawFooter(ctx, state) {
  ctx.fillStyle = '#1b1f2e';
  ctx.fillRect(16, 604, 720, 36);
  ctx.font = '13.5px system-ui, sans-serif';
  ctx.fillStyle = DIM;
  let text;
  if (state.phase === 'enemy') text = 'The Horde acts. Watch the battle log.';
  else if (state.phase === 'won' || state.phase === 'lost') text = 'Press R or Play Again to restart.';
  else if (!state.selected) text = 'Defeat all 6 foes · Blue move · Red reach';
  else if (state.mode === 'move') text = 'Move on blue. Hover to preview. Click a target to act.';
  else text = 'Click a marked target — or press Q to wait.';
  // Terrain under the cursor appends its own note when it does something.
  if (state.phase === 'player') {
    const t = terrainAt(state.cursor.x, state.cursor.y);
    if (t.name === 'Forest') text += '   ·   Forest: physical hit −5 here';
    else if (t.name === 'Hill') text += '   ·   Hill: +1 ATK from here';
  }
  ctx.fillText(text, 16, 627);
  drawButton(ctx, HELP_BUTTON, state.phase === 'player' || state.helpOpen, false);
}

// The help panel: the full rules, in the player's own words — controls, terrain
// (forest hit rule included), Banner Link, winning and restarting. Drawn over
// the board; input.js stops board input while it is open.
function drawHelp(ctx, state) {
  ctx.fillStyle = 'rgba(8,10,16,0.72)';
  ctx.fillRect(0, 0, 1024, 640);
  const x = 132, y = 84, w = 760, h = 472;
  ctx.fillStyle = '#222739';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#59638a';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  ctx.lineWidth = 1;
  ctx.fillStyle = '#ffd34d';
  ctx.font = 'bold 22px Georgia, serif';
  ctx.fillText('HOW TO PLAY', x + 28, y + 40);
  ctx.font = '14.5px system-ui, sans-serif';
  ctx.fillStyle = INK;
  const sections = [
    ['Goal', [
      'Defeat all six foes. Keep at least one ally alive.',
      'Defeat all foes to win. Lose every ally and you lose. Press R after battle to play again.',
    ]],
    ['Turns & controls', [
      'Choose allies in any order. Move once, then attack, heal or wait. The Horde acts next.',
      'Arrows or WASD · Enter or Space · Esc undo · Tab next · Q wait · E end turn',
      'Click a Dawnwatch unit to select it. Move on blue. Hover to preview. Click a target to act.',
    ]],
    ['Terrain', [
      'Plain / Road · 1 move. Forest / Hill · 2 move, block 2 physical damage.',
      'Forest · −5 percentage points to physical hit chance. Hill · +1 ATK.',
      'Physical hit 90% → 85% in forest. Units, rivers and ruins block movement.',
      'Attacks use distance alone. Magic ignores terrain protection. Armor still counts.',
    ]],
    ['Banner Link', [
      'After Avel or Bram acts beside a foe, Sella and Miren deal 2 extra damage',
      'to that foe this turn. Act beside a foe to set up Banner Link.',
    ]],
    ['Healing', [
      'Pip heals another ally up to 10 HP at range 1–2.',
    ]],
  ];
  let ly = y + 74;
  for (const [title, lines] of sections) {
    ctx.fillStyle = '#e8b34b';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(title.toUpperCase(), x + 28, ly);
    ly += 18;
    ctx.fillStyle = INK;
    ctx.font = '14.5px system-ui, sans-serif';
    for (const line of lines) { ctx.fillText(line, x + 28, ly); ly += 19; }
    ly += 8;
  }
  ctx.fillStyle = DIM;
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('Press H or Esc — or the Help button — to close.', x + 28, y + h - 18);
}

function drawEndScreen(ctx, state) {
  ctx.fillStyle = 'rgba(8,10,16,0.78)';
  ctx.fillRect(0, 0, 1024, 640);
  const won = state.phase === 'won';
  ctx.fillStyle = won ? '#ffd34d' : '#ff8a75';
  ctx.font = 'bold 56px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(won ? 'VICTORY!' : 'DEFEAT', 512, 250);
  ctx.fillStyle = INK;
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText(won
    ? `The river road is held. The Horde broke in ${state.turn} turns.`
    : `The Dawnwatch has fallen on turn ${state.turn}. The road is lost.`, 512, 300);
  const survivors = state.units.filter((u) => u.alive && u.side === 'player').length;
  ctx.fillStyle = DIM;
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText(`Dawnwatch survivors: ${survivors} of 5`, 512, 336);
  drawButton(ctx, RESTART_BUTTON, true, true);
  ctx.textAlign = 'left';
}
