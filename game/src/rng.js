// A small seeded random stream (mulberry32): the same seed gives the same lab,
// which is what makes the screenshot scenes repeatable frame for frame.

export function makeRandom(seed) {
  let state = seed | 0;
  return function random() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A random float in [min, max) from a makeRandom stream. */
export function randomRange(random, min, max) {
  return min + random() * (max - min);
}

/** A random item of an array from a makeRandom stream. */
export function randomPick(random, items) {
  return items[Math.floor(random() * items.length) % items.length];
}
