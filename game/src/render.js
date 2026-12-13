// render.js — draws Ember Banner Tactics: the board, terrain, range overlays, units,
// the side HUD (selected unit, combat forecast, turn order, battle log), the phase
// banner and the win/lose screens. Drawing only: state in, pixels out.

import { COLS, ROWS, terrainAt, terrainCharAt } from './terrain.js';
import { TILE, BOARD_X, BOARD_Y, HUD_X, WAIT_BUTTON, END_BUTTON, RESTART_BUTTON } from './layout.js';
import { tilesInAttackRange, targetsInRange, healTargetsInRange, enemyDangerTiles } from './pathfinding.js';
import { currentForecast } from './game.js';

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
  drawFloaters(ctx, state, now);
  drawCursor(ctx, state);
  drawHud(ctx, state);
  if (state.banner && now < state.banner.until && state.phase !== 'won' && state.phase !== 'lost') drawBanner(ctx, state);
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
  ctx.fillText(`TURN ${state.turn} — ${phaseText}`, 512, 34);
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
    ctx.fillStyle = 'rgba(255,64,40,0.20)';
    for (const k of dangerTilesFor(state)) {
      const [x, y] = k.split(',').map(Number);
      ctx.fillRect(BOARD_X + x * TILE + 1, BOARD_Y + y * TILE + 1, TILE - 2, TILE - 2);
    }
    ctx.strokeStyle = 'rgba(255,64,40,0.5)';
    ctx.lineWidth = 1;
    for (const k of dangerTilesFor(state)) {
      const [x, y] = k.split(',').map(Number);
      ctx.strokeRect(BOARD_X + x * TILE + 1.5, BOARD_Y + y * TILE + 1.5, TILE - 3, TILE - 3);
    }
    return;
  }
  if (state.mode === 'move' && state.moveTiles) {
    ctx.fillStyle = 'rgba(70,140,255,0.38)';
    for (const k of state.moveTiles.keys()) {
      const [x, y] = k.split(',').map(Number);
      ctx.fillRect(BOARD_X + x * TILE + 2, BOARD_Y + y * TILE + 2, TILE - 4, TILE - 4);
    }
    // Attack reach from where the unit stands now: a red outline ring of tiles.
    ctx.strokeStyle = 'rgba(255,90,70,0.75)';
    ctx.lineWidth = 2;
    for (const t of tilesInAttackRange(sel, sel.x, sel.y)) {
      ctx.strokeRect(BOARD_X + t.x * TILE + 3, BOARD_Y + t.y * TILE + 3, TILE - 6, TILE - 6);
    }
    ctx.lineWidth = 1;
  }
  if (state.mode === 'act') {
    for (const foe of targetsInRange(sel, state.units)) {
      ctx.fillStyle = 'rgba(255,70,50,0.45)';
      ctx.fillRect(BOARD_X + foe.x * TILE + 2, BOARD_Y + foe.y * TILE + 2, TILE - 4, TILE - 4);
    }
    for (const ally of healTargetsInRange(sel, state.units)) {
      ctx.fillStyle = 'rgba(70,230,120,0.4)';
      ctx.fillRect(BOARD_X + ally.x * TILE + 2, BOARD_Y + ally.y * TILE + 2, TILE - 4, TILE - 4);
    }
  }
}

