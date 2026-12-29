import type { Font } from 'fontkit'
import { PDFDocument, PDFName, PDFNumber, PDFRawStream, PDFRef, PDFString, type PDFImage } from 'pdf-lib'
import { CODE_W } from '../music/spotify'
import { fontFile, shape } from '../poster/fonts'
import { paintFigures, paintGround, reach, sideReach, type Sources, type View } from '../collage/paint'
import { originals } from './originals'
import { strips } from './png'
import { RowDeflater } from './pngEncoder'
import { withBleed } from '../poster/formats'
import type { ImageAsset, Scene, SceneItem } from '../poster/types'

const PT = 72 / 25.4
const f = (v: number) => String(Math.round(v * 10000) / 10000)
const hex4 = (v: number) => v.toString(16).padStart(4, '0').toUpperCase()

/** Wo das ganze Bild liegen muss, damit sein Ausschnitt genau die Fläche des Elements füllt */
export function wholeImage({ x, y, w, h, crop }: Pick<Extract<SceneItem, { kind: 'image' }>, 'x' | 'y' | 'w' | 'h' | 'crop'>) {
  if (!crop) return { x, y, w, h }
  const W = w / crop.w, H = h / crop.h
  return { x: x - crop.x * W, y: y - crop.y * H, w: W, h: H }
}

