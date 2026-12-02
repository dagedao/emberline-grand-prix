// Seeded random numbers (mulberry32) so a ?shot= scene renders the same way
// every time it is opened, and so the race can be replayed from one seed.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Pick an element of an array with a seeded random function.
export function pick(rng, items) {
  return items[Math.floor(rng() * items.length)];
}

// A random number in [min, max).
export function range(rng, min, max) {
  return min + rng() * (max - min);
}
