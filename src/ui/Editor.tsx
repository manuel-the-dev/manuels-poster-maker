import { plainLook } from '../collage/types'
import { backdropOf } from '../poster/backdrop'
import { coverFx } from '../poster/dress'
import { BackdropPicker, Effects, FontPicker, SignPicker, Slider } from './Look'
import { useEffect, useMemo, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react'
import { assets } from '../lib/image'
import { autoCount, autoTotal, parseLength } from '../lib/time'
import { colorsFor } from '../poster/color'
import { isSingle } from '../poster/templates'
import { missingChars } from '../poster/fonts'
import type { AlbumDoc, Track } from '../poster/types'
import type { SetDoc } from '../store'
import { Spotify } from './Spotify'
import { Templates } from './Templates'
import { FormatPicker, FramePicker } from './Format'

interface Props { doc: AlbumDoc; set: SetDoc; upload: (f: File) => void }

const track = (title = '', length = ''): Track => ({ id: crypto.randomUUID(), title, length })

/** "3. Titel  3:07" → Titel und Länge */
export function parseLine(line: string): { title: string; length: string } {
  const m = line.trim().replace(/^\d{1,2}[.)\t]\s*/, '').match(/^(.*?)(?:[\s–—-]*\(?((?:\d+:)?\d{1,3}:[0-5]\d)\)?)?$/)
  return { title: (m?.[1] ?? line).trim(), length: m?.[2] ?? '' }
}