/** PDF in exakter Endgröße: Text als echter Text mit eingebetteter Schrift, Cover aus dem Original. */
export async function renderPdf(input: Scene, bleed: number, get: (id: string) => ImageAsset | undefined, meta: { title: string; author: string }, progress: (p: number) => void = () => {}): Promise<Blob> {
  const scene = withBleed(input, bleed)
  const pdf = await PDFDocument.create()
  pdf.setTitle(meta.title)
  if (meta.author) pdf.setAuthor(meta.author)
  pdf.setCreator('Musikposter')
  const pw = (scene.width + 2 * bleed) * PT, ph = (scene.height + 2 * bleed) * PT
  const page = pdf.addPage([pw, ph])
  const trim = [bleed * PT, bleed * PT, scene.width * PT, scene.height * PT] as const
  page.setTrimBox(...trim)
  page.setBleedBox(0, 0, pw, ph)

  const X = (mm: number) => (mm + bleed) * PT
  const Y = (mm: number) => ph - (mm + bleed) * PT
  const rgb = (h: string) => [1, 3, 5].map((i) => f(parseInt(h.slice(i, i + 2), 16) / 255)).join(' ')

  const fonts = new Map<Font, { name: string; used: Map<number, number[]> }>()
  const images = new Map<string, { name: string; image: PDFRef }>()
  const ops: string[] = []

  const src = scene.collage ? await originals(scene, get) : null
  for (const it of scene.items) {
    if (it.kind === 'layer') {
      const l = await embedLayer(pdf, scene, bleed, it.layer, src!, (p) => progress(it.layer === 'grund' ? p / 2 : 0.5 + p / 2))
      if (!l) continue
      const name = `Im${images.size}`
      images.set(`layer ${it.layer}`, { name, image: l.ref })
      ops.push(`q ${f(l.w * PT)} 0 0 ${f(l.h * PT)} ${f(X(l.x))} ${f(Y(l.y + l.h))} cm /${name} Do Q`)
    } else if (it.kind === 'rect') {
      const box = `${f(X(it.x))} ${f(Y(it.y + it.h))} ${f(it.w * PT)} ${f(it.h * PT)} re`
      if (it.fill) ops.push(`${rgb(it.fill)} rg ${box} f`)
      if (it.stroke) ops.push(`${rgb(it.stroke)} RG ${f((it.strokeWidth ?? 0.1) * PT)} w ${box} S`)
    } else if (it.kind === 'path') {
      const k = it.w / CODE_W
      const cmd = it.d.replace(/([MLCZ])([^MLCZ]*)/g, (_, c: string, a: string) => {
        const v = (a.match(/-?[\d.]+/g) ?? []).map(Number)
        const size = c === 'C' ? 6 : 2
        if (c === 'Z') return 'h '
        let out = ''
        for (let i = 0; i < v.length; i += size) {
          const p = v.slice(i, i + size).map((n, j) => f(j % 2 ? Y(it.y + n * k) : X(it.x + n * k))).join(' ')
          out += `${p} ${c === 'C' ? 'c' : c === 'M' && i === 0 ? 'm' : 'l'} `
        }
        return out
      })
      ops.push(`${rgb(it.fill)} rg ${cmd}f`)
    } else if (it.kind === 'image') {
      const asset = get(it.assetId)
      if (!asset) throw new Error('Das Cover fehlt.')
      if (!images.has(it.assetId)) images.set(it.assetId, { name: `Im${images.size}`, image: await embedImage(pdf, asset) })
      // Ausschnitt: das ganze Bild größer setzen und auf die sichtbare Fläche beschneiden
      const p = wholeImage(it), clip = it.crop ? `${f(X(it.x))} ${f(Y(it.y + it.h))} ${f(it.w * PT)} ${f(it.h * PT)} re W n ` : ''
      ops.push(`q ${clip}${f(p.w * PT)} 0 0 ${f(p.h * PT)} ${f(X(p.x))} ${f(Y(p.y + p.h))} cm /${images.get(it.assetId)!.name} Do Q`)
    } else {
      const { glyphs } = shape(it.text, it.font, it.tnum)
      for (let i = 0; i < glyphs.length;) {
        const font = glyphs[i].font
        if (!fonts.has(font)) fonts.set(font, { name: `F${fonts.size}`, used: new Map() })
        const { name, used } = fonts.get(font)!
        const start = i
        let tj = ''
        for (; i < glyphs.length && glyphs[i].font === font; i++) {
          const g = glyphs[i], next = glyphs[i + 1]
          used.set(g.id, g.cps)
          tj += `<${hex4(g.id)}>`
          if (next?.font === font) {
            // Unterschneidung und Laufweite als Korrektur zur normalen Zeichenbreite.
            const natural = font.getGlyph(g.id).advanceWidth / font.unitsPerEm
            const adj = (natural - (next.x - g.x + it.tracking)) * 1000
            if (Math.abs(adj) > 0.01) tj += f(adj)
          }
        }
        const along = (glyphs[start].x + start * it.tracking) * it.size
        const [x, y] = it.up ? [it.x, it.y - along] : [it.x + along, it.y]
        const sl = f(it.slant ?? 0), bold = it.weight ? `${rgb(it.fill)} RG ${f(it.weight * it.size * PT)} w 1 j 2 Tr` : '0 Tr'
        ops.push(`BT ${rgb(it.fill)} rg ${bold} /${name} ${f(it.size * PT)} Tf ${it.up ? `0 1 -1 ${sl}` : `1 0 ${sl} 1`} ${f(X(x))} ${f(Y(y))} Tm [${tj}] TJ ET`)
      }
    }
  }

  src?.free()

  const ctx = pdf.context
  const fontRes: Record<string, PDFRef> = {}
  for (const [font, { name, used }] of fonts) fontRes[name] = embedFont(pdf, font, used)
  const imageRes: Record<string, PDFRef> = {}
  for (const { name, image } of images.values()) imageRes[name] = image
  page.node.set(PDFName.of('Resources'), ctx.obj({ Font: fontRes, XObject: imageRes }))
  page.node.set(PDFName.of('Contents'), ctx.register(ctx.flateStream(ops.join('\n'))))
  return new Blob([(await pdf.save()) as BlobPart], { type: 'application/pdf' })
}

