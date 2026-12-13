// The screenshot scenes behind ?shot=start|play|shop|end&seed=1.
//
// Each scene stages a rich, honest moment of the real game — the same
// state the rules produce, arranged by hand so a single frame shows the
// lake, the line, a leaping fish, the counted catch and the log — and the
// seed makes it identical on every run.
import { WATER_Y } from './config.js';
import { SPECIES } from './fish.js';
import { recordCatch } from './log.js';
import { SCREEN_END, SCREEN_PLAY, SCREEN_TITLE } from './world.js';

/** A morning's worth of catches, oldest first: 7 fish, 342 coins spent-free. */
const STAGED_CATCHES = [
  { speciesIndex: 0, weightKg: 0.5, value: 23 }, // Bluegill
  { speciesIndex: 1, weightKg: 0.8, value: 42 }, // Perch
  { speciesIndex: 2, weightKg: 1.2, value: 70 }, // Rainbow Trout
  { speciesIndex: 0, weightKg: 0.6, value: 28 }, // Bluegill
  { speciesIndex: 3, weightKg: 1.9, value: 87 }, // Dawn Pike
  { speciesIndex: 1, weightKg: 0.9, value: 47 }, // Perch
  { speciesIndex: 2, weightKg: 0.8, value: 45 }, // Rainbow Trout
]; // total value 342

function stageCatches(state, count) {
  for (const staged of STAGED_CATCHES.slice(0, count)) {
    recordCatch(state.log, staged);
  }
  state.wallet.coins = state.log.totalValue;
}

/** Spread the school into photogenic positions across the open water. */
function arrangeSchool(state) {
  const spots = [
    [470, 590, 1], [590, 660, -1], [700, 612, 1], [820, 700, -1],
    [920, 600, 1], [540, 726, 1], [760, 742, -1], [960, 690, -1],
    [640, 560, -1], [880, 560, 1], [430, 680, 1], [1050, 640, -1],
    [1160, 720, 1], [1120, 566, -1],
  ];
  state.school.forEach((fish, index) => {
    const [x, y, direction] = spots[index % spots.length];
    fish.x = x;
    fish.y = y;
    fish.homeY = y;
    fish.direction = direction;
    fish.mood = 'swim';
    fish.phase = index * 1.37;
  });
  // Make sure the visible school shows the species variety.
  const showcase = [2, 5, 1, 4, 3, 0, 2, 1];
  showcase.forEach((speciesIndex, index) => {
    const fish = state.school[index];
    fish.speciesIndex = speciesIndex;
    fish.length = SPECIES[speciesIndex].length;
  });
}

function stageStart(world) {
  const { state } = world;
  state.screen = SCREEN_TITLE;
  state.phase = 'aim';
  state.elapsed = 12.4;
  arrangeSchool(state);
  return { best: 486 };
}

function stagePlay(world) {
  const { state } = world;
  world.startDay();
  state.elapsed = 96.2;
  state.timeLeft = 107; // 1:47 of daylight left
  stageCatches(state, 7); // 7 fish, 342 coins in the wallet and the log
  arrangeSchool(state);

  // A Golden Koi mid-leap on a taut line, tension in the amber.
  const koi = {
    speciesIndex: 5, x: 716, y: WATER_Y - 96, homeY: WATER_Y + 60,
    direction: -1, speed: 30, length: 148, weightKg: 2.1, value: 248,
    strength: 1.45, phase: 2.2, mood: 'hooked', moodTimer: 0, angle: -0.5,
  };
  state.phase = 'reeling';
  state.reel.fish = koi;
  state.reel.startX = 884;
  state.reel.progress = 0.42;
  state.reel.tension = 0.68;
  state.reel.x = 716;
  state.reel.y = WATER_Y - 96;
  state.reel.angle = -0.5;
  state.reel.surgeTime = 0.45;
  state.cast.bobber = null;
  state.message = '';
  state.messageTimer = 0;
  world.spawnSplash(716, WATER_Y, 42);
  world.spawnSplash(648, WATER_Y, 18);
  // Let the droplets hang in the air for the frame, scattered as a real
  // splash would be a third of a second after the leap.
  state.particles.forEach((particle, index) => {
    particle.x += ((index * 37) % 150) - 75;
    particle.y -= 14 + ((index * 53) % 92);
    particle.size += 1.2;
    particle.life = particle.maxLife * 0.3;
  });
  return { best: 486 };
}

function stageShop(world) {
  const { state } = world;
  world.startDay();
  state.elapsed = 61.7;
  state.timeLeft = 124;
  stageCatches(state, 7);
  arrangeSchool(state);
  state.phase = 'aim';
  state.shopOpen = true;
  state.message = '';
  state.messageTimer = 0;
  return { best: 486 };
}

function stageEnd(world) {
  const { state } = world;
  world.startDay();
  state.elapsed = 180;
  state.timeLeft = 0;
  stageCatches(state, 7);
  // One last catfish at the whistle takes the day past its target.
  recordCatch(state.log, { speciesIndex: 4, weightKg: 4.2, value: 168 });
  state.wallet.coins = state.log.totalValue - 80; // sweetcorn already bought
  state.wallet.bait = 1;
  arrangeSchool(state);
  state.screen = SCREEN_END;
  state.phase = 'aim';
  state.message = '';
  state.messageTimer = 0;
  return { best: 486 };
}

/**
 * Set `world` to the named scene (start, play, shop or end; anything else
 * is the title) and return the best-day value to display beside it.
 */
export function stageShot(name, world) {
  if (name === 'play') return stagePlay(world);
  if (name === 'shop') return stageShop(world);
  if (name === 'end') return stageEnd(world);
  return stageStart(world);
}

export { SCREEN_END, SCREEN_PLAY, SCREEN_TITLE };
