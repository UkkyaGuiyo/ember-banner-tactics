// game.js — the turn flow of Ember Banner Tactics.
// Player phase: select a Dawnwatch unit, move it (blue tiles), then strike a foe in
// range (red), mend an ally (green, healer), or Wait. When every unit has acted — or
// the player ends the turn — the Ashen Horde takes its phase, one enemy at a time so
// every move can be followed, then the turn counter advances and the banner flies.

import { createPlayerSquad, createEnemyForce, livingUnits, unitAt } from './units.js';
import { reachableTiles, targetsInRange, healTargetsInRange } from './pathfinding.js';
import { resolveCombat, resolveHeal, forecastCombat, forecastHeal } from './combat.js';
import { planEnemyAction } from './enemy-ai.js';
import { sfx } from './audio.js';

export function createGameState(rng = Math.random) {
  const state = {
    rng,
    units: [],
    turn: 1,
    phase: 'player', // player | enemy | won | lost
    mode: 'select', // select | move | act
    selected: null,
    moveTiles: null,
    moveStart: null,
    cursor: { x: 1, y: 4 },
    hover: { x: -1, y: -1 },
    log: [],
    floaters: [],
    banner: null,
    busy: false,
    helpOpen: false,
  };
  resetGame(state);
  return state;
}

export function resetGame(state) {
  state.units = [...createPlayerSquad(), ...createEnemyForce()];
  state.turn = 1;
  state.phase = 'player';
  state.mode = 'select';
  state.selected = null;
  state.moveTiles = null;
  state.moveStart = null;
  state.cursor = { x: 1, y: 4 };
  state.log = ['The Dawnwatch holds the river road.', 'Defeat the Ashen Horde!'];
  state.floaters = [];
  state.busy = false;
  state.helpOpen = false;
  showBanner(state, 'TURN 1 — DAWNWATCH PHASE');
}

export function showBanner(state, text) {
  state.banner = { text, until: performance.now() + 1100 };
}

export function addLog(state, line) {
  state.log.push(line);
  if (state.log.length > 6) state.log.shift();
  const status = document.getElementById('status');
  if (status) status.textContent = line;
}

export function addFloater(state, x, y, text, color) {
  state.floaters.push({ x, y, text, color, born: performance.now() });
}

export function currentForecast(state) {
  if (!state.selected || state.phase !== 'player') return null;
  const target = unitAt(state.units, state.cursor.x, state.cursor.y);
  if (!target || target === state.selected) return null;
  const sel = state.selected;
  if (target.side === 'enemy') {
    const inRange = targetsInRange(sel, state.units).includes(target);
    return inRange ? { kind: 'attack', ...forecastCombat(sel, target, state.units, state.phase) } : null;
  }
  if (target.side === 'player' && sel.healPower) {
    const inRange = healTargetsInRange(sel, state.units).includes(target);
    return inRange ? { kind: 'heal', ...forecastHeal(sel, target) } : null;
  }
  return null;
}

export function selectUnit(state, unit) {
  state.selected = unit;
  state.mode = 'move';
  state.moveTiles = reachableTiles(unit, state.units);
  state.moveStart = { x: unit.x, y: unit.y };
  sfx.select();
}

export function deselect(state) {
  state.selected = null;
  state.mode = 'select';
  state.moveTiles = null;
  state.moveStart = null;
}

export function cancelSelection(state) {
  const unit = state.selected;
  if (!unit) return;
  if (state.mode === 'act' && unit.moved && state.moveStart) {
    unit.x = state.moveStart.x;
    unit.y = state.moveStart.y;
    unit.moved = false;
    state.mode = 'move';
    state.moveTiles = reachableTiles(unit, state.units);
    return;
  }
  deselect(state);
}

function finishUnitAction(state, unit) {
  unit.acted = true;
  deselect(state);
  if (checkEnd(state)) return;
  if (livingUnits(state.units, 'player').every((u) => u.acted)) endPlayerPhase(state);
}

export function moveSelectedTo(state, x, y) {
  const unit = state.selected;
  if (!unit || state.mode !== 'move') return false;
  const k = `${x},${y}`;
  if (!state.moveTiles || !state.moveTiles.has(k)) return false;
  if (x !== unit.x || y !== unit.y) {
    unit.x = x; unit.y = y;
    unit.moved = true;
    sfx.move();
  }
  state.mode = 'act';
  return true;
}

// One strike, logged in the shared battle-log format: who struck whom, the HP
// actually lost (never more than the target had), what the terrain blocked, and
// on a miss the exact roll against the exact chance, so the reason is on screen.
function logStrike(state, result) {
  const a = result.attackerName, d = result.defenderName;
  if (result.didHit) {
    addLog(state, `${a} → ${d} · ${result.damageDealt} DMG${result.killed ? ' · defeated' : ''}`);
    if (result.terrainShield > 0) addLog(state, `${result.terrainName} blocked ${result.terrainShield}`);
  } else {
    addLog(state, `${a} → ${d} · MISS`);
    addLog(state, `Roll ${result.roll} > ${result.hitChance}${result.hitModifier ? ` · Forest −${-result.hitModifier}` : ''}`);
  }
}

