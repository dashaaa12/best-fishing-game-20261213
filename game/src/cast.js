// Casting: charging power, the bobber's flight, and where it lands.
//
// Hold the mouse or SPACE and the power meter sweeps up and down; release
// and the bobber arcs out over the water. Full power reaches the far side
// of the cast zone, a gentle tap drops it just past the dock. Landing
// close to the aim marker (moved with the mouse or A/D) is a "perfect
// cast" and draws a fish in quickly.
import { CAST_ZONE, ROD_TIP, WATER_Y, clamp, lerp } from './config.js';

/** Seconds for the power meter to sweep from empty to full. */
const CHARGE_SECONDS = 1.15;

export function createCastState() {
  return {
    aimX: 760,
    power: 0,
    powerDirection: 1,
    // The flying bobber, while a cast is in the air.
    flight: null, // { fromX, fromY, toX, t, duration }
    bobber: null, // { x, y, dip } once it is floating
    perfect: false,
  };
}

/** Where a cast of the given power (0..1) will land. */
export function landingXForPower(power) {
  return lerp(CAST_ZONE.minX, CAST_ZONE.maxX, clamp(power, 0, 1));
}

/** Start charging a cast from zero power. */
export function beginCharge(cast) {
  cast.power = 0;
  cast.powerDirection = 1;
  cast.bobber = null;
  cast.flight = null;
  cast.perfect = false;
}

/** Sweep the power meter back and forth while the player holds. */
export function updateCharge(cast, dt) {
  cast.power += cast.powerDirection * (dt / CHARGE_SECONDS);
  if (cast.power >= 1) { cast.power = 1; cast.powerDirection = -1; }
  if (cast.power <= 0) { cast.power = 0; cast.powerDirection = 1; }
}

/** Release the cast: the bobber leaves the rod tip toward its landing. */
export function launchCast(cast) {
  const toX = landingXForPower(cast.power);
  cast.perfect = Math.abs(toX - cast.aimX) <= 26;
  cast.flight = {
    fromX: ROD_TIP.x,
    fromY: ROD_TIP.y,
    toX,
    t: 0,
    duration: 0.55 + cast.power * 0.55,
  };
  return cast.flight;
}

/**
 * Advance the bobber's flight. Returns true on the step it splashes down,
 * at which point cast.bobber holds the floating bobber.
 */
export function updateFlight(cast, dt) {
  const flight = cast.flight;
  if (!flight) return false;
  flight.t += dt / flight.duration;
  if (flight.t >= 1) {
    cast.bobber = { x: flight.toX, y: WATER_Y + 4, dip: 0 };
    cast.flight = null;
    return true;
  }
  return false;
}

/** The bobber's current position, flying or floating, for line drawing. */
export function bobberPosition(cast, elapsed) {
  if (cast.flight) {
    const { fromX, fromY, toX, t } = cast.flight;
    const x = lerp(fromX, toX, t);
    const arc = Math.sin(t * Math.PI) * (120 + (toX - fromX) * 0.22);
    const y = lerp(fromY, WATER_Y + 4, t) - arc;
    return { x, y };
  }
  if (cast.bobber) {
    const bob = Math.sin(elapsed * 2.4 + cast.bobber.x * 0.01) * 2.5;
    return { x: cast.bobber.x, y: cast.bobber.y + bob + cast.bobber.dip };
  }
  return null;
}

/** Points along the predicted cast arc, for the dotted aim preview. */
export function previewArcPoints(cast) {
  const toX = landingXForPower(cast.power);
  const points = [];
  for (let index = 1; index <= 14; index += 1) {
    const t = index / 15;
    const x = lerp(ROD_TIP.x, toX, t);
    const arc = Math.sin(t * Math.PI) * (120 + (toX - ROD_TIP.x) * 0.22);
    const y = lerp(ROD_TIP.y, WATER_Y + 4, t) - arc;
    points.push({ x, y });
  }
  return points;
}
