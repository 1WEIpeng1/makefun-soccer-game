// Seeded randomness for Greenfield Cup. The crowd, the kick-off
// wobble and the AI's shot placement all come from one seed, so
// `?seed=N` always paints the same match. Plain mulberry32 — small,
// fast, deterministic.

export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A fixed-length stream of numbers in [0, 1) from a seed. Render code
// asks for a stream per frame instead of keeping a running generator,
// so the picture depends only on (seed, time) and never on frame
// history.
export function rngStream(seed, count) {
  const next = makeRng(seed);
  const out = new Array(count);
  for (let i = 0; i < count; i++) out[i] = next();
  return out;
}

// Deterministic wobble for ambient motion: same seed + same time =
// same offset, so screenshots freeze identically every run.
export function wobble(seed, time, speed, amount) {
  const phase = makeRng(seed * 7919 + 13)() * Math.PI * 2;
  return Math.sin(time * speed + phase) * amount;
}
