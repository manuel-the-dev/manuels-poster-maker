import { useEffect, useState } from 'react'
import { cm, FORMATS, formatOf, MAX_MM, MIN_MM, parseCm } from '../poster/formats'
import type { AlbumDoc, FrameStyle } from '../poster/types'
import type { SetDoc } from '../store'

interface Props { doc: AlbumDoc; set: SetDoc }

export function FormatPicker({ doc, set }: Props) {
  const current = formatOf(doc.width, doc.height)
  const [own, setOwn] = useState(!current)
  const wide = doc.width > doc.height
  const custom = own || !current
  return (
    <section>
      <h2>Format</h2>
      <div className="choice" role="group" aria-label="Format in Zentimetern">
        {FORMATS.map((f) => (
          <button key={f.name} aria-pressed={!custom && current === f} title={`${cm(f.s)} × ${cm(f.l)} cm`}
            onClick={() => { setOwn(false); set(wide ? { width: f.l, height: f.s } : { width: f.s, height: f.l }) }}>{f.name}</button>
        ))}
        <button aria-pressed={custom} onClick={() => setOwn(true)}>Eigene Maße</button>
      </div>
      {custom && (
        <>
          <div className="two">
            <Size label="Breite in cm" mm={doc.width} onChange={(width) => set({ width }, 'width')} />
            <Size label="Höhe in cm" mm={doc.height} onChange={(height) => set({ height }, 'height')} />
          </div>
          <p className="hint">Möglich sind {cm(MIN_MM)} bis {cm(MAX_MM)} cm je Seite.</p>
        </>
      )}
      <div className="choice" role="group" aria-label="Ausrichtung">
        {([['Hochformat', false], ['Querformat', true]] as const).map(([name, w]) => (
          <button key={name} aria-pressed={wide === w && doc.width !== doc.height} disabled={doc.width === doc.height}
            onClick={() => wide !== w && set({ width: doc.height, height: doc.width })}>{name}</button>
        ))}
      </div>
    </section>
  )
}

function Size({ label, mm, onChange }: { label: string; mm: number; onChange: (mm: number) => void }) {
  const [text, setText] = useState(cm(mm))
  // Von außen geändert (Ausrichtung, Rückgängig): Anzeige nachziehen, laufende Eingabe aber stehen lassen.
  useEffect(() => { setText((t) => (parseCm(t) === mm ? t : cm(mm))) }, [mm])
  const bad = parseCm(text) === null
  return (
    <label className="field">
      <span>{label}</span>
      <input inputMode="decimal" value={text} aria-invalid={bad}
        onChange={(e) => { setText(e.target.value); const v = parseCm(e.target.value); if (v !== null) onChange(v) }}
        onBlur={() => setText(cm(mm))} />
    </label>
  )
}

const FRAMES: [string, FrameStyle][] = [['Ohne', 'ohne'], ['Schwarz', 'schwarz'], ['Weiß', 'weiss'], ['Eiche', 'eiche'], ['Alu', 'alu']]

export function FramePicker({ doc, set }: Props) {
  return (
    <section>
      <h2>Rahmenvorschau</h2>
      <div className="choice" role="group" aria-label="Rahmen">
        {FRAMES.map(([name, frame]) => <button key={frame} aria-pressed={doc.frame === frame} onClick={() => set({ frame })}>{name}</button>)}
      </div>
      <div className="switches">
        <label className="switch"><input type="checkbox" checked={doc.mat} disabled={doc.frame === 'ohne'} onChange={(e) => set({ mat: e.target.checked })} />Passepartout</label>
        <label className="switch"><input type="checkbox" checked={doc.wall} onChange={(e) => set({ wall: e.target.checked })} />An der Wand zeigen</label>
      </div>
      <p className="hint">Nur zur Ansicht. Rahmen und Wand sind nie im Export.</p>
    </section>
  )
}
