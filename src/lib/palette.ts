/** Farbpalette per k-Means im OKLab-Farbraum: Abstände entsprechen dort der Wahrnehmung. */
type V = [number, number, number]

const lin = (c: number) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }
const gam = (c: number) => Math.round(255 * Math.min(1, Math.max(0, c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)))

function toLab(r: number, g: number, b: number): V {
  const R = lin(r), G = lin(g), B = lin(b)
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B)
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B)
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B)
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]
}

function toHex([L, a, b]: V) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
  return '#' + rgb.map((c) => gam(c).toString(16).padStart(2, '0')).join('')
}

const dist = (a: V, b: V) => Math.hypot(a[0] - b[0], 1.6 * (a[1] - b[1]), 1.6 * (a[2] - b[2]))
const chroma = (v: V) => Math.hypot(v[1], v[2])

export function extractPalette(data: Uint8ClampedArray, count = 5): string[] {
  const px: V[] = []
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 128) px.push(toLab(data[i], data[i + 1], data[i + 2]))
  if (!px.length) return []

  // Start: jeweils der am weitesten entfernte Punkt. Immer dasselbe Ergebnis fürs selbe Bild.
  const mean = px.reduce<V>((s, p) => [s[0] + p[0] / px.length, s[1] + p[1] / px.length, s[2] + p[2] / px.length], [0, 0, 0])
  let centers: V[] = [mean]
  const near = px.map((p) => dist(p, mean))
  while (centers.length < 12) {
    const c = px[near.indexOf(Math.max(...near))]
    centers.push(c)
    px.forEach((p, i) => { near[i] = Math.min(near[i], dist(p, c)) })
  }
  let weight: number[] = []
  for (let it = 0; it < 14; it++) {
    const sum = centers.map(() => [0, 0, 0, 0])
    for (const p of px) {
      let k = 0, best = Infinity
      centers.forEach((c, i) => { const d = dist(p, c); if (d < best) { best = d; k = i } })
      sum[k][0] += p[0]; sum[k][1] += p[1]; sum[k][2] += p[2]; sum[k][3]++
    }
    weight = sum.map((s) => s[3] / px.length)
    centers = sum.map((s, i) => (s[3] ? [s[0] / s[3], s[1] / s[3], s[2] / s[3]] : centers[i]))
  }

  // Auswahl: Fläche zählt, kräftige Farben zählen mehr, Ähnliches wird übersprungen.
  const pool = centers.map((c, i) => ({ c, s: Math.sqrt(weight[i]) * (0.35 + 4 * chroma(c)), w: weight[i] })).filter((x) => x.w > 0.004)
  const pick: V[] = []
  for (const minGap of [0.14, 0.08, 0.04]) {
    while (pick.length < count) {
      const cand = pool.filter((x) => pick.every((q) => dist(q, x.c) > minGap)).sort((a, b) => b.s - a.s)[0]
      if (!cand) break
      pick.push(cand.c)
    }
  }
  return pick.sort((a, b) => a[0] - b[0]).map(toHex)
}
