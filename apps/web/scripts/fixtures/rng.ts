/** Seeded PRNG (mulberry32) so fixtures are identical on every run. */
export function createRng(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  }
  let state = h >>> 0;

  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  return {
    next,
    range: (min: number, max: number) => min + (max - min) * next(),
    /** Roughly normal, mean 0, standard deviation 1. */
    normal: () => {
      let sum = 0;
      for (let i = 0; i < 6; i++) sum += next();
      return (sum - 3) / Math.sqrt(0.5);
    },
  };
}

export type Rng = ReturnType<typeof createRng>;

export const round = (value: number, decimals: number) => {
  const f = 10 ** decimals;
  const r = Math.round(value * f) / f;
  return Object.is(r, -0) ? 0 : r;
};

export const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));
