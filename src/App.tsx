import { useCallback, useEffect, useRef, useState } from 'react'
import { loadDraft, saveDraft, saveProject } from './lib/db'
import { addImage, assets, fitDevice } from './lib/image'
import { load } from './music'
import type { Hit } from './music/types'
import type { AlbumDoc } from './poster/types'
import { isSingle, templates } from './poster/templates'
import { emptyDoc, useDoc } from './store'
import type { Figure } from './collage/types'
import { cutOut, small, warmUp, watchModel, wholePhoto } from './collage/segment'
import { CollageEditor, type Pending } from './ui/CollageEditor'
import { Editor } from './ui/Editor'
import { Export } from './ui/Export'
import { Jump } from './ui/Jump'
import { Preview } from './ui/Preview'
import { Projects } from './ui/Projects'
import { Search } from './ui/Search'

export function App() {
  const { doc, set, reset, undo, redo, canUndo, canRedo } = useDoc()
  const [loading, setLoading] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [editing, setEditing] = useState(false)
  const [projects, setProjects] = useState(false)
  const [saved, setSaved] = useState<AlbumDoc | null>(null)
  const [ready, setReady] = useState(false)
  const [selected, select] = useState<string | null>(null)
  const [pending, setPending] = useState<Pending>({ total: 0, done: 0, load: null, failed: [] })
  const job = useRef(0)
  const collage = doc.mode === 'collage'
  const cover = doc.coverId ? assets.get(doc.coverId) ?? null : null

  useEffect(() => watchModel((load) => setPending((p) => (p.load === load ? p : { ...p, load }))), [])
  useEffect(() => { if (collage) warmUp() }, [collage])

  // Letzten Arbeitsstand wiederherstellen, danach jede Änderung kurz verzögert sichern.
  const restored = useRef(false)
  useEffect(() => {
    if (restored.current) return
    restored.current = true
    void navigator.storage?.persist?.()
    loadDraft().then((d) => {
      if (!d || !(d.title || d.artist || d.tracks.length || d.coverId || d.mode === 'collage')) return
      reset(d)
      setEditing(true)
    }, () => {}).finally(() => setReady(true))
  }, [reset])
  useEffect(() => {
    if (!ready) return
    const t = setTimeout(() => void saveDraft(doc).catch(() => {}), 500)
    return () => clearTimeout(t)
  }, [doc, ready])

  const save = useCallback(async (d: AlbumDoc) => {
    try { await saveProject(d); setSaved(d) } catch {
      setNote('Speichern hat nicht geklappt, der Browser gibt keinen Platz frei. Unter „Projekte“ kannst du das Poster als Datei sichern.')
    }
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return
      const k = e.key.toLowerCase()
      if (k === 's' && !e.shiftKey) { e.preventDefault(); void save(doc); return }
      if ((e.target as HTMLElement).closest?.('[data-own-undo]')) return
      if (k !== 'z' && k !== 'y') return
      e.preventDefault()
      if (k === 'y' || e.shiftKey) redo()
      else undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo, redo, save, doc])

  const pick = useCallback(async (hit: Hit) => {
    const mine = ++job.current
    setLoading(hit.key)
    setNote('')
    try {
      const a = await load(hit)
      const img = a.cover ? await addImage(a.cover) : null
      if (mine !== job.current) return false
      set((d) => ({
        spotify: { ...emptyDoc.spotify, show: d.spotify.show },
        id: crypto.randomUUID(), title: a.title, artist: a.artist, year: a.year, release: a.release, label: a.label, countText: null, totalText: null,
        tracks: a.tracks.map((t) => ({ id: crypto.randomUUID(), ...t })),
        ...(a.tracks.length === 1 && !templates[d.template].single && !isSingle(d) ? { template: 'vollbild' as const, coverLook: {}, backdrop: { ...d.backdrop, kind: null, dark: null } } : a.tracks.length > 3 && templates[d.template].single ? { template: 'klassik' as const, coverLook: {}, backdrop: { ...d.backdrop, kind: null, dark: null } } : {}),
        paper: null, coverId: img?.asset.id ?? null, palette: img?.palette ?? [],
      }))
      setEditing(true)
      const gaps = [
        !img && 'kein Cover gefunden, bitte selbst hochladen',
        !a.tracks.length && 'keine Songliste gefunden, bitte selbst eintragen',
        hit.trackCount && a.tracks.length && a.tracks.length < hit.trackCount && `nur ${a.tracks.length} von ${hit.trackCount} Songs verfügbar`,
      ].filter(Boolean)
      if (gaps.length) setNote(`${hit.title}: ${gaps.join('; ')}.`)
      return true
    } catch {
      if (mine === job.current) setNote(`„${hit.title}“ konnte nicht geladen werden. Prüfe die Internetverbindung und wähle das Album noch einmal.`)
      return false
    } finally {
      if (mine === job.current) setLoading(null)
    }
  }, [set])

  const upload = useCallback(async (file: File) => {
    const mine = ++job.current
    setLoading(null)
    setNote('')
    try {
      const img = await addImage(await fitDevice(file))
      if (mine !== job.current) return
      set({ coverId: img.asset.id, palette: img.palette })
      setEditing(true)
    } catch (e) {
      setNote((e as Error).message)
    }
  }, [set])

  const addPhotos = useCallback(async (files: File[], whole = false) => {
    setNote('')
    setPending((p) => (p.done === p.total ? { total: files.length, done: 0, load: p.load, failed: [] } : { ...p, total: p.total + files.length }))
    const one = async (file: File) => {
      let imageId = ''
      try {
        imageId = (await addImage(await fitDevice(file))).asset.id
        const figure = whole ? wholePhoto(imageId) : await cutOut(imageId)
        set((d) => ({ collage: { ...d.collage, figures: [...d.collage.figures, figure] } }))
      } catch (e) {
        console.error(e)
        if (!imageId) setNote(`${file.name}: ${(e as Error).message}`)
        else if ((e as Error).message === 'leer') setPending((p) => ({ ...p, failed: [...p.failed, { imageId, name: file.name }] }))
        else setNote('Das Freistellen hat nicht geklappt. Beim ersten Mal braucht es Internet, um das Modell zu laden. Danach geht es auch ohne.')
      } finally { setPending((p) => ({ ...p, done: p.done + 1 })) }
    }
    // Am Rechner drei Fotos gleichzeitig, am Handy wegen des Speichers eins nach dem anderen
    const queue = [...files]
    await Promise.all(Array.from({ length: small() ? 1 : 3 }, async () => { for (let f = queue.shift(); f; f = queue.shift()) await one(f) }))
  }, [set])
  /** Schneidet vorhandene Fotos mit dem besseren Verfahren neu aus; Platz und Reihenfolge bleiben. */
  const recut = useCallback(async (figures: Figure[]) => {
    setPending((p) => ({ total: figures.length, done: 0, load: p.load, failed: [] }))
    for (const f of figures) {
      try {
        const n = await cutOut(f.imageId)
        set((d) => ({ collage: { ...d.collage, placements: null, figures: d.collage.figures.map((x) => (x.id === f.id ? { ...n, id: f.id } : x)) } }), 'recut')
      } catch (e) { console.error(e); setNote('Ein Foto ließ sich nicht neu ausschneiden, der alte Ausschnitt bleibt.') } finally { setPending((p) => ({ ...p, done: p.done + 1 })) }
    }
  }, [set])
  /** Leeres Blatt für eigene Musik; Format und Rahmen bleiben. */
  const ownMusic = () => {
    job.current++; setLoading(null); setNote('')
    set((d) => ({ ...emptyDoc, id: crypto.randomUUID(), collage: d.collage, template: d.template, width: d.width, height: d.height, frame: d.frame, mat: d.mat, wall: d.wall, bleed: d.bleed, tracks: [{ id: crypto.randomUUID(), title: '', length: '' }] }))
    setEditing(true)
  }
  const useWhole = (imageId: string) => {
    setPending((p) => ({ ...p, failed: p.failed.filter((f) => f.imageId !== imageId) }))
    set((d) => ({ collage: { ...d.collage, figures: [...d.collage.figures, wholePhoto(imageId)] } }))
  }

  return (
    <div className="app">
      <aside className="panel">
        <header className="bar">
          <h1>Manuels <br />Poster Maker</h1>
          <div className="history">
            <button className="text" onClick={() => void save(doc)} disabled={(!editing && !collage) || saved === doc} title="Speichern (⌘S)">{saved === doc ? 'Gespeichert' : 'Speichern'}</button>
            <button className="text" onClick={() => setProjects(true)}>Projekte</button>
            <button className="icon" onClick={undo} disabled={!canUndo} title="Rückgängig (⌘Z)" aria-label="Rückgängig">
              <svg viewBox="0 0 16 16"><path d="M5.5 3 2.5 6l3 3M3 6h6.5a3.5 3.5 0 0 1 0 7H6" /></svg>
            </button>
            <button className="icon" onClick={redo} disabled={!canRedo} title="Wiederholen (⇧⌘Z)" aria-label="Wiederholen">
              <svg viewBox="0 0 16 16"><path d="m10.5 3 3 3-3 3M13 6H6.500a3.5 3.5 0 0 0 0 7H10" /></svg>
            </button>
          </div>
        </header>
        <div className="modes" role="group" aria-label="Art des Posters">
          <button aria-pressed={!collage} onClick={() => collage && set({ mode: 'album' })}>Album und Single</button>
          <button aria-pressed={collage} onClick={() => !collage && set((d) => ({ mode: 'collage', collage: { ...d.collage, title: d.collage.title || d.artist } }))}>Künstler-Collage</button>
        </div>
        <div hidden={collage}><Search onPick={pick} loading={loading} />{editing && <button className="link own" onClick={ownMusic}>Poster für eigene Songs anlegen</button>}</div>
        {note && <p className="note" role="status">{note}</p>}
        {collage ? <CollageEditor doc={doc} set={set} pending={pending} addPhotos={(f, whole) => void addPhotos(f, whole)} useWhole={useWhole} recut={(f) => void recut(f)} selected={selected} select={select} /> : editing
          ? <Editor key={doc.id} doc={doc} set={set} upload={upload} />
          : <div className="start">
              <p>Du machst selbst Musik? Lade dein Cover hoch und trag deine Songs ein.</p>
              <button className="secondary" onClick={ownMusic}>Poster für eigene Songs</button>
            </div>}
        {(editing || collage) && <Jump key={doc.mode} />}
        {(editing || collage) && <Export doc={doc} set={set} cover={cover} />}
      </aside>
      <Preview doc={doc} cover={cover} upload={(f) => void (collage ? addPhotos(f.filter((x) => x.type.startsWith('image/') || !x.type)) : upload(f[0]))} set={set} selected={selected} select={select} />
      {projects && (
        <Projects doc={doc} onClose={() => setProjects(false)}
          onOpen={(d, stored) => { job.current++; setLoading(null); setNote(''); set(d, 'open'); setEditing(true); setSaved(stored ? d : null) }}
          onNew={() => { job.current++; setLoading(null); setNote(''); set({ ...emptyDoc, id: crypto.randomUUID(), mode: doc.mode, width: doc.width, height: doc.height, frame: doc.frame, mat: doc.mat, wall: doc.wall, bleed: doc.bleed, spotify: { ...emptyDoc.spotify, show: doc.spotify.show } }) }}
          onCopy={() => { const id = crypto.randomUUID(); set({ id }); void save({ ...doc, id }) }} />
      )}
    </div>
  )
}
