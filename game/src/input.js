// input.js — mouse and keyboard controls for Ember Banner Tactics.
// Mouse: click a unit to select, a blue tile to move, a marked foe to attack, the
// Wait, End Turn and Help buttons; right-click cancels. Keyboard: arrows/WASD move
// the cursor only, Enter/Space confirms the cursor tile, Escape cancels (or closes
// help), Tab cycles to the next ready ally — selection only, it never confirms a
// tile — Q waits with the selected unit (before or after moving), E ends the turn,
// H toggles the help panel, R restarts after victory or defeat. Action keys do not
// refire on key repeat. While help is open, board input is stopped.

import { COLS, ROWS } from './terrain.js';
import { pxToTile, insideRect, WAIT_BUTTON, END_BUTTON, RESTART_BUTTON, HELP_BUTTON } from './layout.js';
import { clickTile, cancelSelection, waitSelected, endPlayerPhase, resetGame, selectUnit, deselect } from './game.js';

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
    if (state.helpOpen) {
      // Help stops all board input; only its own button (or H / Esc) closes it.
      if (insideRect(px, py, HELP_BUTTON)) state.helpOpen = false;
      return;
    }
    if (insideRect(px, py, HELP_BUTTON)) {
      if (state.phase === 'player') state.helpOpen = true;
      return;
    }
    if (insideRect(px, py, WAIT_BUTTON)) {
      // The Wait button follows the Q key exactly: any selected unit, before
      // or after its move.
      if (state.selected && state.phase === 'player' && !state.busy) waitSelected(state);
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
    if (state.helpOpen) return;
    if (state.phase === 'player') cancelSelection(state);
  });

  window.addEventListener('keydown', (event) => {
    const key = event.key;
    if (state.phase === 'won' || state.phase === 'lost') {
      if ((key === 'r' || key === 'R') && !event.repeat) resetGame(state);
      return;
    }
    if (state.helpOpen) {
      if (key === 'h' || key === 'H' || key === 'Escape') { state.helpOpen = false; event.preventDefault(); }
      return;
    }
    // One-shot keys never refire while held: a repeated Enter must not confirm
    // the next selection, a repeated Q must not wait twice.
    const oneShot = key === 'Enter' || key === ' ' || key === 'Escape' || key === 'Tab'
      || key === 'q' || key === 'Q' || key === 'e' || key === 'E' || key === 'h' || key === 'H';
    if (oneShot && event.repeat) { event.preventDefault(); return; }
    const cursor = state.cursor;
    let used = true;
    if (key === 'ArrowLeft' || key === 'a' || key === 'A') cursor.x = Math.max(0, cursor.x - 1);
    else if (key === 'ArrowRight' || key === 'd' || key === 'D') cursor.x = Math.min(COLS - 1, cursor.x + 1);
    else if (key === 'ArrowUp' || key === 'w' || key === 'W') cursor.y = Math.max(0, cursor.y - 1);
    else if (key === 'ArrowDown' || key === 's' || key === 'S') cursor.y = Math.min(ROWS - 1, cursor.y + 1);
    else if (key === 'Enter' || key === ' ') { if (!state.busy) clickTile(state, cursor.x, cursor.y); }
    else if (key === 'Escape') cancelSelection(state);
    else if (key === 'q' || key === 'Q') { if (state.selected && state.phase === 'player' && !state.busy) waitSelected(state); }
    else if (key === 'e' || key === 'E') { if (state.phase === 'player' && !state.busy) endPlayerPhase(state); }
    else if (key === 'h' || key === 'H') { if (state.phase === 'player') state.helpOpen = true; }
    else if (key === 'Tab') cycleReadyUnit(state);
    else used = false;
    if (used) event.preventDefault();
  });
}

// Tab moves the selection itself — never a board click. The previous version
// parked the cursor on the next unit and then "clicked" it, which, with a unit
// already in act mode, resolved that click as an attack or a heal against
// whatever stood there. Now: deselect, then select the next ready ally
// directly. In act mode Tab does nothing (Escape is the way back), so a unit
// that has moved can never be cycled away from by accident.
function cycleReadyUnit(state) {
  if (state.phase !== 'player' || state.busy || state.mode === 'act') return;
  const ready = state.units.filter((u) => u.alive && u.side === 'player' && !u.acted);
  if (ready.length === 0) return;
  const current = ready.findIndex((u) => u === state.selected);
  const next = ready[(current + 1) % ready.length];
  if (state.selected) deselect(state);
  state.cursor = { x: next.x, y: next.y };
  selectUnit(state, next);
}
