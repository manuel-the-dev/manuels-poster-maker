import { FilesetResolver, ImageSegmenter } from '@mediapipe/tasks-vision'
import visionJs from '@mediapipe/tasks-vision/wasm/vision_wasm_module_internal.js?url'
import visionWasm from '@mediapipe/tasks-vision/wasm/vision_wasm_module_internal.wasm?url'
import ortWasm from '../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url'
import ortJs from '../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs?url'
import * as ort from 'onnxruntime-web/wasm'
import { combine, faceBox, levels, spread, widest } from './matte'

/**
 * Freistellen im Browser, in einem eigenen Thread. Ein Modell erkennt Personen und ihre Teile (Haut, Haar, Kleidung),
 * ein zweites zieht auf dem Ausschnitt die feine Kante. Fotos verlassen das Gerät nicht, geladen werden nur die Modelle.
 */
const PARTS = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite'
const EDGE = 'https://huggingface.co/Xenova/modnet/resolve/main/onnx/model_fp16.onnx'

type Say = (p: { load: number }) => void

/** Lädt eine Datei mit Fortschritt */
async function fetchAll(url: string, size: number, on: (n: number) => void): Promise<Uint8Array> {
  const r = await fetch(url)
  if (!r.ok || !r.body) throw new Error(`Modell: Antwort ${r.status}`)
  const parts: Uint8Array[] = [], reader = r.body.getReader()
  let n = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    parts.push(value)
    n += value.length
    on(Math.min(1, n / size))
  }
  const all = new Uint8Array(n)
  let at = 0
  for (const p of parts) { all.set(p, at); at += p.length }
  return all
}

let ready: Promise<{ parts: ImageSegmenter; edge: ort.InferenceSession }> | null = null
function load(say: Say) {
  return (ready ??= (async () => {
    const got = [0, 0], on = (i: number) => (v: number) => { got[i] = v; say({ load: (got[0] * 16.4 + got[1] * 13) / 29.4 }) }
    const [a, b] = await Promise.all([fetchAll(PARTS, 16371837, on(0)), fetchAll(EDGE, 12984781, on(1))])
    ort.env.wasm.wasmPaths = { mjs: ortJs, wasm: ortWasm }
    ort.env.wasm.numThreads = !import.meta.env.DEV && self.crossOriginIsolated ? Math.min(6, Math.max(1, (navigator.hardwareConcurrency || 2) - 1)) : 1
    const fileset = { ...(await FilesetResolver.forVisionTasks('', true)), wasmLoaderPath: visionJs, wasmBinaryPath: visionWasm }
    const [parts, edge] = await Promise.all([
      ImageSegmenter.createFromOptions(fileset, { baseOptions: { modelAssetBuffer: a, delegate: 'CPU' }, runningMode: 'IMAGE', outputCategoryMask: false, outputConfidenceMasks: true, canvas: new OffscreenCanvas(1, 1) }),
      ort.InferenceSession.create(b, { executionProviders: ['wasm'] }),
    ])
    return { parts, edge }
  })().catch((e: unknown) => { ready = null; throw e }))
}

interface Box { x: number; y: number; w: number; h: number }
/** Beide Modelle bekommen denselben Ausschnitt; die Körperteile kommen in Eingabegröße zurück. */
const S = 512

function part(img: ImageBitmap, b: Box, size: number) {
  const c = new OffscreenCanvas(size, size), g = c.getContext('2d', { willReadFrequently: true })!
  g.imageSmoothingQuality = 'high'
  g.drawImage(img, b.x, b.y, b.w, b.h, 0, 0, size, size)
  return { c, g }
}

async function cut(img: ImageBitmap, say: Say) {
  const { parts, edge } = await load(say)
  const classes = (b: Box) => {
    const r = parts.segment(part(img, b, S).c)
    const m = r.confidenceMasks!.map((x) => x.getAsFloat32Array().slice())
    r.close()
    return m
  }
  const whole = { x: 0, y: 0, w: img.width, h: img.height }
  const rough = spread(classes(whole)[0].map((v) => 1 - v), S)
  if (!rough) return null
  const crop = (pad: number): Box => {
    const x = Math.max(0, Math.floor((rough.x - rough.w * pad) * img.width)), y = Math.max(0, Math.floor((rough.y - rough.h * pad) * img.height))
    return { x, y, w: Math.min(img.width - x, Math.ceil(rough.w * (1 + 2 * pad) * img.width)), h: Math.min(img.height - y, Math.ceil(rough.h * (1 + 2 * pad) * img.height)) }
  }
  const matte = async (b: Box, even: boolean) => {
    const raw = part(img, b, S).g.getImageData(0, 0, S, S).data, px = even ? levels(raw) : raw, input = new Float32Array(3 * S * S)
    for (let i = 0; i < S * S; i++) for (let k = 0; k < 3; k++) input[k * S * S + i] = px[i * 4 + k] / 127.5 - 1
    const t = new ort.Tensor('float32', input, [1, 3, S, S]), out = await edge.run({ [edge.inputNames[0]]: t })
    return out[edge.outputNames[0]].data as Float32Array
  }
  // Um die Person herum etwas Luft lassen, dann genauer hinsehen: eng für feine Kanten, weiter weg
  // für den Zusammenhang, einmal davon ohne Farbausgleich. Was ein Blick übersieht, bringt der andere mit.
  const b = crop(0.12), mid = crop(0.25), far = crop(0.45), near = classes(b)
  let fine = widest(await matte(b, true), await matte(far, true), b, far, S)
  fine = widest(fine, await matte(mid, false), b, mid, S)
  const alpha = combine(fine, near, S, S)
  if (!alpha) return null
  const m = new OffscreenCanvas(S, S), g = m.getContext('2d')!, d = g.createImageData(S, S)
  for (let i = 0; i < S * S; i++) { d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = 255; d.data[i * 4 + 3] = alpha[i] * 255 }
  g.putImageData(d, 0, 0)
  const full = new OffscreenCanvas(img.width, img.height), f = full.getContext('2d')!
  f.imageSmoothingQuality = 'high'
  f.drawImage(m, b.x, b.y, b.w, b.h)
  const q = faceBox(near[3], S)
  const face = q && { x: (b.x + q.x * b.w) / img.width, y: (b.y + q.y * b.h) / img.height, w: (q.w * b.w) / img.width, h: (q.h * b.h) / img.height }
  return { mask: full.transferToImageBitmap(), face }
}

self.onmessage = async (e: MessageEvent<{ id: number; img?: ImageBitmap }>) => {
  const { id, img } = e.data
  const say: Say = (p) => self.postMessage({ id, ...p })
  try {
    if (!img) { await load(say); self.postMessage({ id, done: true }); return }
    const r = await cut(img, say)
    img.close()
    if (r) self.postMessage({ id, done: true, ...r }, { transfer: [r.mask] })
    else self.postMessage({ id, done: true, empty: true })
  } catch (err) { self.postMessage({ id, error: (err as Error)?.message || String(err) }) }
}
