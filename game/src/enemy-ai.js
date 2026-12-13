// enemy-ai.js — the Ashen Horde's simple, readable tactics.
// Each enemy, in order: if it can strike from a reachable tile it picks the strike
// that scores best (damage dealt, a kill counts double, and it prefers the weakest
// target it can hurt); otherwise it advances. The plain advance steps to the
// reachable tile nearest a foe — kept only when that step strictly shortens the
// priced route to an attack tile (attackApproach in pathfinding.js). When it does
// not — the old failure: a Brute facing a foe straight across the ruins measured
// every detour tile as "no closer" in straight-line distance and stood still —
// the enemy follows the priced route itself as far as this turn's movement
// reaches, so a legal path is never mistaken for no path. It never heals and
// never retreats, which makes it predictable — the player's terrain and focus
// fire are what beat it.

import { reachableTiles, manhattan, attackApproach, pathTo } from './pathfinding.js';
import { forecastCombat } from './combat.js';
import { livingUnits } from './units.js';

export function planEnemyAction(enemy, units) {
  const foes = livingUnits(units, 'player');
  if (foes.length === 0) return { type: 'wait' };
  const reach = reachableTiles(enemy, units);

  let bestStrike = null;
  for (const k of reach.keys()) {
    const [tx, ty] = k.split(',').map(Number);
    for (const foe of foes) {
      const d = manhattan(tx, ty, foe.x, foe.y);
      if (d < enemy.rangeMin || d > enemy.rangeMax) continue;
      const probe = { ...enemy, x: tx, y: ty };
      const fc = forecastCombat(probe, foe, units);
      let score = fc.damage * (fc.hitChance / 100);
      if (fc.lethal) score += 50;
      score += (foe.maxHp - foe.hp) * 0.35; // prefer weak targets
      if (!bestStrike || score > bestStrike.score) {
        bestStrike = { type: 'attack', moveTo: { x: tx, y: ty }, target: foe, score };
      }
    }
  }
  if (bestStrike) return bestStrike;

  // No strike available: advance toward the nearest foe.
  let bestTile = { x: enemy.x, y: enemy.y };
  let bestDist = Math.min(...foes.map((f) => manhattan(enemy.x, enemy.y, f.x, f.y)));
  for (const k of reach.keys()) {
    const [tx, ty] = k.split(',').map(Number);
    const d = Math.min(...foes.map((f) => manhattan(tx, ty, f.x, f.y)));
    if (d < bestDist) { bestDist = d; bestTile = { x: tx, y: ty }; }
  }
  const approach = attackApproach(enemy, units);
  if (!approach) {
    // No tile on the board attacks any foe (boxed in by other units): wait here
    // and let the next enemy act; the board is re-priced on its own turn.
    return { type: 'advance', moveTo: { x: enemy.x, y: enemy.y } };
  }
  const afterStep = attackApproach(enemy, units, bestTile.x, bestTile.y);
  if (afterStep && afterStep.cost < approach.cost) {
    return { type: 'advance', moveTo: bestTile };
  }
  // Follow the priced route toward the cheapest attack tile, as far as this
  // turn's movement budget carries along it.
  const path = pathTo(approach.tiles, approach.tile.x, approach.tile.y);
  let moveTo = { x: enemy.x, y: enemy.y };
  for (const step of path) {
    const info = approach.tiles.get(`${step.x},${step.y}`);
    if (info && info.cost <= enemy.move) moveTo = { x: step.x, y: step.y };
  }
  return { type: 'advance', moveTo };
}
