// Seeded random numbers, so every race (and every screenshot) is reproducible
// from the same seed. Nothing in the game uses Math.random().
'use strict';

/** mulberry32: a tiny deterministic PRNG. */
function rcMulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A small helper bundle over one seeded stream. */
function rcRandom(seed) {
  const next = rcMulberry32(seed);
  return {
    next,
    /** Uniform float in [min, max). */
    range(min, max) { return min + (max - min) * next(); },
    /** Uniform integer in [min, max]. */
    int(min, max) { return min + Math.floor(next() * (max - min + 1)); },
    /** Pick one element of an array. */
    pick(items) { return items[Math.floor(next() * items.length)]; },
  };
}
