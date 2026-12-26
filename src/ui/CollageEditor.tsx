import { useEffect, useMemo, useRef, useState } from 'react'
import { backdropKind, COLLAGES, collageScene, freeze, lookOf } from '../collage/templates'
import { plainFx, type Collage, type CollageKey, type Figure, type Fx, type Look, type Placement } from '../collage/types'
import { assets } from '../lib/assets'
import { missingChars } from '../poster/fonts'
import { filled, sceneFor } from '../poster/formats'
import type { AlbumDoc } from '../poster/types'
import type { SetDoc } from '../store'
import { BackdropPicker, Color, Effects, FontPicker, SignPicker, Slider } from './Look'
import { Brush } from './Brush'
import { Extras } from './Extras'
import { FormatPicker, FramePicker } from './Format'
import { SceneCanvas } from './Stage'

export interface Pending { total: number; done: number; load: number | null; failed: { imageId: string; name: string }[] }
interface Props {
  doc: AlbumDoc; set: SetDoc; pending: Pending; addPhotos: (f: File[], whole?: boolean) => void; useWhole: (imageId: string) => void; recut: (f: Figure[]) => void
  selected: string | null; select: (id: string | null) => void
}

export function CollageEditor({ doc, set, pending, addPhotos, useWhole, recut, selected, select }: Props) {
  const c = doc.collage, look = lookOf(c)
  const file = useRef<HTMLInputElement>(null), whole = useRef(false)
  const [brush, setBrush] = useState<Figure | null>(null)
  const edit = (p: Partial<Collage> | ((c: Collage) => Partial<Collage>), key = '') =>
    set((d) => ({ collage: { ...d.collage, ...(typeof p === 'function' ? p(d.collage) : p) } }), key)
  const tune = (p: Partial<Look>, key = '') => edit((x) => ({ look: { ...x.look, ...p } }), key)
  const scene = useMemo(() => sceneFor(doc, null), [doc])
  const all = freeze(scene)
  const fig = c.figures.find((f) => f.id === selected), pos = selected ? all[selected] : undefined
  const place = (p: Partial<Placement>, key = '') => selected && edit({ placements: { ...all, [selected]: { ...all[selected], ...p } } }, key)
  const fx = { ...plainFx, ...fig?.fx }
  const own = (p: Partial<Fx>, key = '') => edit((x) => ({ figures: x.figures.map((f) => (f.id === selected ? { ...f, fx: { ...plainFx, ...f.fx, ...p } } : f)) }), key && `fx${key}${selected}`)
  /** Dieselbe Person noch einmal, leicht versetzt dahinter */
  const twice = () => {
    if (!fig || !pos) return
    const id = crypto.randomUUID()
    edit((x) => ({ figures: [...x.figures, { ...fig, id }], placements: { ...all, [id]: { ...pos, x: pos.x + (pos.x > 0.5 ? -0.14 : 0.14), y: pos.y - 0.03, z: pos.z - 0.5 } } }))
    select(id)
  }
  const surprise = () => {
    const any = <T,>(l: readonly T[]) => l[Math.floor(Math.random() * l.length)]
    const keys = (Object.keys(COLLAGES) as CollageKey[]).filter((k) => k !== c.template)
    const bright = c.figures.flatMap((f) => assets.get(f.imageId)?.palette ?? []).filter((h) => { const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); return Math.max(...v) > 120 && Math.max(...v) - Math.min(...v) > 60 })
    select(null)
    edit((x) => ({ template: any(keys), seed: x.seed + 1 + Math.floor(Math.random() * 50), mainId: null, placements: null, backdrop: { ...x.backdrop, kind: Math.random() < 0.3 && n ? any(['aura', 'blur', 'grunge', 'papier'] as const) : null, dark: null }, look: bright.length && Math.random() < 0.6 ? { accent: any(bright) } : {} }))
  }
  const layer = (by: 1 | -1) => {
    const order = Object.keys(all).sort((a, b) => all[a].z - all[b].z), i = order.indexOf(selected!), j = i + by
    if (j < 0 || j >= order.length) return
    ;[order[i], order[j]] = [order[j], order[i]]
    edit({ placements: Object.fromEntries(order.map((id, z) => [id, { ...all[id], z }])) })
  }
  const remove = (id: string) => {
    select(null)
    edit((x) => {
      const rest = x.placements && Object.fromEntries(Object.entries(x.placements).filter(([k]) => k !== id))
      return { figures: x.figures.filter((f) => f.id !== id), placements: rest, mainId: x.mainId === id ? null : x.mainId }
    })
  }
  const kind = backdropKind(c)
  const miss = missingChars(c.title + c.sub + c.text)
  const n = c.figures.length, old = c.figures.filter((f) => f.maskId && !f.by)

  return (
    <div className="editor">
      <section>
        <h2>Fotos</h2>
        {n > 0 && (
          <div className="photos">
            {c.figures.map((f, i) => (
              <button key={f.id} aria-pressed={f.id === selected} aria-label={`Person ${i + 1} auswählen`} onClick={() => select(f.id === selected ? null : f.id)}>
                <img src={assets.get(f.imageId)?.previewUrl} alt="" />
              </button>
            ))}
          </div>
        )}
        <button className={n ? 'secondary' : 'primary'} onClick={() => { whole.current = false; file.current?.click() }}>{n ? 'Weitere Fotos hinzufügen' : 'Fotos auswählen'}</button>
        <button className="link" onClick={() => { whole.current = true; file.current?.click() }}>Bild ohne Ausschneiden hinzufügen</button>
        <input ref={file} type="file" accept="image/*" multiple hidden onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) addPhotos(f, whole.current) }} />
        {pending.load !== null && <p className="hint" role="status">Lädt einmalig das Ausschneide-Modell … {Math.round(pending.load * 100)} %</p>}
        {old.length > 0 && pending.total === pending.done && <p className="note">Diese Fotos sind noch mit dem alten Verfahren ausgeschnitten. <button className="link" onClick={() => recut(old)}>Neu ausschneiden</button></p>}
        {pending.total > pending.done && pending.load === null && <p className="hint" role="status">Stellt Person {pending.done + 1} von {pending.total} frei …</p>}
        {pending.failed.map((f) => (
          <p key={f.imageId} className="note">Auf „{f.name}“ wurde keine Person gefunden. <button className="link" onClick={() => useWhole(f.imageId)}>Ganzes Foto verwenden</button></p>
        ))}
        {!n && pending.total === pending.done && <p className="hint">Am besten eine Person je Foto, gut beleuchtet und möglichst groß. Die Fotos bleiben auf diesem Gerät.</p>}
        {n > 0 && !fig && <p className="hint">Klick eine Person an, um sie zu bearbeiten.</p>}
      </section>

      {fig && pos && (
        <section className="figure">
          <h2>Ausgewählte Person</h2>
          <Slider label="Größe" min={5} max={300} value={Math.round(pos.s * 100)} unit=" %" onChange={(v) => place({ s: v / 100 }, `s${selected}`)} />
          <Slider label="Drehung" min={-180} max={180} value={Math.round(pos.rot)} unit="°" onChange={(v) => place({ rot: v }, `r${selected}`)} />
          <span className="label">Farbe nur für diese Person</span>
          <div className="choice" role="group" aria-label="Farbe nur für diese Person">
            {([[null, 'Wie Poster'], ['farbe', 'Farbe'], ['sw', 'Schwarzweiß'], ['kopie', 'Kopie'], ['negativ', 'Negativ'], ['raster', 'Raster']] as const).map(([tone, name]) => <button key={name} aria-pressed={fx.tone === tone} onClick={() => own({ tone })}>{name}</button>)}
          </div>
          <Slider label="Helligkeit" min={-100} max={100} value={fx.light} onChange={(light) => own({ light }, 'l')} />
          <Slider label="Deckkraft" min={5} max={100} unit=" %" value={fx.alpha} onChange={(alpha) => own({ alpha }, 'a')} />
          <div className="choice">
            <button aria-pressed={pos.flip} onClick={() => place({ flip: !pos.flip })}>Spiegeln</button>
            <button disabled={n < 2} onClick={() => layer(1)}>Nach vorn</button>
            <button disabled={n < 2} onClick={() => layer(-1)}>Nach hinten</button>
            <button disabled={n < 2} onClick={() => edit({ mainId: fig.id, placements: null })}>Als Hauptfigur</button>
            <button onClick={twice}>Verdoppeln</button>
            <button onClick={() => setBrush(fig)}>Freisteller nachbessern</button>
            <button onClick={() => remove(fig.id)}>Entfernen</button>
          </div>
        </section>
      )}

      <section>
        <h2>Komposition</h2>
        <Minis doc={doc} pick={(template) => { select(null); edit((x) => ({ template, look: {}, placements: null, backdrop: { ...x.backdrop, kind: null, dark: null } })) }} />
        <button className="primary mix" onClick={() => { select(null); edit((x) => ({ seed: x.seed + 1, placements: null, mainId: null })) }}>Neu mischen</button>
        <button className="secondary mix" onClick={surprise}>Überrasch mich</button>
      </section>

      <section>
        <h2>Texte</h2>
        <Text label="Großer Titel" value={c.title} onChange={(title) => edit({ title }, 'ctitle')} />
        <Text label="Unterzeile" value={c.sub} onChange={(sub) => edit({ sub }, 'csub')} />
        <label className="field"><span>Eigener Text (optional)</span><textarea rows={3} value={c.text} onChange={(e) => edit({ text: e.target.value }, 'ctext')} /></label>
        {c.template === 'plakat' && <p className="hint">Im Plakat wird jede Zeile des eigenen Textes ein Termin, z. B. „12.10. Berlin, Columbiahalle“.</p>}
        {miss.length > 0 && <p className="note">Diese Zeichen fehlen in der Posterschrift und erscheinen als Kästchen: {miss.join(' ')}</p>}
      </section>

      <Extras list={c.extras} color={look.accent} selected={selected} select={select} change={(f, key) => edit((x) => ({ extras: f(x.extras) }), key)} />

      <FontPicker doc={doc} set={set} />
      <SignPicker doc={doc} set={set} />

      <section>
        <div className="row">
          <h2>Look der Fotos</h2>
          {Object.keys(c.look).length > 0 && <button className="link" onClick={() => edit({ look: {} })}>Look der Vorlage</button>}
        </div>
        <Effects look={look} tune={tune} />
        <Slider label="Kontur" value={look.outline} onChange={(outline) => tune({ outline }, 'outline')} />
        <div className="row">
          <label className="switch"><input type="checkbox" checked={look.shadow} onChange={(e) => tune({ shadow: e.target.checked })} />Schatten</label>
          {look.outline > 0 && <Color label="Konturfarbe" value={look.outlineColor} onChange={(outlineColor) => tune({ outlineColor }, 'oc')} />}
        </div>
      </section>

      <section>
        <h2>Hintergrund</h2>
        <BackdropPicker value={c.backdrop} kind={kind} dark={scene.collage?.ground?.dark ?? true} image={n > 0 || !!doc.coverId} both={n > 0 && !!doc.coverId}
          onChange={(p, key) => edit((x) => ({ backdrop: { ...x.backdrop, ...p } }), key)} />
        <div className="colors">
          {(kind === 'farbe' || kind === 'grunge' || kind === 'papier') && <Color label="Fläche" value={look.base} onChange={(base) => tune(look.gradient ? { base } : { base, base2: base }, 'base')} />}
          {kind === 'farbe' && look.gradient && <Color label="Verlauf bis" value={look.base2} onChange={(base2) => tune({ base2 }, 'base2')} />}
          <Color label="Akzent" value={look.accent} onChange={(accent) => tune({ accent }, 'accent')} />
        </div>
        <div className="switches">
          {kind === 'farbe' && <label className="switch"><input type="checkbox" checked={look.gradient} onChange={(e) => tune({ gradient: e.target.checked })} />Zwei Farben</label>}
          <label className="switch"><input type="checkbox" checked={look.typo} onChange={(e) => tune({ typo: e.target.checked })} />Große Typo</label>
          <label className="switch"><input type="checkbox" checked={look.shapes} onChange={(e) => tune({ shapes: e.target.checked })} disabled={!['fragment', 'sonne', 'reihe', 'kopie', 'glut'].includes(c.template)} />Formen</label>
        </div>
        <Slider label="Papierstruktur" value={look.paper} onChange={(paper) => tune({ paper }, 'paper')} />
        <Slider label="Grobes Korn" value={look.coarse} onChange={(coarse) => tune({ coarse }, 'coarse')} />
      </section>

      <FormatPicker doc={doc} set={set} />
      <FramePicker doc={doc} set={set} />

      {brush && <Brush figure={brush} onClose={() => setBrush(null)} onDone={(p) => edit((x) => {
        // Der Umriss kann sich ändern; die Person bleibt trotzdem genau an ihrem Platz.
        const old = x.figures.find((f) => f.id === brush.id), a = assets.get(brush.imageId)
        let placements = x.placements
        if (old && a && placements?.[old.id]) {
          const q = placements[old.id], W = doc.width, H = doc.height, k = (q.s * Math.min(W, H)) / (old.box.h * a.height)
          const dx = (p.box.x + p.box.w / 2 - old.box.x - old.box.w / 2) * a.width * k * (q.flip ? -1 : 1), dy = (p.box.y + p.box.h / 2 - old.box.y - old.box.h / 2) * a.height * k
          const t = (q.rot * Math.PI) / 180
          placements = { ...placements, [old.id]: { ...q, x: q.x + (dx * Math.cos(t) - dy * Math.sin(t)) / W, y: q.y + (dx * Math.sin(t) + dy * Math.cos(t)) / H, s: (q.s * p.box.h) / old.box.h } }
        }
        return { placements, figures: x.figures.map((f) => (f.id === brush.id ? { ...f, ...p } : f)) }
      })} />}
    </div>
  )
}

