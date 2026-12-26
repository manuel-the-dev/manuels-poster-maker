/**
 * Schreibt ein PNG streifenweise. So passt auch A1 mit 300 dpi (70 Megapixel) in den Speicher,
 * und die Größengrenzen der Browser-Leinwand spielen keine Rolle.
 */
const table = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(data.length + 12)
  const v = new DataView(out.buffer)
  v.setUint32(0, data.length)
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i)
  out.set(data, 8)
  let c = 0xffffffff
  for (let i = 4; i < out.length - 4; i++) c = table[(c ^ out[i]) & 255] ^ (c >>> 8)
  v.setUint32(out.length - 4, (c ^ 0xffffffff) >>> 0)
  return out
}

/** Wählt je Zeile den Filter mit der kleinsten Summe (übliches PNG-Verfahren). */
export function filterRow(cur: Uint8Array, prev: Uint8Array, tmp: Uint8Array[], out: Uint8Array, at: number, bpp = 3) {
  const n = cur.length
  const [sub, up, pae] = tmp
  let s0 = 0, s1 = 0, s2 = 0, s4 = 0
  for (let i = 0; i < n; i++) {
    const x = cur[i], a = i >= bpp ? cur[i - bpp] : 0, b = prev[i], c = i >= bpp ? prev[i - bpp] : 0
    const pa = b > c ? b - c : c - b, pb = a > c ? a - c : c - a, q = a + b - 2 * c, pc = q < 0 ? -q : q
    const v1 = (x - a) & 255, v2 = (x - b) & 255, v4 = (x - (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255
    sub[i] = v1; up[i] = v2; pae[i] = v4
    s0 += x < 128 ? x : 256 - x
    s1 += v1 < 128 ? v1 : 256 - v1
    s2 += v2 < 128 ? v2 : 256 - v2
    s4 += v4 < 128 ? v4 : 256 - v4
  }
  const m = Math.min(s0, s1, s2, s4)
  const [type, row] = m === s2 ? [2, up] : m === s0 ? [0, cur] : m === s1 ? [1, sub] : [4, pae]
  out[at] = type
  out.set(row, at + 1)
}

/** Nimmt Bildzeilen entgegen, filtert und komprimiert sie verlustfrei. Dasselbe Format nutzen PNG und PDF. */
export class RowDeflater {
  private prev: Uint8Array
  private cur: Uint8Array
  private tmp: Uint8Array[]
  private z = new CompressionStream('deflate')
  private writer = this.z.writable.getWriter()
  private collected: Promise<void>

  constructor(private width: number, private bpp: 1 | 3, onData: (d: Uint8Array) => void) {
    const n = width * bpp
    this.prev = new Uint8Array(n)
    this.cur = new Uint8Array(n)
    this.tmp = [0, 1, 2].map(() => new Uint8Array(n))
    const reader = this.z.readable.getReader()
    this.collected = (async () => {
      for (;;) {
        const { done, value } = await reader.read()
        if (done) return
        onData(value)
      }
    })()
  }

  /** px: RGBA-Zeilen; bei bpp = 1 wird nur die Deckkraft geschrieben. */
  async push(px: Uint8ClampedArray, rows: number) {
    const { width, bpp } = this, n = width * bpp
    const out = new Uint8Array(rows * (n + 1))
    for (let r = 0; r < rows; r++) {
      const { cur } = this
      let i = r * width * 4
      if (bpp === 3) for (let o = 0; o < n; i += 4, o += 3) { cur[o] = px[i]; cur[o + 1] = px[i + 1]; cur[o + 2] = px[i + 2] }
      else for (let o = 0; o < n; i += 4, o++) cur[o] = px[i + 3]
      filterRow(cur, this.prev, this.tmp, out, r * (n + 1), bpp)
      this.cur = this.prev
      this.prev = cur
    }
    await this.writer.write(out as BufferSource as never)
  }

  async finish() { await this.writer.close(); await this.collected }
}

export type Strip = (y: number, rows: number) => Uint8ClampedArray

export async function encodePng(width: number, height: number, dpi: number, strip: Strip, rows: number, progress: (p: number) => void): Promise<Blob> {
  const head = new Uint8Array(13)
  const hv = new DataView(head.buffer)
  hv.setUint32(0, width)
  hv.setUint32(4, height)
  head.set([8, 2, 0, 0, 0], 8) // 8 Bit, RGB
  const phys = new Uint8Array(9)
  const pv = new DataView(phys.buffer)
  const ppm = Math.round(dpi / 0.0254)
  pv.setUint32(0, ppm)
  pv.setUint32(4, ppm)
  phys[8] = 1

  const parts: Uint8Array[] = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('sRGB', new Uint8Array([0])), chunk('pHYs', phys),
  ]
  const z = new RowDeflater(width, 3, (d) => parts.push(chunk('IDAT', d)))
  for (let y = 0; y < height; y += rows) {
    const h = Math.min(rows, height - y)
    await z.push(strip(y, h), h)
    progress((y + h) / height)
    await new Promise((r) => setTimeout(r)) // Oberfläche atmen lassen
  }
  await z.finish()
  parts.push(chunk('IEND', new Uint8Array(0)))
  return new Blob(parts as BlobPart[], { type: 'image/png' })
}