/** Ganze Schriftdatei als CID-Schrift: Glyphen werden direkt angesprochen, Text bleibt kopierbar. */
function embedFont(pdf: PDFDocument, font: Font, used: Map<number, number[]>): PDFRef {
  const ctx = pdf.context
  const k = 1000 / font.unitsPerEm
  const bytes = fontFile(font)
  const file = ctx.register(ctx.flateStream(bytes, { Length1: bytes.length }))
  const BaseFont = font.postscriptName
  const b = font.bbox
  const FontDescriptor = ctx.register(ctx.obj({
    Type: 'FontDescriptor', FontName: BaseFont, Flags: 4, FontBBox: [b.minX * k, b.minY * k, b.maxX * k, b.maxY * k],
    ItalicAngle: 0, Ascent: font.ascent * k, Descent: font.descent * k, CapHeight: font.capHeight * k, StemV: 80, FontFile2: file,
  }))
  const ids = [...used.keys()].sort((a, c) => a - c)
  const W = ctx.obj(ids.flatMap((id) => [PDFNumber.of(id), ctx.obj([font.getGlyph(id).advanceWidth * k])]) as never)
  const cid = ctx.register(ctx.obj({
    Type: 'Font', Subtype: 'CIDFontType2', BaseFont, CIDToGIDMap: 'Identity', DW: 1000, W, FontDescriptor,
    CIDSystemInfo: { Registry: PDFString.of('Adobe'), Ordering: PDFString.of('Identity'), Supplement: 0 },
  }))
  const pairs = ids.filter((id) => used.get(id)!.length).map((id) => {
    const s = String.fromCodePoint(...used.get(id)!)
    return `<${hex4(id)}> <${Array.from({ length: s.length }, (_, i) => hex4(s.charCodeAt(i))).join('')}>`
  })
  let map = '/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n'
  for (let i = 0; i < pairs.length; i += 100) {
    const part = pairs.slice(i, i + 100)
    map += `${part.length} beginbfchar\n${part.join('\n')}\nendbfchar\n`
  }
  map += 'endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend'
  return ctx.register(ctx.obj({ Type: 'Font', Subtype: 'Type0', BaseFont, Encoding: 'Identity-H', DescendantFonts: [cid], ToUnicode: ctx.register(ctx.flateStream(map)) }))
}

