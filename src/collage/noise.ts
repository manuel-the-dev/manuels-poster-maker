/** Zufall, der nur von der Position abhängt: gleiche Stelle, gleicher Wert, egal in welchem Streifen gerechnet. */
export function hash(x: number, y: number, seed: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 2147483647)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h = Math.imul(h ^ (h >>> 15), 1911520717)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** Weiches Rauschen zwischen Gitterpunkten, 0 bis 1 */
export function smooth(x: number, y: number, seed: number): number {
  const xi = Math.floor(x), yi = Math.floor(y)
  let fx = x - xi, fy = y - yi
  fx = fx * fx * (3 - 2 * fx)
  fy = fy * fy * (3 - 2 * fy)
  const a = hash(xi, yi, seed), b = hash(xi + 1, yi, seed), c = hash(xi, yi + 1, seed), d = hash(xi + 1, yi + 1, seed)
  return a + (b - a) * fx + (c - a + (a - b - c + d) * fx) * fy
}

export function rng(seed: number) {
  let i = 0
  return () => hash(++i, 77, seed * 7919 + 13)
}
