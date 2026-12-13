// combat.js — how a strike is forecast and resolved.
// Damage = attack - defense - terrain defense (magic ignores terrain defense but not
// armor), plus the attacker's hill bonus. The forecast the player sees is exactly the
// roll the game then makes, so a preview never lies about damage, only about the hit.

import { terrainAt } from './terrain.js';

export function forecastCombat(attacker, defender) {
  const atkTerrain = terrainAt(attacker.x, attacker.y);
  const defTerrain = terrainAt(defender.x, defender.y);
  const terrainShield = attacker.magic ? 0 : defTerrain.defense;
  const damage = Math.max(1, attacker.attack + atkTerrain.attackBonus - defender.defense - terrainShield);
  let hit = attacker.hit;
  if (!attacker.magic && defTerrain.name === 'Forest') hit -= 5;
  const lethal = damage >= defender.hp;
  return {
    damage, hit, lethal,
    attackerName: attacker.name, defenderName: defender.name,
    terrainName: defTerrain.name, terrainShield,
    hillBonus: atkTerrain.attackBonus,
  };
}

export function resolveCombat(attacker, defender, rng) {
  const forecast = forecastCombat(attacker, defender);
  const roll = Math.floor(rng() * 100);
  const hit = roll < forecast.hit;
  if (hit) {
    defender.hp = Math.max(0, defender.hp - forecast.damage);
    if (defender.hp <= 0) defender.alive = false;
  }
  return { ...forecast, hit, roll, killed: !defender.alive };
}

export function forecastHeal(healer, ally) {
  const amount = Math.min(healer.healPower, ally.maxHp - ally.hp);
  return { amount, healerName: healer.name, allyName: ally.name };
}

export function resolveHeal(healer, ally) {
  const { amount } = forecastHeal(healer, ally);
  ally.hp += amount;
  return amount;
}