export function Editor({ doc, set, upload }: Props) {
  const file = useRef<HTMLInputElement>(null)
  const cover = doc.coverId ? assets.get(doc.coverId) : null
  const miss = missingChars([doc.title, doc.artist, doc.customText, doc.year, doc.release, doc.label, ...doc.tracks.map((t) => t.title)].join(''))

  const { kind } = backdropOf(doc, cover ?? null), plain = kind === 'farbe' || kind === 'grunge' || kind === 'papier'
  const look = useMemo(() => ({ ...plainLook, tone: 'farbe' as const, contrast: 0, grain: 0, glowColor: doc.palette[0] ?? '#ffffff', ...coverFx(doc, cover ?? null) }), [doc, cover])

  // Ohne Album aus der Suche kommen Cover, Texte und Songs zuerst.
  const [own] = useState(() => !doc.title.trim() && !doc.coverId && !doc.tracks.some((t) => t.title.trim()))
  const coverSection = (
      <section>
        <h2>Cover</h2>
        <div className="cover">
          <span className="thumb">{cover && <img src={cover.previewUrl} alt="Aktuelles Cover" />}</span>
          <div>
            <p className="hint">{cover ? `${cover.width} × ${cover.height} Pixel` : 'Noch kein Bild'}</p>
            <button className="secondary" onClick={() => file.current?.click()}>{cover ? 'Anderes Bild wählen' : 'Bild hochladen'}</button>
            <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = '' }} />
          </div>
        </div>
      </section>
  )
  const texts = (
      <section>
        <h2>Texte</h2>
        <Field label={isSingle(doc) ? 'Songtitel' : 'Albumtitel'} value={doc.title} onChange={(title) => set({ title }, 'title')} />
        <Field label="Künstler" value={doc.artist} onChange={(artist) => set({ artist }, 'artist')} />
        <div className="three">
          <Field label="Jahr" value={doc.year} onChange={(year) => set({ year }, 'year')} />
          <Field label="Anzahl" value={doc.countText ?? autoCount(doc)} onChange={(countText) => set({ countText }, 'count')} />
          <Field label="Gesamtlänge" value={doc.totalText ?? autoTotal(doc)} onChange={(totalText) => set({ totalText }, 'total')} />
        </div>
        <div className="two">
          <Field label="Erschienen" value={doc.release} onChange={(release) => set({ release }, 'release')} />
          <Field label="Label" value={doc.label} onChange={(label) => set({ label }, 'label')} />
        </div>
        {(doc.countText !== null || doc.totalText !== null) && (
          <button className="link" onClick={() => set({ countText: null, totalText: null })}>Anzahl und Gesamtlänge wieder automatisch</button>
        )}
        <label className="field">
          <span>Eigener Text (optional)</span>
          <textarea rows={3} value={doc.customText} onChange={(e) => set({ customText: e.target.value }, 'custom')} />
        </label>
        {miss.length > 0 && <p className="note">Diese Zeichen fehlen in der Posterschrift und erscheinen als Kästchen: {miss.join(' ')}</p>}
      </section>
  )

  return (
    <div className="editor">
      {own && <>{coverSection}{texts}<Songs doc={doc} set={set} /></>}
      <section>
        <h2>Vorlage</h2>
        <Templates doc={doc} cover={cover ?? null} set={set} />
      </section>

      <FontPicker doc={doc} set={set} />
      {!own && texts}
      <SignPicker doc={doc} set={set} />

      <section>
        <h2>Hintergrund</h2>
        <BackdropPicker value={doc.backdrop} {...backdropOf(doc, cover ?? null)} image={!!cover} onChange={(p, key) => set((d) => ({ backdrop: { ...d.backdrop, ...p } }), key)} />
        <Slider label="Körnung" value={doc.backdrop.grain} onChange={(grain) => set((d) => ({ backdrop: { ...d.backdrop, grain } }), 'bg')} />
        {plain && <>
        <span className="label">Posterfarbe</span>
        <div className="row">
          <div className="choice" role="group" aria-label="Posterfarbe">
            {([['Passend zum Cover', null], ['Schwarz', '#000000'], ['Weiß', '#ffffff']] as const).map(([name, v]) => (
              <button key={name} aria-pressed={doc.paper === v} onClick={() => set({ paper: v })}>{name}</button>
            ))}
          </div>
          <span className="chips"><input type="color" aria-label="Eigene Posterfarbe" title="Eigene Farbe" value={colorsFor(doc, cover ?? null).paper} onChange={(e) => set({ paper: e.target.value }, 'paper')} /></span>
        </div>
        </>}
      </section>

      <FormatPicker doc={doc} set={set} />
      <FramePicker doc={doc} set={set} />

      {!own && coverSection}

      <section>
        <div className="row">
          <h2>Cover-Effekte</h2>
          {Object.keys(doc.coverLook).length > 0 && <button className="link" onClick={() => set({ coverLook: {} })}>Zurücksetzen</button>}
        </div>
        <Effects look={look} tune={(p, key) => set((d) => ({ coverLook: { ...d.coverLook, ...p } }), key)} />
      </section>

      <section>
        <div className="row">
          <h2>Farbpalette</h2>
          <label className="switch"><input type="checkbox" checked={doc.showPalette} onChange={(e) => set({ showPalette: e.target.checked })} />Auf dem Poster zeigen</label>
        </div>
        {doc.palette.length ? (
          <div className="chips">
            {doc.palette.map((c, i) => (
              <input key={i} type="color" value={c} aria-label={`Farbe ${i + 1} ändern`} disabled={!doc.showPalette}
                onChange={(e) => { const v = e.target.value; set((d) => ({ palette: d.palette.map((p, k) => (k === i ? v : p)) }), `chip${i}`) }} />
            ))}
          </div>
        ) : <p className="hint">Die Farben kommen automatisch aus dem Cover.</p>}
      </section>

      <Spotify doc={doc} set={set} />

      {!own && <Songs doc={doc} set={set} />}
    </div>
  )
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return <label className="field"><span>{label}</span><input value={value} onChange={(e) => onChange(e.target.value)} /></label>
}