export function attackTarget(state, target) {
  const unit = state.selected;
  if (!unit) return;
  const result = resolveCombat(unit, target, state.rng, state.units, state.phase);
  if (result.didHit) {
    addFloater(state, target.x, target.y, `-${result.damageDealt}`, '#ffd34d');
    sfx.hit();
    if (result.killed) setTimeout(() => sfx.fall(), 90);
  } else {
    addFloater(state, target.x, target.y, 'MISS', '#cfd6e4');
    sfx.miss();
  }
  logStrike(state, result);
  finishUnitAction(state, unit);
}

export function healTarget(state, target) {
  const unit = state.selected;
  if (!unit) return;
  const amount = resolveHeal(unit, target);
  addFloater(state, target.x, target.y, `+${amount}`, '#7de08a');
  addLog(state, `${unit.name} → ${target.name} · +${amount} HP`);
  sfx.heal();
  finishUnitAction(state, unit);
}

export function waitSelected(state) {
  const unit = state.selected;
  if (!unit) return;
  addLog(state, `${unit.name} waits.`);
  finishUnitAction(state, unit);
}

export function checkEnd(state) {
  if (livingUnits(state.units, 'enemy').length === 0) {
    state.phase = 'won';
    showBanner(state, 'VICTORY');
    sfx.victory();
    return true;
  }
  if (livingUnits(state.units, 'player').length === 0) {
    state.phase = 'lost';
    showBanner(state, 'DEFEAT');
    sfx.defeat();
    return true;
  }
  return false;
}

export function endPlayerPhase(state) {
  if (state.phase !== 'player') return;
  deselect(state);
  state.phase = 'enemy';
  state.busy = true;
  showBanner(state, 'ASHEN HORDE PHASE');
  sfx.phase();
  const enemies = livingUnits(state.units, 'enemy');
  let i = 0;
  const step = () => {
    if (state.phase !== 'enemy') { state.busy = false; return; }
    if (i >= enemies.length) { startPlayerPhase(state); state.busy = false; return; }
    const enemy = enemies[i++];
    if (enemy.alive) runEnemyAction(state, enemy);
    if (checkEnd(state)) { state.busy = false; return; }
    setTimeout(step, 480);
  };
  setTimeout(step, 700);
}

function runEnemyAction(state, enemy) {
  const plan = planEnemyAction(enemy, state.units);
  if (plan.moveTo) { enemy.x = plan.moveTo.x; enemy.y = plan.moveTo.y; }
  if (plan.type === 'attack' && plan.target && plan.target.alive) {
    const target = plan.target;
    const result = resolveCombat(enemy, target, state.rng, state.units, state.phase);
    if (result.didHit) {
      addFloater(state, target.x, target.y, `-${result.damageDealt}`, '#ff8a75');
      sfx.hit();
    } else {
      addFloater(state, target.x, target.y, 'MISS', '#cfd6e4');
      sfx.miss();
    }
    logStrike(state, result);
  }
  enemy.acted = true;
}

function startPlayerPhase(state) {
  state.turn += 1;
  state.phase = 'player';
  state.mode = 'select';
  for (const u of state.units) { u.acted = false; u.moved = false; }
  showBanner(state, `TURN ${state.turn} — DAWNWATCH PHASE`);
  sfx.phase();
}

export function clickTile(state, x, y) {
  if (state.phase !== 'player' || state.busy) return;
  state.cursor = { x, y };
  const clicked = unitAt(state.units, x, y);
  const sel = state.selected;

  if (!sel) {
    if (clicked && clicked.side === 'player' && !clicked.acted) selectUnit(state, clicked);
    return;
  }
  if (state.mode === 'move') {
    if (clicked && clicked.side === 'enemy' && targetsInRange(sel, state.units).includes(clicked)) {
      state.mode = 'act';
      attackTarget(state, clicked);
      return;
    }
    if (clicked && clicked.side === 'player' && sel.healPower && healTargetsInRange(sel, state.units).includes(clicked)) {
      state.mode = 'act';
      healTarget(state, clicked);
      return;
    }
    if (clicked === sel) { state.mode = 'act'; return; }
    if (moveSelectedTo(state, x, y)) return;
    if (clicked && clicked.side === 'player' && !clicked.acted && clicked !== sel) selectUnit(state, clicked);
    return;
  }
  if (state.mode === 'act') {
    if (clicked && clicked.side === 'enemy' && targetsInRange(sel, state.units).includes(clicked)) {
      attackTarget(state, clicked);
      return;
    }
    if (clicked && clicked.side === 'player' && clicked !== sel && healTargetsInRange(sel, state.units).includes(clicked)) {
      healTarget(state, clicked);
      return;
    }
    if (clicked === sel) waitSelected(state);
  }
}