function drawUnits(ctx, state, now) {
  for (const u of state.units) {
    if (!u.alive) continue;
    const px = BOARD_X + u.x * TILE, py = BOARD_Y + u.y * TILE;
    const cx = px + TILE / 2, cy = py + TILE / 2;
    const spent = u.side === 'player' && state.phase === 'player' && u.acted;
    ctx.save();
    if (spent) ctx.globalAlpha = 0.45;
    // Token body with a role emblem drawn on it.
    ctx.beginPath();
    ctx.arc(cx, cy - 2, 21, 0, Math.PI * 2);
    ctx.fillStyle = u.color;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = u.side === 'player' ? '#bcd8ff' : '#ffc4b8';
    ctx.stroke();
    ctx.lineWidth = 1;
    drawEmblem(ctx, u, cx, cy - 2);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(u.mark, cx, cy + 16);
    // HP bar with the numbers on it, always visible on every unit: a taller bar
    // at the tile's foot, the fill showing the fraction left and the exact
    // "hp/max" figures printed inside it in bold white on a dark backing.
    const w = 46, frac = Math.max(0, u.hp / u.maxHp);
    ctx.fillStyle = 'rgba(0,0,0,0.68)';
    ctx.fillRect(cx - w / 2, py + TILE - 14, w, 12);
    ctx.fillStyle = frac > 0.5 ? '#6fe06f' : frac > 0.25 ? '#e8b34b' : '#e05a4b';
    ctx.fillRect(cx - w / 2 + 1, py + TILE - 13, (w - 2) * frac, 10);
    ctx.font = 'bold 9px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.lineWidth = 3;
    ctx.strokeText(`${u.hp}/${u.maxHp}`, cx, py + TILE - 4);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${u.hp}/${u.maxHp}`, cx, py + TILE - 4);
    ctx.lineWidth = 1;
    ctx.restore();
    if (state.selected === u) {
      ctx.strokeStyle = '#ffd34d';
      ctx.lineWidth = 3;
      const pulse = 2 + Math.sin(now / 220) * 1.2;
      ctx.strokeRect(px + 2 - pulse / 2, py + 2 - pulse / 2, TILE - 4 + pulse, TILE - 4 + pulse);
      ctx.lineWidth = 1;
    }
    ctx.textAlign = 'left';
  }
}

function drawEmblem(ctx, u, cx, cy) {
  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = '#ffffff';
  ctx.lineWidth = 2.4;
  const role = u.role;
  if (role.includes('Blade')) { // sword
    ctx.beginPath(); ctx.moveTo(cx - 7, cy + 8); ctx.lineTo(cx + 8, cy - 9); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - 2, cy + 3); ctx.lineTo(cx + 4, cy + 9); ctx.stroke();
  } else if (role.includes('Spear')) { // spear and point
    ctx.beginPath(); ctx.moveTo(cx - 8, cy + 10); ctx.lineTo(cx + 7, cy - 8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 7, cy - 12); ctx.lineTo(cx + 11, cy - 4); ctx.lineTo(cx + 3, cy - 5); ctx.closePath(); ctx.fill();
  } else if (role.includes('Archer')) { // bow
    ctx.beginPath(); ctx.arc(cx, cy, 10, -1.1, 1.1); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 6, cy - 9); ctx.lineTo(cx + 6, cy + 9); ctx.stroke();
  } else if (role.includes('Mage') || role.includes('Hexer')) { // star
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 === 0 ? 10 : 4, a = (Math.PI / 4) * i - Math.PI / 2;
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath(); ctx.fill();
  } else if (role.includes('Healer')) { // cross
    ctx.fillRect(cx - 3, cy - 10, 6, 20);
    ctx.fillRect(cx - 10, cy - 3, 20, 6);
  } else if (role.includes('Hound')) { // ears and snout
    ctx.beginPath(); ctx.moveTo(cx - 9, cy - 4); ctx.lineTo(cx - 6, cy - 13); ctx.lineTo(cx - 2, cy - 6); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx + 9, cy - 4); ctx.lineTo(cx + 6, cy - 13); ctx.lineTo(cx + 2, cy - 6); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(cx, cy + 3, 6, 0, Math.PI * 2); ctx.fill();
  } else { // raider / brute: horns
    ctx.beginPath(); ctx.moveTo(cx - 11, cy - 6); ctx.quadraticCurveTo(cx - 13, cy + 2, cx - 7, cy + 4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 11, cy - 6); ctx.quadraticCurveTo(cx + 13, cy + 2, cx + 7, cy + 4); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, 6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.lineWidth = 1;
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
  panel(ctx, x, 64, 248, 128, 'SELECTED UNIT');
  const u = state.selected;
  ctx.fillStyle = INK;
  if (!u) {
    const hovered = state.units.find((v) => v.alive && v.x === state.cursor.x && v.y === state.cursor.y);
    if (hovered) { drawUnitStats(ctx, hovered, x); return; }
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillStyle = DIM;
    ctx.fillText('Click a blue unit to select it.', x + 10, 96);
    ctx.fillText('Blue tiles: where it can move.', x + 10, 118);
    ctx.fillText('Red outline: its attack range.', x + 10, 140);
    ctx.fillText('Keys: arrows + Enter, Esc, E.', x + 10, 162);
    ctx.fillStyle = '#ff9a86';
    ctx.fillText('Red wash: enemy danger zone.', x + 10, 184);
    return;
  }
  drawUnitStats(ctx, u, x);
}

function drawUnitStats(ctx, u, x) {
  ctx.fillStyle = u.color;
  ctx.beginPath(); ctx.arc(x + 22, 92, 11, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = INK;
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText(`${u.name} — ${u.role}`, x + 40, 98);
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText(`HP ${u.hp} / ${u.maxHp}`, x + 10, 124);
  ctx.fillText(`Move ${u.move}   ATK ${u.attack}   DEF ${u.defense}`, x + 10, 146);
  const range = u.rangeMin === u.rangeMax ? `${u.rangeMax}` : `${u.rangeMin}-${u.rangeMax}`;
  ctx.fillText(`Range ${range}   Hit ${u.hit}%${u.magic ? '   Magic' : ''}${u.healPower ? `   Heal ${u.healPower}` : ''}`, x + 10, 168);
}

function drawForecastPanel(ctx, state, x) {
  panel(ctx, x, 200, 248, 104, 'COMBAT FORECAST');
  const fc = currentForecast(state);
  ctx.font = '14px system-ui, sans-serif';
  if (!fc) {
    ctx.fillStyle = DIM;
    ctx.fillText('Hover or move the cursor onto', x + 10, 232);
    ctx.fillText('a foe to preview the strike:', x + 10, 254);
    ctx.fillText('damage, hit chance, terrain.', x + 10, 276);
    return;
  }
  ctx.fillStyle = INK;
  if (fc.kind === 'heal') {
    ctx.fillText(`${fc.healerName} mends ${fc.allyName}`, x + 10, 234);
    ctx.fillStyle = '#7de08a';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText(`Restores ${fc.amount} HP`, x + 10, 264);
    return;
  }
  ctx.fillText(`${fc.attackerName} -> ${fc.defenderName}`, x + 10, 234);
  ctx.fillStyle = fc.lethal ? '#ff8a75' : '#ffd34d';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText(`DMG ${fc.damage}   HIT ${fc.hit}%${fc.lethal ? '   LETHAL' : ''}`, x + 10, 264);
  ctx.fillStyle = DIM;
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(`${fc.terrainName} shields ${fc.terrainShield}${fc.hillBonus ? `, hill +${fc.hillBonus} ATK` : ''}`, x + 10, 288);
}

function drawTurnOrder(ctx, state, x) {
  panel(ctx, x, 312, 248, 148, 'TURN ORDER');
  ctx.font = '13px system-ui, sans-serif';
  let y = 342;
  const order = [...state.units.filter((u) => u.side === 'player'), ...state.units.filter((u) => u.side === 'enemy')];
  for (const u of order) {
    ctx.fillStyle = !u.alive ? '#8a5a5a' : u.acted && state.phase === 'player' && u.side === 'player' ? DIM : INK;
    const stateText = !u.alive ? 'fallen' : u.side === 'player' ? (u.acted ? 'acted' : 'ready') : (state.phase === 'enemy' && !u.acted ? 'to act' : 'waiting');
    ctx.fillText(`${u.side === 'player' ? '◆' : '◇'} ${u.name} (${u.role}) — ${stateText}`, x + 10, y);
    y += 15;
    if (y > 452) break;
  }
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
  drawButton(ctx, WAIT_BUTTON, !!(state.selected && state.phase === 'player' && state.mode === 'act'), false);
  drawButton(ctx, END_BUTTON, state.phase === 'player' && !state.busy, true);
}

function drawLog(ctx, state, x) {
  panel(ctx, x, 518, 248, 106, 'BATTLE LOG');
  ctx.font = '12.5px system-ui, sans-serif';
  ctx.fillStyle = '#c9d2e4';
  let y = 552;
  for (const line of state.log.slice(-4)) {
    const lines = wrapText(ctx, line, x + 10, y, 230, 15);
    y += lines * 15;
    if (y > 616) break;
  }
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

function drawBanner(ctx, state) {
  ctx.fillStyle = 'rgba(10,12,20,0.72)';
  ctx.fillRect(BOARD_X, 280, COLS * TILE, 84);
  ctx.fillStyle = state.phase === 'enemy' ? '#ff9a86' : '#ffd34d';
  ctx.font = 'bold 30px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(state.banner.text, BOARD_X + (COLS * TILE) / 2, 332);
  ctx.textAlign = 'left';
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
