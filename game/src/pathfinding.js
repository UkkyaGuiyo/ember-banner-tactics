// pathfinding.js — movement ranges, paths and attack ranges on the grid.
// Reachable tiles come from a Dijkstra walk over terrain costs; other units block
// the tiles they stand on (allies may be passed but not stopped on is NOT modelled:
// any occupied tile is treated as blocked, which keeps the board easy to read).

import { COLS, ROWS, terrainAt } from './terrain.js';
import { unitAt } from './units.js';

const key = (x, y) => `${x},${y}`;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function reachableTiles(unit, units) {
  // Returns a Map "x,y" -> { cost, prev } for every tile the unit can end on.
  const start = key(unit.x, unit.y);
  const dist = new Map([[start, 0]]);
  const prev = new Map();
  const frontier = [[unit.x, unit.y]];
  while (frontier.length > 0) {
    let best = 0;
    for (let i = 1; i < frontier.length; i++) {
      if (dist.get(key(frontier[i][0], frontier[i][1])) < dist.get(key(frontier[best][0], frontier[best][1]))) best = i;
    }
    const [cx, cy] = frontier.splice(best, 1)[0];
    const cd = dist.get(key(cx, cy));
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
      const terrain = terrainAt(nx, ny);
      if (!terrain.passable) continue;
      const occupant = unitAt(units, nx, ny);
      if (occupant && occupant !== unit) continue;
      const nd = cd + terrain.moveCost;
      if (nd > unit.move) continue;
      const k = key(nx, ny);
      if (!dist.has(k) || nd < dist.get(k)) {
        dist.set(k, nd);
        prev.set(k, key(cx, cy));
        frontier.push([nx, ny]);
      }
    }
  }
  const tiles = new Map();
  for (const [k, cost] of dist) tiles.set(k, { cost, prev: prev.get(k) || null });
  return tiles;
}

export function pathTo(tiles, x, y) {
  const path = [];
  let k = key(x, y);
  if (!tiles.has(k)) return path;
  while (k) {
    const [px, py] = k.split(',').map(Number);
    path.unshift({ x: px, y: py });
    k = tiles.get(k).prev;
  }
  return path;
}

export function manhattan(ax, ay, bx, by) {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

export function tilesInAttackRange(unit, fromX, fromY) {
  const tiles = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const d = manhattan(fromX, fromY, x, y);
      if (d >= unit.rangeMin && d <= unit.rangeMax) tiles.push({ x, y });
    }
  }
  return tiles;
}

export function targetsInRange(unit, units, fromX = unit.x, fromY = unit.y) {
  return units.filter((other) => {
    if (!other.alive || other.side === unit.side) return false;
    const d = manhattan(fromX, fromY, other.x, other.y);
    return d >= unit.rangeMin && d <= unit.rangeMax;
  });
}

/**
 * Every tile any living enemy could attack on its next phase: for each enemy, the
 * union of its attack-range tiles over every tile it can reach (its start tile
 * included, since reachableTiles seeds it). This mirrors how enemy-ai.js plans —
 * same reachable set, same range test — so the danger zone the player reads is
 * the danger the Horde can actually deal. Returns a Set of "x,y" keys.
 */
export function enemyDangerTiles(units) {
  const danger = new Set();
  for (const enemy of units) {
    if (!enemy.alive || enemy.side !== 'enemy') continue;
    for (const k of reachableTiles(enemy, units).keys()) {
      const [tx, ty] = k.split(',').map(Number);
      for (const t of tilesInAttackRange(enemy, tx, ty)) danger.add(key(t.x, t.y));
    }
  }
  return danger;
}

export function healTargetsInRange(unit, units, fromX = unit.x, fromY = unit.y) {
  if (!unit.healPower) return [];
  return units.filter((other) => {
    if (!other.alive || other.side !== unit.side || other === unit) return false;
    if (other.hp >= other.maxHp) return false;
    const d = manhattan(fromX, fromY, other.x, other.y);
    return d >= 1 && d <= unit.rangeMax;
  });
}
