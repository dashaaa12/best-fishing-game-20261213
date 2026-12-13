// The fish of the lake: six species, each with its own colours, size,
// weight, coin value and fighting strength, plus the school that swims
// beneath the surface. Fish are visible as coloured shadows under the
// water, so a good cast is one that lands near a fish worth catching.
import { WATER_Y, clamp } from './config.js';
import { randomBetween } from './random.js';

/**
 * Species table. `rarity` is the relative chance of meeting one; better
 * bait shifts the odds toward the valuable end of the table. `strength`
 * is how hard the fish fights on the line (see reel.js).
 */
export const SPECIES = [
  {
    id: 'bluegill', name: 'Bluegill', rarity: 34,
    body: '#3f9db8', belly: '#bfe8ef', fin: '#2b6f8e', stripe: '#1d4e63',
    length: 56, minWeight: 0.2, maxWeight: 0.7, coinsPerKg: 46, strength: 0.65,
  },
  {
    id: 'perch', name: 'Perch', rarity: 27,
    body: '#7fae4c', belly: '#f2e6a2', fin: '#e08a3c', stripe: '#476b2a',
    length: 68, minWeight: 0.4, maxWeight: 1.1, coinsPerKg: 52, strength: 0.85,
  },
  {
    id: 'trout', name: 'Rainbow Trout', rarity: 18,
    body: '#7d9db5', belly: '#f6e3da', fin: '#5d7d95', stripe: '#ef7fa8',
    length: 88, minWeight: 0.7, maxWeight: 1.9, coinsPerKg: 58, strength: 1.1,
  },
  {
    id: 'pike', name: 'Dawn Pike', rarity: 10,
    body: '#4e7d6b', belly: '#d8e8c8', fin: '#33544a', stripe: '#cfe3a8',
    length: 118, minWeight: 1.2, maxWeight: 3.0, coinsPerKg: 46, strength: 1.35,
  },
  {
    id: 'catfish', name: 'Catfish', rarity: 8,
    body: '#5b6478', belly: '#c9ccd4', fin: '#3c4252', stripe: '#2c303c',
    length: 112, minWeight: 1.6, maxWeight: 4.2, coinsPerKg: 38, strength: 1.5,
  },
  {
    id: 'koi', name: 'Golden Koi', rarity: 3,
    body: '#f5a623', belly: '#ffe9a8', fin: '#e07b1f', stripe: '#fff3c4',
    length: 98, minWeight: 1.0, maxWeight: 2.6, coinsPerKg: 118, strength: 1.3,
  },
];

/** How many fish swim in the lake at once. */
export const SCHOOL_SIZE = 14;

/** Pick a species index; baitLevel 0..3 tilts the odds to rarer fish. */
export function pickSpeciesIndex(random, baitLevel) {
  let total = 0;
  const weights = SPECIES.map((species, index) => {
    const tilt = 1 + baitLevel * index * 0.55;
    const weight = species.rarity * tilt;
    total += weight;
    return weight;
  });
  let roll = random() * total;
  for (let index = 0; index < weights.length; index += 1) {
    roll -= weights[index];
    if (roll <= 0) return index;
  }
  return 0;
}

/** Create one fish of a species with a rolled weight and coin value. */
export function createFish(random, baitLevel, speciesIndex) {
  const index = speciesIndex === undefined
    ? pickSpeciesIndex(random, baitLevel)
    : speciesIndex;
  const species = SPECIES[index];
  const weightKg = randomBetween(random, species.minWeight, species.maxWeight);
  const sizeScale = 0.82 + 0.36
    * ((weightKg - species.minWeight) / Math.max(0.01, species.maxWeight - species.minWeight));
  return {
    speciesIndex: index,
    x: randomBetween(random, 380, 1240),
    y: randomBetween(random, WATER_Y + 66, WATER_Y + 262),
    homeY: 0,
    direction: random() < 0.5 ? -1 : 1,
    speed: randomBetween(random, 22, 52) / sizeScale,
    length: species.length * sizeScale,
    weightKg,
    value: Math.max(6, Math.round(weightKg * species.coinsPerKg)),
    strength: species.strength * (0.85 + sizeScale * 0.25),
    phase: random() * Math.PI * 2,
    mood: 'swim', // swim | interested | nibbling | fleeing
    moodTimer: 0,
    angle: 0,
  };
}

/** A fresh school, spread through the water so the lake always looks alive. */
export function createSchool(random, baitLevel) {
  const school = [];
  for (let index = 0; index < SCHOOL_SIZE; index += 1) {
    const fish = createFish(random, baitLevel);
    fish.homeY = fish.y;
    school.push(fish);
  }
  return school;
}

/** Replace a caught or escaped fish with a newcomer at the lake's edge. */
export function restockFish(school, slot, random, baitLevel) {
  const fish = createFish(random, baitLevel);
  fish.x = fish.direction > 0 ? 350 : 1260;
  fish.homeY = fish.y;
  school[slot] = fish;
  return fish;
}

/**
 * Swim every free fish for one step. Interested fish home in on the bobber;
 * the rest cruise back and forth, turning at the dock and the log panel.
 * Returns nothing; the world watches moods to decide when a bite happens.
 */
export function updateSchool(school, dt, bobber, elapsed) {
  for (const fish of school) {
    fish.phase += dt * (4 + fish.speed * 0.06);
    if (fish.mood === 'interested' && bobber) {
      const targetX = bobber.x - fish.direction * fish.length * 0.34;
      const targetY = WATER_Y + 44;
      const dx = targetX - fish.x;
      const dy = targetY - fish.y;
      const distance = Math.hypot(dx, dy) || 1;
      const pace = Math.min(distance, 150 * dt);
      fish.x += (dx / distance) * pace;
      fish.y += (dy / distance) * pace;
      if (Math.abs(dx) > 6) fish.direction = dx > 0 ? 1 : -1;
      fish.angle = Math.atan2(dy, Math.abs(dx)) * 0.35;
    } else if (fish.mood === 'nibbling' && bobber) {
      fish.x += Math.sin(elapsed * 9 + fish.phase) * 14 * dt;
      fish.y = WATER_Y + 40 + Math.sin(elapsed * 7) * 5;
      fish.angle = -0.25;
    } else {
      if (fish.mood === 'fleeing') {
        fish.moodTimer -= dt;
        fish.x += fish.direction * 260 * dt;
        fish.y += 60 * dt;
        if (fish.moodTimer <= 0) fish.mood = 'swim';
      } else {
        fish.x += fish.direction * fish.speed * dt;
        fish.y += (fish.homeY + Math.sin(elapsed * 0.7 + fish.phase) * 12 - fish.y) * dt;
      }
      fish.angle *= 0.9;
      if (fish.x < 360) { fish.x = 360; fish.direction = 1; }
      if (fish.x > 1252) { fish.x = 1252; fish.direction = -1; }
      fish.y = clamp(fish.y, WATER_Y + 52, WATER_Y + 282);
    }
  }
}

/** The free fish closest to a point, or null when the lake is empty there. */
export function nearestFish(school, x, y, maxDistance) {
  let best = null;
  let bestDistance = maxDistance;
  for (let index = 0; index < school.length; index += 1) {
    const fish = school[index];
    if (fish.mood !== 'swim') continue;
    const distance = Math.hypot(fish.x - x, (fish.y - y) * 0.6);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = { fish, slot: index, distance };
    }
  }
  return best;
}
