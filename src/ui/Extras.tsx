import { SHAPES } from '../collage/extras'
import type { Extra } from '../collage/types'
import { Color, FontChoice, Slider } from './Look'

const fresh = (p: Partial<Extra>, color: string): Extra => ({ id: crypto.randomUUID(), kind: 'text', text: 'Dein Text', font: 'hand', color, x: 0.5, y: 0.3, s: 0.5, rot: 0, behind: false, ...p })
const WIDE: Partial<Record<Extra['kind'], number>> = { band: 0.4, balken: 0.4, code: 0.3, rahmen: 0.8, ring: 0.5 }

/** Eigene Texte und Formen, frei auf dem Poster */
export function Extras({ list, color, selected, select, change }: { list: Extra[]; color: string; selected: string | null; select: (id: string | null) => void; change: (f: (l: Extra[]) => Extra[], key?: string) => void }) {
  const cur = list.find((e) => e.id === selected)
  /** Neues landet unter dem zuletzt Hinzugefügten, nicht genau darauf. */
  const add = (e: Extra) => { if (e.y === 0.3) e.y += (list.length % 6) * 0.09; change((l) => [...l, e]); select(e.id) }
  const tune = (p: Partial<Extra>, key = '') => cur && change((l) => l.map((e) => (e.id === cur.id ? { ...e, ...p } : e)), key && `x${key}${cur.id}`)
  return (
    <section>
      <h2>Freie Texte und Formen</h2>
      <button className="secondary" onClick={() => add(fresh({}, color))}>Text hinzufügen</button>
      <div className="shapes" role="group" aria-label="Form hinzufügen">
        {(Object.keys(SHAPES) as (keyof typeof SHAPES)[]).map((kind) => (
          <button key={kind} title={SHAPES[kind].name} aria-label={`${SHAPES[kind].name} hinzufügen`} onClick={() => add(fresh({ kind, text: '', s: WIDE[kind] ?? 0.18, rot: kind === 'band' ? -8 : 0, color: kind === 'band' ? '#e9e2c6' : color }, color))}>
            <svg viewBox="-1.7 -1.7 3.4 3.4" aria-hidden="true"><path d={SHAPES[kind].d} fill="currentColor" /></svg>
          </button>
        ))}
      </div>
      {!cur && list.length > 0 && <p className="hint">Tipp einen Text oder eine Form auf dem Poster an, um sie zu ändern.</p>}
      {cur && (
        <div className="figure">
          {cur.kind === 'text' && <>
            <label className="field"><span>Text</span><textarea rows={2} value={cur.text} onChange={(e) => tune({ text: e.target.value }, 'text')} /></label>
            <FontChoice value={cur.font} pick={(font) => tune({ font })} />
          </>}
          <Slider label="Größe" min={3} max={200} value={Math.round(cur.s * 100)} unit=" %" onChange={(v) => tune({ s: v / 100 }, 's')} />
          <Slider label="Drehung" min={-180} max={180} value={Math.round(cur.rot)} unit="°" onChange={(rot) => tune({ rot }, 'r')} />
          <div className="colors">
            <Color label="Farbe" value={cur.color} onChange={(c) => tune({ color: c }, 'c')} />
            <label className="switch"><input type="checkbox" checked={cur.behind} onChange={(e) => tune({ behind: e.target.checked })} />Hinter den Personen</label>
          </div>
          <div className="choice">
            <button onClick={() => add({ ...cur, id: crypto.randomUUID(), x: Math.min(0.95, cur.x + 0.06), y: Math.min(0.95, cur.y + 0.05) })}>Verdoppeln</button>
            <button onClick={() => { select(null); change((l) => l.filter((e) => e.id !== cur.id)) }}>Entfernen</button>
          </div>
        </div>
      )}
    </section>
  )
}
