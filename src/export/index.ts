import { paintScene } from '../collage/paint'
import { assets } from '../lib/image'
import { BLEED, cm, formatOf, sceneFor } from '../poster/formats'
import { originals } from './originals'
import type { AlbumDoc } from '../poster/types'

export type Kind = 'pdf' | 'png' | 'jpg'

export function fileName(doc: AlbumDoc, ext: string) {
  const f = formatOf(doc.width, doc.height)
  const size = f?.name.startsWith('A') ? `${f.name}${doc.width > doc.height ? ' quer' : ''}` : `${cm(doc.width)}x${cm(doc.height)} cm`
  const base = (doc.mode === 'collage' ? [doc.collage.title || 'Collage', doc.collage.sub] : [doc.artist, doc.title]).map((s) => s.trim()).filter(Boolean).join(' - ') || 'Poster'
  return `${base} ${size}${doc.bleed ? ' mit Beschnitt' : ''}`.replace(/[/\\:*?"<>|\u0000-\u001f]/g, '_').slice(0, 150) + `.${ext}`
}

export function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
}

/** Kleines JPG zum Verschicken und Posten, ohne Beschnitt */
async function shareImage(scene: ReturnType<typeof sceneFor>, get: Parameters<typeof originals>[1]): Promise<Blob> {
  const k = 2160 / Math.max(scene.width, scene.height), w = Math.round(scene.width * k), h = Math.round(scene.height * k)
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  const g = c.getContext('2d', { willReadFrequently: true })!, src = await originals(scene, get)
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, w, h)
  g.imageSmoothingQuality = 'high'
  paintScene(g, scene, { kx: w / scene.width, ky: h / scene.height, ox: 0, oy: 0, w, h }, src)
  src.free()
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('Bild konnte nicht erstellt werden'))), 'image/jpeg', 0.93))
}

/** Über das Teilen-Menü des Geräts, sonst als Datei. Gibt zurück, was passiert ist. */
export async function shareFile(file: File): Promise<'geteilt' | 'abgebrochen' | 'geladen'> {
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return 'geteilt' } catch (e) { if ((e as Error).name === 'AbortError') return 'abgebrochen' }
  }
  download(file, file.name)
  return 'geladen'
}

export async function makePoster(doc: AlbumDoc, kind: Kind, progress: (p: number) => void): Promise<File> {
  const scene = sceneFor(doc, doc.coverId ? assets.get(doc.coverId) ?? null : null)
  const bleed = doc.bleed ? BLEED : 0
  const get = (id: string) => assets.get(id)
  const blob = kind === 'jpg' ? await shareImage(scene, get) : kind === 'pdf'
    ? await (await import('./pdf')).renderPdf(scene, bleed, get, doc.mode === 'collage' ? { title: doc.collage.title, author: '' } : { title: doc.title, author: doc.artist }, progress)
    : await (await import('./png')).renderPng(scene, bleed, get, progress)
  return new File([blob], fileName(kind === 'jpg' ? { ...doc, bleed: false } : doc, kind), { type: blob.type || { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg' }[kind] })
}
