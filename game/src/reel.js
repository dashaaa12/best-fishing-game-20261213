// The reel-in fight. Once a fish is hooked, holding the mouse or SPACE
// winds it toward the dock but strains the line; letting go eases the
// tension while the fish pulls back. Fish surge at intervals — leaping
// clear of the water and spiking the tension — and if the meter fills
// into the red the line snaps and the fish is gone.
import { WATER_Y, clamp, lerp } from './config.js';

export function createReelState() {
  return {
    fish: null, // the hooked fish (removed from the school)
    slot: -1, // its old school slot, restocked when the fight ends
    startX: 0, // where it was hooked
    progress: 0, // 0 = far out, 1 = at the dock
    tension: 0, // 0 = slack, 1 = line snaps
    surgeTimer: 1.6, // seconds until the next surge
    surgeTime: 0, // seconds left in the current surge (the leap)
    x: 0,
    y: 0,
    angle: 0,
    splashed: false, // set on the step a leap starts or ends
  };
}

/** Hook a fish: the fight starts where the bobber was. */
export function startReel(reel, fish, slot, bobberX, random) {
  reel.fish = fish;
  reel.slot = slot;
  reel.startX = bobberX;
  reel.progress = 0;
  reel.tension = 0.25;
  reel.surgeTimer = 1.2 + random() * 1.2;
  reel.surgeTime = 0;
  reel.x = bobberX;
  reel.y = WATER_Y + 46;
  reel.angle = 0;
  reel.splashed = true;
}

/**
 * Advance the fight one step. `holding` is the reel input, `rodLevel`
 * the rod upgrade (0..3: faster winding, gentler tension). Returns
 * 'caught', 'snapped', or null while the fight continues.
 */
export function updateReel(reel, dt, holding, rodLevel, random) {
  const fish = reel.fish;
  reel.splashed = false;

  // Surges: the fish throws itself out of the water and hauls on the line.
  if (reel.surgeTime > 0) {
    reel.surgeTime -= dt;
    if (reel.surgeTime <= 0) {
      reel.splashed = true;
      reel.surgeTimer = (2.1 + random() * 1.6) / fish.strength;
    }
  } else {
    reel.surgeTimer -= dt;
    if (reel.surgeTimer <= 0) {
      reel.surgeTime = 0.85;
      reel.splashed = true;
    }
  }
  const surging = reel.surgeTime > 0;

  if (holding) {
    const windRate = 0.25 * (1 + rodLevel * 0.14) / fish.strength;
    reel.progress += windRate * dt * (surging ? 0.5 : 1);
    const strain = (0.2 + fish.strength * 0.15) * (1 - rodLevel * 0.11);
    reel.tension += strain * dt * (surging ? 1.55 : 1);
  } else {
    reel.tension -= 0.62 * dt;
    reel.progress -= 0.028 * fish.strength * dt * (surging ? 2.2 : 1);
  }
  reel.progress = clamp(reel.progress, 0, 1);
  reel.tension = clamp(reel.tension, 0, 1);

  // Position: drawn from the hook point toward the dock, leaping on surges.
  reel.x = lerp(reel.startX, 372, reel.progress);
  const swimY = WATER_Y + 52 - reel.progress * 26;
  if (surging) {
    const leap = 1 - reel.surgeTime / 0.85; // 0..1 across the leap
    reel.y = swimY - Math.sin(leap * Math.PI) * 168;
    reel.angle = lerp(-0.85, 0.75, leap);
  } else {
    reel.y = swimY + Math.sin(reel.progress * 40) * 6;
    reel.angle = Math.sin(reel.progress * 40) * 0.18;
  }

  if (reel.tension >= 1) return 'snapped';
  if (reel.progress >= 1) return 'caught';
  return null;
}

/** How close the line is to snapping, for the tension meter's colour. */
export function tensionZone(tension) {
  if (tension >= 0.82) return 'danger';
  if (tension >= 0.58) return 'warning';
  return 'safe';
}
