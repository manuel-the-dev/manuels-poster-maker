/** Rechenregeln für die Maske, getrennt vom Modell, damit sie sich prüfen lassen. */
export interface Rel { x: number; y: number; w: number; h: number }

/** Zusammenhängende Flächen über einem Grenzwert, größte zuerst */
export function islands(a: ArrayLike<number>, n: number, min: number): number[][] {
  const seen = new Uint8Array(n * n), all: number[][] = []
  for (let s = 0; s < n * n; s++) {
    if (seen[s] || a[s] <= min) continue
    const part = [s]
    seen[s] = 1
    for (let k = 0; k < part.length; k++) {
      const i = part[k], x = i % n
      for (const j of [x > 0 ? i - 1 : -1, x < n - 1 ? i + 1 : -1, i - n, i + n]) if (j >= 0 && j < n * n && !seen[j] && a[j] > min) { seen[j] = 1; part.push(j) }
    }
    all.push(part)
  }
  return all.sort((p, q) => q.length - p.length)
}

function around(parts: number[][], n: number): Rel {
  let x0 = n, y0 = n, x1 = 0, y1 = 0
  for (const p of parts) for (const i of p) { const x = i % n, y = (i / n) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
  return { x: x0 / n, y: y0 / n, w: (x1 - x0 + 1) / n, h: (y1 - y0 + 1) / n }
}

/** Rahmen um die Hauptperson und alle, die ähnlich groß sind; null, wenn niemand da ist */
export function spread(person: ArrayLike<number>, n: number): Rel | null {
  const all = islands(person, n, 0.5)
  if (!all.length || all[0].length < n * n * 0.004) return null
  return around(all.filter((p) => p.length >= all[0].length * 0.3), n)
}

/** Größte Gesichtsfläche; Bart und Stirn gehören dazu, Hals und Hände nicht. */
export function faceBox(skin: ArrayLike<number>, n: number): Rel | null {
  const best = islands(skin, n, 0.5)[0]
  return best && best.length >= n * n * 0.0004 ? around([best], n) : null
}

/**
 * Feine Kante (n × n) und Körperteile (m × m) zu einer Maske verbinden.
 * Klassen: 0 Hintergrund, 1 Haar, 2 Haut, 3 Gesicht, 4 Kleidung, 5 Sonstiges.
 */
export function combine(edge: ArrayLike<number>, parts: ArrayLike<number>[], n: number, m: number): Float32Array | null {
  const k = n / m
  const up = (get: (i: number) => number) => {
    const out = new Float32Array(n * n)
    for (let y = 0; y < n; y++) {
      const fy = Math.min(m - 1, Math.max(0, (y + 0.5) / k - 0.5)), y0 = fy | 0, y1 = Math.min(m - 1, y0 + 1), ty = fy - y0
      for (let x = 0; x < n; x++) {
        const fx = Math.min(m - 1, Math.max(0, (x + 0.5) / k - 0.5)), x0 = fx | 0, x1 = Math.min(m - 1, x0 + 1), tx = fx - x0
        out[y * n + x] = (get(y0 * m + x0) * (1 - tx) + get(y0 * m + x1) * tx) * (1 - ty) + (get(y1 * m + x0) * (1 - tx) + get(y1 * m + x1) * tx) * ty
      }
    }
    return out
  }
  const step = (v: number, a: number, b: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
  const person = up((i) => 1 - parts[0][i]), skin = up((i) => Math.max(parts[1][i], parts[2][i], parts[3][i]))
  let both = 0, sum = 0
  for (let i = 0; i < n * n; i++) if (person[i] > 0.6) { sum++; if (edge[i] > 0.5) both++ }
  // Bei Gruppen verliert das Kantenmodell einzelne Leute; dann zählt die Personenerkennung.
  const weak = both < sum * 0.78
  const a = new Float32Array(n * n)
  for (let i = 0; i < n * n; i++) a[i] = Math.max(edge[i], step(skin[i], 0.5, 0.85), weak ? step(person[i], 0.45, 0.8) : 0)
  const all = islands(a, n, 0.2)
  if (!all.length || all[0].length < n * n * 0.01) return null
  // Hände aus dem Publikum und andere lose Teile weglassen
  const out = new Float32Array(n * n)
  for (const p of all) if (p.length >= all[0].length * 0.3) for (const i of p) out[i] = a[i]
  // Kleine Löcher mitten in der Person schließen
  const gap = out.map((v) => 1 - v)
  for (const p of islands(gap, n, 0.5)) if (p.length < all[0].length * 0.004 && !p.some((i) => i % n === 0 || i % n === n - 1 || i < n || i >= n * (n - 1))) for (const i of p) out[i] = 1
  return out
}

/** Gleicht farbiges Bühnenlicht aus: Jeder Farbkanal nutzt danach den ganzen Umfang. Nur fürs Erkennen, nie fürs Foto. */
export function levels(px: Uint8ClampedArray): Uint8ClampedArray {
  const out = new Uint8ClampedArray(px), total = px.length / 4
  for (let k = 0; k < 3; k++) {
    const h = new Uint32Array(256)
    for (let i = k; i < px.length; i += 4) h[px[i]]++
    let lo = 0, hi = 255, s = 0
    for (; lo < 255 && (s += h[lo]) < total * 0.01; lo++);
    for (s = 0; hi > 0 && (s += h[hi]) < total * 0.01; hi--);
    // Kanäle ohne Zeichnung nicht zu Rauschen aufblasen
    const g = Math.min(2.5, 255 / Math.max(1, hi - lo))
    if (g > 1.05) for (let i = k; i < px.length; i += 4) out[i] = (px[i] - lo) * g
  }
  return out
}

/** Ergänzt die enge Maske um sichere Stellen aus der weiten; beide n × n über verschiedene Ausschnitte. */
export function widest(near: Float32Array, far: Float32Array, b: Rel, f: Rel, n: number): Float32Array {
  const out = new Float32Array(near)
  for (let y = 0; y < n; y++) {
    const v = Math.min(n - 1, Math.max(0, Math.floor(((b.y + ((y + 0.5) / n) * b.h - f.y) / f.h) * n)))
    for (let x = 0; x < n; x++) {
      const u = Math.min(n - 1, Math.max(0, Math.floor(((b.x + ((x + 0.5) / n) * b.w - f.x) / f.w) * n))), a = far[v * n + u]
      if (a > 0.6 && a > out[y * n + x]) out[y * n + x] = a
    }
  }
  return out
}
