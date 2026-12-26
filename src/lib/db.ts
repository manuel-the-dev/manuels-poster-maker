import { emptyDoc } from '../store'
import type { AlbumDoc } from '../poster/types'
import { addImage, assets } from './image'

/** Projekte und Originalbilder liegen in der Datenbank dieses Browsers (IndexedDB). */
export interface Project { id: string; doc: AlbumDoc; updated: number; thumb: string }

let opening: Promise<IDBDatabase> | null = null
const open = () => (opening ??= new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open('musikposter', 1)
  r.onupgradeneeded = () => {
    r.result.createObjectStore('projects', { keyPath: 'id' })
    r.result.createObjectStore('images')
    r.result.createObjectStore('meta')
  }
  r.onsuccess = () => ok(r.result)
  r.onerror = () => { opening = null; no(r.error) }
}))

type Store = 'projects' | 'images' | 'meta'
async function tx<T>(stores: Store[], mode: IDBTransactionMode, run: (s: (n: Store) => IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  const t = (await open()).transaction(stores, mode)
  return new Promise((ok, no) => {
    const r = run((n) => t.objectStore(n))
    t.oncomplete = () => ok(r?.result as T)
    t.onerror = t.onabort = () => no(t.error)
  })
}

/** Alle Bilder eines Dokuments: Cover, Fotos und Masken */
const imageIds = (d?: AlbumDoc) => [...new Set([d?.coverId, ...(d?.collage?.figures ?? []).flatMap((f) => [f.imageId, f.maskId])])].filter((x): x is string => !!x)

async function putImages(doc: AlbumDoc) {
  for (const id of imageIds(doc)) {
    const a = assets.get(id)
    if (!a || (await tx<IDBValidKey | undefined>(['images'], 'readonly', (s) => s('images').getKey(id)))) continue
    // Als Rohdaten statt Blob: Safari verliert Blobs in IndexedDB gelegentlich.
    const data = await a.blob.arrayBuffer()
    await tx(['images'], 'readwrite', (s) => s('images').put({ data, type: a.blob.type }, id))
  }
}

/** Felder ergänzen, die es in älteren Fassungen noch nicht gab */
const complete = (d: AlbumDoc): AlbumDoc => ({
  ...emptyDoc, ...d, titleStyle: { ...emptyDoc.titleStyle, ...d.titleStyle }, sign: { ...emptyDoc.sign, ...d.sign }, backdrop: { ...emptyDoc.backdrop, ...d.backdrop },
  collage: { ...emptyDoc.collage, ...d.collage, extras: d.collage?.extras ?? [], backdrop: { ...emptyDoc.backdrop, ...d.collage?.backdrop } },
})

/** Lädt die Originalbilder eines Dokuments in den Speicher und ergänzt Felder älterer Fassungen. */
async function revive(doc: AlbumDoc): Promise<AlbumDoc> {
  const full = complete(doc)
  for (const id of imageIds(full)) {
    if (assets.has(id)) continue
    const raw = await tx<{ data: ArrayBuffer; type: string } | undefined>(['images'], 'readonly', (s) => s('images').get(id))
    if (raw) await addImage(new Blob([raw.data], { type: raw.type }), id)
  }
  return outlined(present(full))
}

/** Ergänzt fehlende Umrisse. */
async function outlined(ok: AlbumDoc): Promise<AlbumDoc> {
  // Ältere Collagen kennen den Umriss der Personen noch nicht; ohne ihn verdecken sie sich.
  if (ok.collage.figures.some((f) => !f.sil)) {
    const { analyse } = await import('../collage/segment')
    const figures = await Promise.all(ok.collage.figures.map(async (f) => (f.sil ? f : { ...f, sil: await analyse(f.imageId, f.maskId).then((a) => a.sil, () => undefined) })))
    return { ...ok, collage: { ...ok.collage, figures } }
  }
  return ok
}

/** Verweise auf Bilder entfernen, die es nicht mehr gibt */
const present = (d: AlbumDoc): AlbumDoc => ({
  ...d, coverId: d.coverId && assets.has(d.coverId) ? d.coverId : null,
  collage: { ...d.collage, figures: d.collage.figures.filter((f) => assets.has(f.imageId) && (!f.maskId || assets.has(f.maskId))) },
})

function thumb(doc: AlbumDoc): string {
  const c = document.createElement('canvas')
  c.width = c.height = 120
  const g = c.getContext('2d')!
  const put = (src: CanvasImageSource, w: number, h: number) => { const s = Math.min(w, h); g.drawImage(src, (w - s) / 2, (h - s) / 2, s, s, 0, 0, 120, 120) }
  if (doc.mode === 'collage') {
    const stage = document.querySelector<HTMLCanvasElement>('canvas[data-stage]')
    if (!stage?.width) return ''
    put(stage, stage.width, stage.height)
    return c.toDataURL('image/jpeg', 0.8)
  }
  const img = document.querySelector<HTMLImageElement>('.cover .thumb img')
  if (!doc.coverId || !img?.complete || !img.naturalWidth) return ''
  put(img, img.naturalWidth, img.naturalHeight)
  return c.toDataURL('image/jpeg', 0.8)
}

export async function saveProject(doc: AlbumDoc) {
  await putImages(doc)
  await tx(['projects'], 'readwrite', (s) => s('projects').put({ id: doc.id, doc, updated: Date.now(), thumb: thumb(doc) } satisfies Project))
}

export const listProjects = async () =>
  (await tx<Project[]>(['projects'], 'readonly', (s) => s('projects').getAll())).sort((a, b) => b.updated - a.updated)

export const openProject = (p: Project) => revive(p.doc)

export const deleteProject = (id: string) => tx(['projects'], 'readwrite', (s) => s('projects').delete(id))

/** Arbeitsstand, damit nach dem Neuladen der Seite nichts weg ist. */
export async function saveDraft(doc: AlbumDoc) {
  await putImages(doc)
  await tx(['meta'], 'readwrite', (s) => s('meta').put(doc, 'draft'))
}

export async function loadDraft(): Promise<AlbumDoc | null> {
  const doc = await tx<AlbumDoc | undefined>(['meta'], 'readonly', (s) => s('meta').get('draft'))
  await cleanImages(doc)
  return doc ? revive(doc) : null
}

/** Entfernt Bilder, die kein Projekt mehr braucht. Nur beim Start, solange kein Rückgängig darauf verweist. */
async function cleanImages(draft?: AlbumDoc) {
  const used = new Set([...imageIds(draft), ...(await listProjects()).flatMap((p) => imageIds(p.doc))])
  const keys = await tx<IDBValidKey[]>(['images'], 'readonly', (s) => s('images').getAllKeys())
  const old = keys.filter((k) => !used.has(k as string))
  if (old.length) await tx(['images'], 'readwrite', (s) => { old.forEach((k) => s('images').delete(k)) })
}

/** Ganzes Projekt samt Originalbildern als eine Datei. */
export async function toFile(doc: AlbumDoc): Promise<Blob> {
  const images: Record<string, string> = {}
  for (const id of imageIds(doc)) {
    const a = assets.get(id)
    if (a) images[id] = await new Promise<string>((ok, no) => {
      const r = new FileReader()
      r.onload = () => ok(r.result as string)
      r.onerror = () => no(r.error)
      r.readAsDataURL(a.blob)
    })
  }
  return new Blob([JSON.stringify({ app: 'musikposter', version: 2, doc, images })], { type: 'application/json' })
}

export async function fromFile(file: File): Promise<AlbumDoc> {
  const bad = new Error('Das ist keine Datei von Manuels Poster Maker.')
  let d: { app?: string; doc?: AlbumDoc; image?: string | null; images?: Record<string, string> }
  try { d = JSON.parse(await file.text()) } catch { throw bad }
  if (d?.app !== 'musikposter' || !d.doc || !Array.isArray(d.doc.tracks) || !Array.isArray(d.doc.palette)) throw bad
  const doc = { ...complete(d.doc), id: crypto.randomUUID() }
  // Fassung 1 kannte nur das Cover.
  const images = d.images ?? (d.image && doc.coverId ? { [doc.coverId]: d.image } : {})
  for (const [id, url] of Object.entries(images))
    if (!assets.has(id) && typeof url === 'string' && url.startsWith('data:image/')) await addImage(await (await fetch(url)).blob(), id)
  return outlined(present(doc))
}
