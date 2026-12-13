// terrain.js — the hand-designed map of Ember Banner Tactics and what each terrain does.
// One character per tile. Terrain changes the plan: forest and hills shield the unit
// standing on them (and forest blurs physical aim at whoever stands in it — that half
// of the rule lives in combat.js, with the rest of the attack calculation), hills
// sharpen attacks made from them, water and ruins block movement. The one V1 change
// is the forest at (5,4), the centre tile Avel reaches on turn 1: standing there
// trades one extra point of movement for real cover against the Horde's first rush.

export const MAP_ROWS = [
  '..f...##....',
  '.f......f.h.',
  '....r.ww....',
  '.h..r..w.f..',
  '....rf......',
  '..f.r..##.f.',
  '....r....h..',
  '.f..r...f...',
  '....r...f...',
];

export const COLS = MAP_ROWS[0].length;
export const ROWS = MAP_ROWS.length;

export const TERRAIN = {
  '.': { name: 'Plain', moveCost: 1, defense: 0, attackBonus: 0, passable: true, color: '#79a75a' },
  'r': { name: 'Road', moveCost: 1, defense: 0, attackBonus: 0, passable: true, color: '#c2a878' },
  'f': { name: 'Forest', moveCost: 2, defense: 2, attackBonus: 0, passable: true, color: '#3e7048' },
  'h': { name: 'Hill', moveCost: 2, defense: 2, attackBonus: 1, passable: true, color: '#a98f5f' },
  'w': { name: 'River', moveCost: Infinity, defense: 0, attackBonus: 0, passable: false, color: '#3f74b5' },
  '#': { name: 'Ruins', moveCost: Infinity, defense: 0, attackBonus: 0, passable: false, color: '#6d6a72' },
};

export function terrainAt(x, y) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return TERRAIN['#'];
  return TERRAIN[MAP_ROWS[y][x]];
}

export function terrainCharAt(x, y) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return '#';
  return MAP_ROWS[y][x];
}

export function isPassable(x, y) {
  return terrainAt(x, y).passable;
}
