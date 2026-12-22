/** Power spectrum of the first power-of-two samples, Hann windowed: `power[bin]` sits at `bin * binHz`. */
export function powerSpectrum(samples: Float32Array, sampleRate: number): { power: Float64Array; binHz: number } {
  const n = 2 ** Math.floor(Math.log2(samples.length));
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let i = 0, j = 0; i < n; i++) {
    re[j] = samples[i]! * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n));
    let bit = n >> 1;
    while (j & bit) { j ^= bit; bit >>= 1; }
    j |= bit;
  }
  for (let size = 2; size <= n; size *= 2) {
    const turn = (-2 * Math.PI) / size;
    for (let k = 0; k < size / 2; k++) {
      const c = Math.cos(turn * k);
      const s = Math.sin(turn * k);
      for (let a = k; a < n; a += size) {
        const b = a + size / 2;
        const x = re[b]! * c - im[b]! * s;
        const y = re[b]! * s + im[b]! * c;
        re[b] = re[a]! - x; im[b] = im[a]! - y;
        re[a] = re[a]! + x; im[a] = im[a]! + y;
      }
    }
  }
  return { power: re.slice(0, n / 2).map((x, i) => x * x + im[i]! * im[i]!), binHz: sampleRate / n };
}