/** Zeigt die Vorlagen erst neu, wenn kurz nichts passiert; beim Ziehen bleibt die Bedienung so flüssig. */
function useCalm<T>(v: T, ms: number): T {
  const [late, setLate] = useState(v)
  useEffect(() => { const t = setTimeout(() => setLate(v), ms); return () => clearTimeout(t) }, [v, ms])
  return late
}

function Minis({ doc, pick }: { doc: AlbumDoc; pick: (k: CollageKey) => void }) {
  const late = useCalm(doc, 260)
  return (
    <div className="templates" role="group" aria-label="Vorlage">
      {(Object.keys(COLLAGES) as CollageKey[]).map((k) => (
        <button key={k} aria-pressed={doc.collage.template === k} onClick={() => pick(k)}><Mini doc={late} template={k} /><span>{COLLAGES[k]}</span></button>
      ))}
    </div>
  )
}

function Mini({ doc, template }: { doc: AlbumDoc; template: CollageKey }) {
  const c = doc.collage, own = c.template === template
  // Fremde Vorlagen kennen weder die eigene Anordnung noch den eigenen Look; dann ändert sich ihr Bild auch nicht.
  const scene = useMemo(() => {
    const d = filled(doc)
    return collageScene({ ...d, collage: own ? d.collage : { ...d.collage, template, look: {}, placements: null, extras: [], backdrop: { ...d.collage.backdrop, kind: null, dark: null } } }, d.width, d.height, (id) => assets.get(id))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, own ? [doc, template, own, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] : [c.figures, c.seed, c.mainId, c.title, c.sub, c.text, c.backdrop, doc.width, doc.height, doc.sign, doc.titleFont, doc.titleStyle, doc.textFont, template, own])
  return <SceneCanvas scene={scene} width={120} />
}

function Text({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return <label className="field"><span>{label}</span><input value={value} onChange={(e) => onChange(e.target.value)} /></label>
}
