// combat.js — how a strike is forecast and resolved.
// forecastCombat is the one and only attack calculation: the HUD preview, the
// resolution in game.js and the enemy AI's strike search all read the same numbers,
// so a preview never lies. The forecast is read-only and consumes no randomness;
// resolveCombat calls it again and spends exactly one roll.
//
// Damage = attack + the attacker's hill bonus - defense - terrain shield, floored
// at 1. Magic ignores the terrain shield and the forest hit penalty, never armor.
// A physical strike against a unit standing in forest loses 5 points of hit chance.
// Banner Link: when a 'supporter' (Avel or Bram, see units.js) has already finished
// an action orthogonally beside the target this player phase, a 'receiver' (Sella
// or Miren) striking that target adds +2, applied to the raw sum before the floor.

import { terrainAt } from './terrain.js';
import { manhattan } from './pathfinding.js';

export const BANNER_LINK_BONUS = 2;

// The supporters whose completed action sets up the link against this defender,
// derived from the board as it stands right now — nothing is stored, so the link
// appears and expires with positions, acted flags and the phase alone. Supporters
// are returned in id order; the bonus itself never stacks.
export function bannerLinkSupporters(attacker, defender, units, phase) {
  if (phase !== 'player' || !attacker || attacker.side !== 'player') return [];
  if (attacker.link !== 'receiver') return [];
  return (units || [])
    .filter((u) => u.alive && u.side === 'player' && u.link === 'supporter' && u.acted
      && manhattan(u.x, u.y, defender.x, defender.y) === 1)
    .sort((a, b) => a.id - b.id);
}

export function forecastCombat(attacker, defender, units = [], phase = 'player') {
  const atkTerrain = terrainAt(attacker.x, attacker.y);
  const defTerrain = terrainAt(defender.x, defender.y);
  const terrainShield = attacker.magic ? 0 : defTerrain.defense;
  const hillBonus = atkTerrain.attackBonus;
  const rawDamage = attacker.attack + hillBonus - defender.defense - terrainShield;
  const baseDamage = Math.max(1, rawDamage);
  const supporters = bannerLinkSupporters(attacker, defender, units, phase);
  const linkBonus = supporters.length > 0 ? BANNER_LINK_BONUS : 0;
  const damage = Math.max(1, rawDamage + linkBonus);
  const hitModifier = !attacker.magic && defTerrain.name === 'Forest' ? -5 : 0;
  const hitChance = Math.min(100, Math.max(0, attacker.hit + hitModifier));
  const lethal = damage >= defender.hp;
  return {
    damage, baseDamage, linkBonus,
    supporterNames: supporters.map((u) => u.name),
    supporterIds: supporters.map((u) => u.id),
    hitChance, hitModifier, lethal,
    hpAfterHit: Math.max(0, defender.hp - damage),
    attackerName: attacker.name, defenderName: defender.name,
    terrainName: defTerrain.name, terrainShield,
    hillBonus,
  };
}

export function resolveCombat(attacker, defender, rng, units = [], phase = 'player') {
  const forecast = forecastCombat(attacker, defender, units, phase);
  // Exactly one roll per attack. roll0 is the internal 0-99 draw; the roll shown
  // to the player is roll0 + 1, so a 95% strike reads as hitting on 1-95 and
  // missing on 96 — "Roll 96 > 95". The chance itself is never overwritten by
  // the outcome: hitChance stays a number, didHit is the boolean.
  const roll0 = Math.floor(rng() * 100);
  const didHit = roll0 < forecast.hitChance;
  let damageDealt = 0;
  if (didHit) {
    damageDealt = Math.min(forecast.damage, defender.hp);
    defender.hp = Math.max(0, defender.hp - forecast.damage);
    if (defender.hp <= 0) defender.alive = false;
  }
  return { ...forecast, roll0, roll: roll0 + 1, didHit, damageDealt, killed: didHit && !defender.alive };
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
