// A small seeded random number generator (mulberry32): the same seed gives
// the same lake, the same fish and the same screenshot scenes every time,
// which is what makes ?shot=play&seed=1 repeatable.

export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A random number between low and high, drawn from a seeded generator. */
export function randomBetween(random, low, high) {
  return low + random() * (high - low);
}
