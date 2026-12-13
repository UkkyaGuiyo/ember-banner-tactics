// units.js — the two forces of Ember Banner Tactics.
// The Dawnwatch (player, blue): five distinct roles that combine — a tank to hold the
// road, a blade to finish, an archer and a mage to strike from range, a healer to mend.
// The Ashen Horde (enemy, red): fast hounds, raiders, a hexer and a slow brute.

let nextId = 1;

function makeUnit(side, role, name, x, y, stats) {
  return {
    id: nextId++,
    side, role, name, x, y,
    maxHp: stats.hp, hp: stats.hp,
    move: stats.move, attack: stats.attack, defense: stats.defense,
    rangeMin: stats.rangeMin, rangeMax: stats.rangeMax,
    hit: stats.hit, magic: !!stats.magic, healPower: stats.healPower || 0,
    color: stats.color, mark: stats.mark,
    moved: false, acted: false, alive: true,
  };
}

export function createPlayerSquad() {
  nextId = 1;
  return [
    makeUnit('player', 'Blade Captain', 'Avel', 1, 4, { hp: 24, move: 5, attack: 9, defense: 2, rangeMin: 1, rangeMax: 1, hit: 95, color: '#3f7fd1', mark: 'A' }),
    makeUnit('player', 'Spear Guard', 'Bram', 1, 3, { hp: 28, move: 4, attack: 8, defense: 4, rangeMin: 1, rangeMax: 1, hit: 95, color: '#2e9e8f', mark: 'B' }),
    makeUnit('player', 'Longbow Archer', 'Sella', 0, 5, { hp: 18, move: 5, attack: 8, defense: 1, rangeMin: 2, rangeMax: 3, hit: 90, color: '#57a83e', mark: 'S' }),
    makeUnit('player', 'Ember Mage', 'Miren', 0, 3, { hp: 16, move: 4, attack: 11, defense: 0, rangeMin: 2, rangeMax: 2, hit: 90, magic: true, color: '#a04fd1', mark: 'M' }),
    makeUnit('player', 'Field Healer', 'Pip', 0, 4, { hp: 18, move: 5, attack: 4, defense: 1, rangeMin: 1, rangeMax: 2, hit: 90, healPower: 10, color: '#e0a83c', mark: 'P' }),
  ];
}

export function createEnemyForce() {
  return [
    makeUnit('enemy', 'Ash Hound', 'Hound', 10, 2, { hp: 16, move: 6, attack: 7, defense: 1, rangeMin: 1, rangeMax: 1, hit: 90, color: '#c94f3d', mark: 'h' }),
    makeUnit('enemy', 'Ash Hound', 'Hound', 10, 6, { hp: 16, move: 6, attack: 7, defense: 1, rangeMin: 1, rangeMax: 1, hit: 90, color: '#c94f3d', mark: 'h' }),
    makeUnit('enemy', 'Ash Raider', 'Raider', 9, 3, { hp: 22, move: 4, attack: 9, defense: 2, rangeMin: 1, rangeMax: 1, hit: 90, color: '#b03a5b', mark: 'r' }),
    makeUnit('enemy', 'Ash Raider', 'Raider', 9, 5, { hp: 22, move: 4, attack: 9, defense: 2, rangeMin: 1, rangeMax: 1, hit: 90, color: '#b03a5b', mark: 'r' }),
    makeUnit('enemy', 'Ash Hexer', 'Hexer', 11, 4, { hp: 15, move: 4, attack: 10, defense: 0, rangeMin: 2, rangeMax: 2, hit: 85, magic: true, color: '#7d3fd1', mark: 'x' }),
    makeUnit('enemy', 'Ash Brute', 'Brute', 11, 3, { hp: 34, move: 3, attack: 12, defense: 3, rangeMin: 1, rangeMax: 1, hit: 85, color: '#8f3a2e', mark: 'B' }),
  ];
}

export function unitAt(units, x, y) {
  return units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

export function livingUnits(units, side) {
  return units.filter((u) => u.alive && u.side === side);
}