/** Rechnet eine Bildebene der Collage mit 300 dpi und legt sie verlustfrei ins PDF; Figuren mit Deckkraftmaske. */
async function embedLayer(pdf: PDFDocument, scene: Scene, bleed: number, layer: 'grund' | 'figuren', src: Sources, progress: (p: number) => void) {
  const c = scene.collage!
  let x0 = -bleed, y0 = -bleed, x1 = scene.width + bleed, y1 = scene.height + bleed
  if (layer === 'figuren') {
    if (!c.figures.length) return null
    // Nur den Bereich einbetten, in dem Figuren stehen
    const more = sideReach(c.look) * c.u, r = c.figures.map((p) => ({ ...p, d: Math.hypot(p.w, p.h) / 2 + more }))
    if (!c.floor) {
      x0 = Math.max(x0, Math.min(...r.map((p) => p.cx - p.d))); x1 = Math.min(x1, Math.max(...r.map((p) => p.cx + p.d)))
      y1 = Math.min(y1, c.clipY + 0.5, Math.max(...r.map((p) => p.cy + p.d)))
    }
    y0 = Math.max(y0, Math.min(...r.map((p) => p.cy - p.d)))
    if (x1 <= x0 || y1 <= y0) return null
  }
  const k = 300 / 25.4
  const width = Math.max(1, Math.round((x1 - x0) * k)), height = Math.max(1, Math.round((y1 - y0) * k))
  const kx = width / (x1 - x0), ky = height / (y1 - y0), rows = 512
  const alpha = layer === 'figuren'
  const s = strips(width, Math.min(rows, height), reach(scene, kx), alpha, (g, y, h) => {
    const v: View = { kx, ky, ox: -x0 * kx, oy: -y0 * ky - y, w: width, h }
    if (alpha) paintFigures(g, v, c, src)
    else paintGround(g, v, c, src)
  })
  const color: Uint8Array[] = [], mask: Uint8Array[] = []
  const zc = new RowDeflater(width, 3, (d) => color.push(d)), za = alpha ? new RowDeflater(width, 1, (d) => mask.push(d)) : null
  for (let y = 0; y < height; y += rows) {
    const h = Math.min(rows, height - y), px = s.strip(y, h)
    await Promise.all([zc.push(px, h), za?.push(px, h)])
    progress((y + h) / height)
    await new Promise((r) => setTimeout(r))
  }
  await Promise.all([zc.finish(), za?.finish()])
  s.free()
  const stream = async (parts: Uint8Array[], colors: number, extra = {}) => pdf.context.register(PDFRawStream.of(
    pdf.context.obj({
      Type: 'XObject', Subtype: 'Image', Width: width, Height: height, ColorSpace: colors === 3 ? 'DeviceRGB' : 'DeviceGray', BitsPerComponent: 8,
      Filter: 'FlateDecode', DecodeParms: { Predictor: 15, Colors: colors, BitsPerComponent: 8, Columns: width }, ...extra,
    }), new Uint8Array(await new Blob(parts as BlobPart[]).arrayBuffer())))
  const ref = await stream(color, 3, alpha ? { SMask: await stream(mask, 1) } : {})
  return { ref, x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

async function embedImage(pdf: PDFDocument, asset: ImageAsset): Promise<PDFRef> {
  const bytes = new Uint8Array(await asset.blob.arrayBuffer())
  if (isPlainJpeg(bytes)) {
    // Unverändert übernehmen: kein erneutes Komprimieren.
    const img: PDFImage = await pdf.embedJpg(bytes)
    await img.embed()
    return img.ref
  }
  const bmp = await createImageBitmap(asset.blob)
  const { width, height } = bmp
  const rgb = new Uint8Array(width * height * 3), alpha = new Uint8Array(width * height)
  const rows = 512
  const c = document.createElement('canvas')
  c.width = width
  c.height = Math.min(rows, height)
  const g = c.getContext('2d', { willReadFrequently: true })!
  for (let y = 0; y < height; y += rows) {
    const h = Math.min(rows, height - y)
    g.clearRect(0, 0, width, rows)
    g.drawImage(bmp, 0, -y)
    const d = g.getImageData(0, 0, width, h).data
    for (let i = 0, p = y * width; i < d.length; i += 4, p++) {
      rgb[p * 3] = d[i]; rgb[p * 3 + 1] = d[i + 1]; rgb[p * 3 + 2] = d[i + 2]; alpha[p] = d[i + 3]
    }
  }
  bmp.close()
  const stream = async (data: Uint8Array, space: string, extra = {}) => pdf.context.register(PDFRawStream.of(
    pdf.context.obj({ Type: 'XObject', Subtype: 'Image', Width: width, Height: height, ColorSpace: space, BitsPerComponent: 8, Filter: 'FlateDecode', ...extra }),
    await deflate(data)))
  const mask = alpha.some((a) => a < 255) ? { SMask: await stream(alpha, 'DeviceGray') } : {}
  return stream(rgb, 'DeviceRGB', mask)
}

const deflate = async (d: Uint8Array) =>
  new Uint8Array(await new Response(new Blob([d as BlobPart]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer())

/** JPEG mit drei Farbkanälen, ohne Drehung und ohne fremdes Farbprofil. */
export function isPlainJpeg(b: Uint8Array): boolean {
  if (b[0] !== 0xff || b[1] !== 0xd8) return false
  const ascii = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to))
  let icc = ''
  for (let i = 2; i + 4 < b.length;) {
    if (b[i] !== 0xff) return false
    const marker = b[i + 1]
    if (marker === 0xff) { i++; continue }
    const len = (b[i + 2] << 8) | b[i + 3]
    const at = i + 4, end = i + 2 + len
    if (marker === 0xe1 && ascii(at, at + 4) === 'Exif' && orientation(b, at + 6, end) !== 1) return false
    if (marker === 0xe2 && ascii(at, at + 11) === 'ICC_PROFILE') icc += ascii(at, Math.min(end, at + 4000))
    if (marker === 0xee && ascii(at, at + 5) === 'Adobe' && b[at + 11] !== 1) return false
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      if (b[at + 5] !== 3) return false
    }
    if (marker === 0xda) return !icc || /s\0?R\0?G\0?B/.test(icc)
    i = end
  }
  return false
}

function orientation(b: Uint8Array, tiff: number, end: number): number {
  const little = b[tiff] === 0x49
  const u16 = (p: number) => (little ? b[p] | (b[p + 1] << 8) : (b[p] << 8) | b[p + 1])
  const u32 = (p: number) => (little ? u16(p) | (u16(p + 2) << 16) : (u16(p) << 16) | u16(p + 2))
  const ifd = tiff + u32(tiff + 4)
  if (ifd + 2 > end) return 1
  for (let i = 0, n = u16(ifd); i < n && ifd + 14 + i * 12 <= end; i++) {
    const p = ifd + 2 + i * 12
    if (u16(p) === 0x0112) return u16(p + 8)
  }
  return 1
}
