// Seeded randomness for Oathline: one mulberry32 stream per run,
// so a ?seed= link replays the same hit rolls and boon drafts.

export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function rollPercent(rng) {
  return Math.floor(rng() * 100) + 1; // 1..100, hit when <= chance
}

export function pickSome(rng, list, count) {
  const pool = list.slice();
  const out = [];
  while (pool.length > 0 && out.length < count) {
    const i = Math.floor(rng() * pool.length);
    out.push(pool.splice(i, 1)[0]);
  }
  return out;
}
