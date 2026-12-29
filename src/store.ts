import { useCallback, useReducer } from 'react'
import { emptyBackdrop, emptyCollage } from './collage/types'
import type { AlbumDoc, TitleStyle } from './poster/types'

export const plainTitle: TitleStyle = { size: 100, spacing: 0, slant: 0, weight: 0, letters: null, color: null, artist: false, align: 'links' }

export const emptyDoc: AlbumDoc = {
  id: crypto.randomUUID(), mode: 'album', collage: emptyCollage, template: 'klassik', backdrop: emptyBackdrop, coverLook: {}, titleFont: null, titleStyle: plainTitle, textFont: null, textColor: null, songFont: null, songColor: null, sign: { show: null, text: null, font: 'hand' }, title: '', artist: '', year: '', release: '', label: '', paper: null, countText: null, totalText: null,
  customText: '', tracks: [], spotify: { show: false, url: null, title: '', path: null }, coverId: null, showPalette: true, palette: [],
  width: 500, height: 700, frame: 'ohne', mat: false, wall: false, bleed: false,
}

interface History { past: AlbumDoc[]; doc: AlbumDoc; future: AlbumDoc[]; key: string; at: number }
type Action = { type: 'set'; patch: (d: AlbumDoc) => Partial<AlbumDoc>; key: string; at: number } | { type: 'reset'; doc: AlbumDoc } | { type: 'undo' } | { type: 'redo' }

const LIMIT = 200

export function reduce(h: History, a: Action): History {
  if (a.type === 'reset') return { ...initial, doc: a.doc }
  if (a.type === 'undo') {
    if (!h.past.length) return h
    return { past: h.past.slice(0, -1), doc: h.past[h.past.length - 1], future: [h.doc, ...h.future], key: '', at: 0 }
  }
  if (a.type === 'redo') {
    if (!h.future.length) return h
    return { past: [...h.past, h.doc], doc: h.future[0], future: h.future.slice(1), key: '', at: 0 }
  }
  // „open“ tauscht das ganze Dokument aus; dasselbe Objekt gilt danach als gespeichert.
  const patch = a.patch(h.doc)
  const doc = a.key === 'open' ? (patch as AlbumDoc) : { ...h.doc, ...patch }
  // Tippen im selben Feld ergibt einen einzigen Schritt statt eines pro Buchstabe.
  const merge = a.key !== '' && a.key !== 'open' && a.key === h.key && a.at - h.at < 1200
  return { past: merge ? h.past : [...h.past, h.doc].slice(-LIMIT), doc, future: [], key: a.key, at: a.at }
}

export const initial: History = { past: [], doc: emptyDoc, future: [], key: '', at: 0 }

export type SetDoc = (patch: Partial<AlbumDoc> | ((d: AlbumDoc) => Partial<AlbumDoc>), key?: string) => void

export function useDoc() {
  const [h, dispatch] = useReducer(reduce, initial)
  const set: SetDoc = useCallback((patch, key = '') =>
    dispatch({ type: 'set', patch: typeof patch === 'function' ? patch : () => patch, key, at: Date.now() }), [])
  const reset = useCallback((doc: AlbumDoc) => dispatch({ type: 'reset', doc }), [])
  const undo = useCallback(() => dispatch({ type: 'undo' }), [])
  const redo = useCallback(() => dispatch({ type: 'redo' }), [])
  return { doc: h.doc, set, reset, undo, redo, canUndo: h.past.length > 0, canRedo: h.future.length > 0 }
}
