// enemy-ai.js — the Ashen Horde's simple, readable tactics.
// Each enemy, in order: if it can strike from a reachable tile it picks the strike
// that scores best (damage dealt, a kill counts double, and it prefers the weakest
// target it can hurt); otherwise it advances on the nearest Dawnwatch unit, moving
// as far along its reachable tiles as brings it closest, and strikes if it arrives
// in range. It never heals and never retreats, which makes it predictable — the
// player's terrain and focus fire are what beat it.

import { reachableTiles, manhattan } from './pathfinding.js';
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
  return { type: 'advance', moveTo: bestTile };
}
