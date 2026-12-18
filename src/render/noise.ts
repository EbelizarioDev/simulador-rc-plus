/** Seeded, tileable value noise for the airfield. Never shares state with the physics. */
export function variation(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

export function noiseTile(seed: number, size = 256): (u: number, v: number) => number {
  const next = variation(seed);
  const table = Float32Array.from({ length: size * size }, next);
  const wrap = (i: number) => (i % size + size) % size;
  return (u, v) => {
    const i = Math.floor(u), j = Math.floor(v);
    const left = wrap(i), right = wrap(i + 1);
    const top = wrap(j) * size, bottom = wrap(j + 1) * size;
    const x = u - i, y = v - j;
    const fx = x * x * (3 - 2 * x), fy = y * y * (3 - 2 * y);
    return (1 - fy) * (table[top + left]! * (1 - fx) + table[top + right]! * fx)
      + fy * (table[bottom + left]! * (1 - fx) + table[bottom + right]! * fx);
  };
}

/** Sum whole periods for seamless repeats. Coordinates run from 0 to 1. */
export function layeredNoise(seed: number, period: number, layers: number, gain = .5) {
  const fields = Array.from({ length: layers }, (_, i) => ({
    sample: noiseTile(seed + i * 1237, period << i), scale: period << i, weight: gain ** i,
  }));
  const total = fields.reduce((sum, layer) => sum + layer.weight, 0);
  return (u: number, v: number) => {
    let sum = 0;
    for (const { sample, scale, weight } of fields) sum += weight * sample(u * scale, v * scale);
    return sum / total;
  };
}
