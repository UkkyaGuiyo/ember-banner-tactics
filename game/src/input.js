// input.js — mouse and keyboard controls for Ember Banner Tactics.
// Mouse: click a unit to select, a blue tile to move, a red foe to attack, the Wait
// and End Turn buttons in the HUD; right-click cancels. Keyboard: arrows/WASD move
// the cursor, Enter/Space confirms the cursor tile, Escape cancels, W waits,
// E ends the turn, R restarts after victory or defeat.

import { COLS, ROWS } from './terrain.js';
import { pxToTile, insideRect, WAIT_BUTTON, END_BUTTON, RESTART_BUTTON } from './layout.js';
import { clickTile, cancelSelection, waitSelected, endPlayerPhase, resetGame } from './game.js';

function canvasPos(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  return {
    px: (event.clientX - rect.left) * (canvas.width / rect.width),
    py: (event.clientY - rect.top) * (canvas.height / rect.height),
  };
}

export function attachInput(canvas, state) {
  canvas.addEventListener('mousemove', (event) => {
    const { px, py } = canvasPos(canvas, event);
    const { x, y } = pxToTile(px, py);
    if (x >= 0 && y >= 0 && x < COLS && y < ROWS) { state.hover = { x, y }; state.cursor = { x, y }; }
  });

  canvas.addEventListener('click', (event) => {
    const { px, py } = canvasPos(canvas, event);
    if (state.phase === 'won' || state.phase === 'lost') {
      if (insideRect(px, py, RESTART_BUTTON)) resetGame(state);
      return;
    }
    if (insideRect(px, py, WAIT_BUTTON)) {
      if (state.selected && state.mode === 'act') waitSelected(state);
      return;
    }
    if (insideRect(px, py, END_BUTTON)) {
      if (state.phase === 'player' && !state.busy) endPlayerPhase(state);
      return;
    }
    const { x, y } = pxToTile(px, py);
    if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return;
    clickTile(state, x, y);
  });

  canvas.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    if (state.phase === 'player') cancelSelection(state);
  });

  window.addEventListener('keydown', (event) => {
    const key = event.key;
    if (state.phase === 'won' || state.phase === 'lost') {
      if (key === 'r' || key === 'R') resetGame(state);
      return;
    }
    const cursor = state.cursor;
    let used = true;
    if (key === 'ArrowLeft' || key === 'a') cursor.x = Math.max(0, cursor.x - 1);
    else if (key === 'ArrowRight' || key === 'd') cursor.x = Math.min(COLS - 1, cursor.x + 1);
    else if (key === 'ArrowUp' || key === 'w') cursor.y = Math.max(0, cursor.y - 1);
    else if (key === 'ArrowDown' || key === 's') cursor.y = Math.min(ROWS - 1, cursor.y + 1);
    else if (key === 'Enter' || key === ' ') clickTile(state, cursor.x, cursor.y);
    else if (key === 'Escape') cancelSelection(state);
    else if (key === 'W') { if (state.selected && state.mode === 'act') waitSelected(state); }
    else if (key === 'e' || key === 'E') { if (state.phase === 'player' && !state.busy) endPlayerPhase(state); }
    else if (key === 'Tab') cycleReadyUnit(state);
    else used = false;
    if (used) event.preventDefault();
  });
}

function cycleReadyUnit(state) {
  if (state.phase !== 'player') return;
  const ready = state.units.filter((u) => u.alive && u.side === 'player' && !u.acted);
  if (ready.length === 0) return;
  const current = ready.findIndex((u) => u === state.selected);
  const next = ready[(current + 1) % ready.length];
  state.cursor = { x: next.x, y: next.y };
  clickTile(state, next.x, next.y);
}
