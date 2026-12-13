// layout.js — where things sit on the 1024x640 canvas. Shared by render and input
// so a click and the picture it clicks on can never disagree.

export const TILE = 60;
export const BOARD_X = 16;
export const BOARD_Y = 64;
export const HUD_X = 752;
export const HUD_W = 256;

export function tileToPx(x, y) {
  return { px: BOARD_X + x * TILE, py: BOARD_Y + y * TILE };
}

export function pxToTile(px, py) {
  const x = Math.floor((px - BOARD_X) / TILE);
  const y = Math.floor((py - BOARD_Y) / TILE);
  return { x, y };
}

export const WAIT_BUTTON = { x: HUD_X + 8, y: 470, w: 112, h: 40, label: 'Wait (W)' };
export const END_BUTTON = { x: HUD_X + 136, y: 470, w: 112, h: 40, label: 'End Turn (E)' };
export const RESTART_BUTTON = { x: 362, y: 380, w: 300, h: 56, label: 'Play Again (R)' };

export function insideRect(px, py, r) {
  return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}
