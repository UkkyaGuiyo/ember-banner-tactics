// main.js — boot for Ember Banner Tactics: build the state, wire the input,
// and paint every animation frame. All rules live in game.js; this file only
// owns the canvas and the loop.

import { createGameState } from './game.js';
import { attachInput } from './input.js';
import { drawGame } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const state = createGameState();
attachInput(canvas, state);

function frame(now) {
  drawGame(ctx, state, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