function Songs({ doc, set }: { doc: AlbumDoc; set: SetDoc }) {
  const focus = useRef<string | null>(null)
  const list = useRef<HTMLOListElement>(null)
  useEffect(() => {
    if (!focus.current) return
    list.current?.querySelector<HTMLInputElement>(`[data-id="${focus.current}"]`)?.focus()
    focus.current = null
  })

  const edit = (id: string, p: Partial<Track>, key: string) =>
    set((d) => ({ tracks: d.tracks.map((t) => (t.id === id ? { ...t, ...p } : t)) }), key + id)
  const insert = (at: number, rows: Track[]) => {
    focus.current = rows[rows.length - 1].id
    set((d) => ({ tracks: [...d.tracks.slice(0, at), ...rows, ...d.tracks.slice(at)] }))
  }
  const move = (i: number, by: number) => set((d) => {
    const t = [...d.tracks]
    const [x] = t.splice(i, 1)
    t.splice(i + by, 0, x)
    return { tracks: t }
  })
  const audio = useRef<HTMLInputElement>(null)
  /** Titel aus dem Dateinamen, Länge aus der Datei; gespeichert wird die Musik nicht. */
  const fromAudio = async (files: File[]) => {
    const rows = await Promise.all(files.map((f) => new Promise<Track>((ok) => {
      const title = f.name.replace(/\.[^.]+$/, '').replace(/^\d{1,2}[\s._-]+/, '').replace(/_/g, ' ').trim(), a = new Audio(), url = URL.createObjectURL(f)
      const done = (sec: number) => { clearTimeout(t); URL.revokeObjectURL(url); const s = Math.round(sec); ok(track(title, s > 0 && Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : '')) }
      const t = setTimeout(() => done(0), 8000)
      a.preload = 'metadata'
      a.onloadedmetadata = () => done(a.duration)
      a.onerror = () => done(0)
      a.src = url
    })))
    set((d) => ({ tracks: [...d.tracks.filter((x) => x.title.trim() || x.length.trim()), ...rows] }))
  }
  const paste = (e: ClipboardEvent, i: number) => {
    const lines = e.clipboardData.getData('text').split(/\r?\n/).filter((l) => l.trim())
    if (lines.length < 2) return
    e.preventDefault()
    const rows = lines.map((l) => { const p = parseLine(l); return track(p.title, p.length) })
    focus.current = rows[rows.length - 1].id
    set((d) => ({ tracks: [...d.tracks.slice(0, d.tracks[i].title ? i + 1 : i), ...rows, ...d.tracks.slice(i + 1)] }))
  }

  return (
    <section>
      <h2>Songs</h2>
      <ol className="songs" ref={list}>
        {doc.tracks.map((t, i) => {
          const bad = t.length.trim() !== '' && parseLength(t.length) === null
          return (
            <li key={t.id}>
              <span className="nr">{i + 1}</span>
              <input data-id={t.id} value={t.title} aria-label={`Titel von Song ${i + 1}`} placeholder="Songtitel"
                onChange={(e) => edit(t.id, { title: e.target.value }, 't')} onPaste={(e) => paste(e, i)}
                onKeyDown={(e: KeyboardEvent) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) insert(i + 1, [track()]) }} />
              <input className="len" value={t.length} aria-label={`Länge von Song ${i + 1}`} placeholder="0:00" aria-invalid={bad} title={bad ? 'Bitte als Minuten:Sekunden, z. B. 3:07' : undefined}
                onChange={(e) => edit(t.id, { length: e.target.value }, 'l')} />
              <span className="tools">
                <button className="icon" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Song ${i + 1} nach oben`} title="Nach oben"><svg viewBox="0 0 16 16"><path d="m4 9.500 4-4 4 4" /></svg></button>
                <button className="icon" disabled={i === doc.tracks.length - 1} onClick={() => move(i, 1)} aria-label={`Song ${i + 1} nach unten`} title="Nach unten"><svg viewBox="0 0 16 16"><path d="m4 6.500 4 4 4-4" /></svg></button>
                <button className="icon" onClick={() => set((d) => ({ tracks: d.tracks.filter((x) => x.id !== t.id) }))} aria-label={`Song ${i + 1} entfernen`} title="Entfernen"><svg viewBox="0 0 16 16"><path d="m4.500 4.500 7 7m0-7-7 7" /></svg></button>
              </span>
            </li>
          )
        })}
      </ol>
      <button className="secondary" onClick={() => insert(doc.tracks.length, [track()])}>Song hinzufügen</button>
      <button className="secondary" onClick={() => audio.current?.click()}>Aus Audiodateien übernehmen</button>
      <input ref={audio} type="file" accept="audio/*" multiple hidden onChange={(e) => { const f = [...(e.target.files ?? [])].sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true })); e.target.value = ''; if (f.length) void fromAudio(f) }} />
      <p className="hint">Du kannst auch eine ganze Liste in ein Titelfeld einfügen, ein Song pro Zeile, z. B. „Titel 3:07“.</p>
    </section>
  )
}
