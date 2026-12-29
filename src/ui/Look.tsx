import type { Look } from '../collage/types'
import { BACKDROPS } from '../poster/backdrop'
import { inkBox, textToPath } from '../poster/fonts'
import { signOf } from '../poster/titled'
import type { AlbumDoc, Backdrop, BackdropKind, TextFont, TitleFont, TitleStyle } from '../poster/types'
import { plainTitle, type SetDoc } from '../store'
import { memo, useState } from 'react'

export function Slider({ label, value, onChange, min = 0, max = 100, unit = '' }: { label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; unit?: string }) {
  return <label className="slider"><span>{label}</span><input type="range" min={min} max={max} value={value} onChange={(e) => onChange(+e.target.value)} /><output>{value}{unit}</output></label>
}
export function Color({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return <label className="color"><input type="color" value={value} onChange={(e) => onChange(e.target.value)} />{label}</label>
}

/** Auswahl des Hintergrunds, gleich für Album-Poster und Collage */
export function BackdropPicker({ value, kind, dark, image, both, onChange }: {
  value: Backdrop; kind: BackdropKind; dark: boolean; /** Gibt es ein Bild für Unschärfe? */ image: boolean
  /** Cover und Foto vorhanden: Quelle wählbar */ both?: boolean; onChange: (p: Partial<Backdrop>, key?: string) => void
}) {
  const strength = { verlauf: 'Farbkraft', aura: 'Farbkraft', blur: 'Unschärfe', foto: 'Abdunkeln', grunge: 'Abnutzung', papier: 'Falten', farbe: '' }[kind]
  return (
    <>
      <div className="choice" role="group" aria-label="Hintergrund">
        {BACKDROPS.map(([k, name]) => <button key={k} aria-pressed={kind === k} disabled={!image && (k === 'blur' || k === 'foto')} onClick={() => onChange({ kind: k })}>{name}</button>)}
      </div>
      {kind !== 'farbe' && (
        <>
          <Slider label={kind === 'foto' && !dark ? 'Aufhellen' : strength} value={value.strength} onChange={(v) => onChange({ strength: v }, 'bs')} />
          <div className="choice">
            <button aria-pressed={dark} onClick={() => onChange({ dark: true })}>Dunkel</button>
            <button aria-pressed={!dark} onClick={() => onChange({ dark: false })}>Hell</button>
            {(kind === 'verlauf' || kind === 'aura' || kind === 'grunge' || kind === 'papier') && <button onClick={() => onChange({ seed: value.seed + 1 })}>Neu würfeln</button>}
          </div>
          {both && kind !== 'grunge' && kind !== 'papier' && (
            <div className="choice" role="group" aria-label="Farben aus">
              <button aria-pressed={value.source === 'foto'} onClick={() => onChange({ source: 'foto' })}>Aus dem Foto</button>
              <button aria-pressed={value.source === 'cover'} onClick={() => onChange({ source: 'cover' })}>Aus dem Cover</button>
            </div>
          )}
        </>
      )}
    </>
  )
}

const TONES: [Look['tone'], string][] = [['farbe', 'Farbe'], ['sw', 'Schwarzweiß'], ['duotone', 'Duotone'], ['kopie', 'Kopierer'], ['negativ', 'Negativ'], ['raster', 'Raster']]

/** Bildeffekte, gleich für Fotos und Cover */
export function Effects({ look, tune }: { look: Look; tune: (p: Partial<Look>, key?: string) => void }) {
  return (
    <>
      <div className="choice" role="group" aria-label="Farbigkeit">
        {TONES.map(([tone, name]) => <button key={tone} aria-pressed={look.tone === tone} onClick={() => tune(tone === 'raster' ? { tone, halftone: 16, grain: 50, contrast: 45 } : look.tone === 'raster' ? { tone, halftone: 0, grain: 20 } : { tone })}>{name}</button>)}
      </div>
      {look.tone === 'duotone' && <div className="colors"><Color label="Dunkel" value={look.dark} onChange={(dark) => tune({ dark }, 'dark')} /><Color label="Hell" value={look.light} onChange={(light) => tune({ light }, 'light')} /></div>}
      <Slider label="Kontrast" value={look.contrast} onChange={(contrast) => tune({ contrast }, 'contrast')} />
      <Slider label={look.tone === 'raster' ? 'Abnutzung' : 'Filmkorn'} value={look.grain} onChange={(grain) => tune({ grain }, 'grain')} />
      <Slider label={look.tone === 'raster' ? 'Rasterweite' : 'Halbton'} value={look.halftone} onChange={(halftone) => tune({ halftone }, 'halftone')} />
      <Slider label="Zerschneiden" value={look.slices} onChange={(slices) => tune({ slices }, 'slices')} />
      <Slider label="Glitch" value={look.glitch} onChange={(glitch) => tune({ glitch }, 'glitch')} />
      <Slider label="Bewegung" value={look.trail} onChange={(trail) => tune({ trail }, 'trail')} />
      <Slider label="Leuchten" value={look.glow} onChange={(glow) => tune({ glow }, 'glow')} />
      {look.glow > 0 && <Color label="Leuchtfarbe" value={look.glowColor} onChange={(glowColor) => tune({ glowColor }, 'gc')} />}
    </>
  )
}

const FONTS: [TitleFont, string][] = [
  ['schwung', 'Schwung'], ['feder', 'Feder'], ['hand', 'Pinsel'], ['signatur', 'Tinte'], ['kursiv', 'Kursiv'], ['serif', 'Serif'],
  ['schmal', 'Schmal'], ['hoch', 'Hoch'], ['breit', 'Breit'], ['weit', 'Weit'], ['gotik', 'Gotisch'], ['pixel', 'Pixel'],
]
const BIG: Partial<Record<TitleFont, number>> = { schwung: 30, feder: 25, signatur: 28, hand: 20, serif: 20, gotik: 20 }

/** Wort in seiner eigenen Schrift, gesetzt wie auf dem Poster */
const Sample = memo(function Sample({ text, font }: { text: string; font: TitleFont }) {
  const size = BIG[font] ?? 16, b = inkBox({ kind: 'text', role: '', text, font, size, x: 0, y: 0, w: 0, tracking: 0, tnum: false, fill: '' })
  return <svg width={b.w} height="26" viewBox={`${b.x} ${b.y + b.h / 2 - 13} ${b.w} 26`} aria-hidden="true"><path d={textToPath({ text, font, size, x: 0, y: 0, tracking: 0, tnum: false })} fill="currentColor" /></svg>
})

/** Schriften zum Antippen, jede in ihrer eigenen Form */
export const FontChoice = ({ value, pick }: { value: TitleFont; pick: (f: TitleFont) => void }) => (
  <div className="choice fonts" role="group" aria-label="Schrift">
    {FONTS.map(([f, name]) => <button key={f} aria-label={name} title={name} aria-pressed={value === f} onClick={() => pick(f)}><Sample text={name} font={f} /></button>)}
  </div>
)

const TEXTS: [TextFont | null, string][] = [[null, 'Grotesk'], ['eng', 'Schmal'], ['buch', 'Serif'], ['mono', 'Maschine']]
const LETTERS: [TitleStyle['letters'], string][] = [[null, 'Wie Vorlage'], ['normal', 'Wie getippt'], ['gross', 'GROSS'], ['klein', 'klein']]
/** Hier steht der Künstler ohnehin in der Titelschrift oder gar nicht einzeln. */
const SAME = new Set(['achse', 'kante', 'takt', 'kopie'])

/** Farbe zum Antippen: wie die Vorlage, Schwarz, Weiß, Farben des Covers oder frei gewählt */
function ColorRow({ label, value, palette, onChange }: { label: string; value: string | null; palette: string[]; onChange: (v: string | null, key?: string) => void }) {
  const list = [...new Set(['#ffffff', '#000000', ...palette.map((p) => p.toLowerCase())])]
  return (
    <div className="swatches" role="group" aria-label={label}>
      <button className="auto" aria-pressed={value === null} onClick={() => onChange(null)}>Wie Vorlage</button>
      {list.map((c) => <button key={c} className="dot" style={{ background: c }} aria-label={{ '#ffffff': 'Weiß', '#000000': 'Schwarz' }[c] ?? `Farbe ${c}`} aria-pressed={value?.toLowerCase() === c} onClick={() => onChange(c)} />)}
      <label className="free">Eigene<input type="color" aria-label={`${label}, eigene Farbe`} value={value ?? '#ff3b26'} onChange={(e) => onChange(e.target.value, 'color')} /></label>
    </div>
  )
}

/** Diese Schriften bleiben auch klein in der Songliste lesbar. */
const LIST_FONTS = FONTS.filter(([f]) => !['schwung', 'feder', 'signatur'].includes(f))

/** Schrift und Farbe von Titel, Songs und kleinen Texten; die Collage kennt keine Songs. */
export function FontPicker({ doc, set }: { doc: AlbumDoc; set: SetDoc }) {
  const [part, setPart] = useState<'titel' | 'songs' | 'texte'>('titel')
  const st = doc.titleStyle, album = doc.mode === 'album', colors = doc.palette
  const songs = doc.tracks.filter((t) => t.title.trim()).length > 1
  const now = part === 'songs' && !(album && songs) ? 'titel' : part
  const tune = (p: Partial<TitleStyle>, key = '') => set((d) => ({ titleStyle: { ...d.titleStyle, ...p } }), key && `ts${key}`)
  const changed = doc.titleFont !== null || doc.textFont !== null || doc.textColor !== null || doc.songFont !== null || doc.songColor !== null || JSON.stringify(st) !== JSON.stringify(plainTitle)
  return (
    <section>
      <div className="row">
        <h2>Schrift und Farbe</h2>
        {changed && <button className="link" onClick={() => set({ titleFont: null, textFont: null, textColor: null, songFont: null, songColor: null, titleStyle: plainTitle })}>Zurücksetzen</button>}
      </div>
      <div className="modes parts" role="group" aria-label="Was ändern?">
        {([['titel', album && !songs ? 'Songtitel' : 'Titel'], ...(album && songs ? [['songs', 'Songs']] : []), ['texte', 'Kleine Texte']] as [typeof part, string][]).map(([k, name]) => <button key={k} aria-pressed={now === k} onClick={() => setPart(k)}>{name}</button>)}
      </div>
      {now === 'titel' && <>
        <span className="label">Farbe</span>
        <ColorRow label="Titelfarbe" value={st.color} palette={colors} onChange={(color, key) => tune({ color }, key)} />
        <span className="label">Schrift</span>
        <div className="choice fonts" role="group" aria-label="Titelschrift">
          <button aria-pressed={doc.titleFont === null} onClick={() => set({ titleFont: null })}>Wie Vorlage</button>
          {FONTS.map(([f, name]) => <button key={f} aria-label={name} title={name} aria-pressed={doc.titleFont === f} onClick={() => set({ titleFont: f })}><Sample text={name} font={f} /></button>)}
        </div>
        <Slider label="Größe" min={40} max={200} unit=" %" value={st.size} onChange={(size) => tune({ size }, 'size')} />
        <Slider label="Abstand" min={-8} max={50} value={st.spacing} onChange={(spacing) => tune({ spacing }, 'spacing')} />
        <Slider label="Schräge" min={0} max={25} unit="°" value={st.slant} onChange={(slant) => tune({ slant }, 'slant')} />
        <Slider label="Dicke" value={st.weight} onChange={(weight) => tune({ weight }, 'weight')} />
        <div className="choice" role="group" aria-label="Groß- und Kleinschreibung">
          {LETTERS.map(([v, name]) => <button key={name} aria-pressed={st.letters === v} onClick={() => tune({ letters: v })}>{name}</button>)}
        </div>
        {album && (doc.template === 'pur' || doc.template === 'schnitt') && (
          <div className="choice" role="group" aria-label="Ausrichtung">
            {(['links', 'mitte', 'rechts'] as const).map((v) => <button key={v} aria-pressed={st.align === v} onClick={() => tune({ align: v })}>{{ links: 'Links', mitte: 'Mitte', rechts: 'Rechts' }[v]}</button>)}
          </div>
        )}
        {album && !SAME.has(doc.template) && <label className="switch"><input type="checkbox" checked={st.artist} onChange={(e) => tune({ artist: e.target.checked })} />Künstler in derselben Schrift</label>}
      </>}
      {now === 'songs' && <>
        <span className="label">Farbe</span>
        <ColorRow label="Farbe der Songs" value={doc.songColor} palette={colors} onChange={(songColor, key) => set({ songColor }, key && 'songcolor')} />
        <span className="label">Schrift</span>
        <div className="choice fonts" role="group" aria-label="Schrift der Songs">
          <button aria-pressed={doc.songFont === null} onClick={() => set({ songFont: null })}>Wie Vorlage</button>
          {LIST_FONTS.map(([f, name]) => <button key={f} aria-label={name} title={name} aria-pressed={doc.songFont === f} onClick={() => set({ songFont: f })}><Sample text={name} font={f} /></button>)}
        </div>
      </>}
      {now === 'texte' && <>
        {album && <><span className="label">Farbe von Künstler und Angaben</span>
          <ColorRow label="Farbe der kleinen Texte" value={doc.textColor} palette={colors} onChange={(textColor, key) => set({ textColor }, key && 'textcolor')} /></>}
        <span className="label">Schrift</span>
        <div className="choice" role="group" aria-label="Textschrift">
          {TEXTS.map(([f, name]) => <button key={name} aria-pressed={doc.textFont === f} onClick={() => set({ textFont: f })}>{name}</button>)}
        </div>
      </>}
    </section>
  )
}

/** Unterschrift unten rechts; bei Souly von selbst an */
export function SignPicker({ doc, set }: { doc: AlbumDoc; set: SetDoc }) {
  const on = signOf(doc)
  const edit = (p: Partial<AlbumDoc['sign']>, key = '') => set((d) => ({ sign: { ...d.sign, ...p } }), key)
  return (
    <section>
      <div className="row">
        <h2>Unterschrift</h2>
        <label className="switch"><input type="checkbox" checked={doc.sign.show ?? !!on} onChange={(e) => edit({ show: e.target.checked })} />Unten rechts zeigen</label>
      </div>
      {(doc.sign.show ?? !!on) && <>
        <label className="field"><span>Text</span><input value={doc.sign.text ?? on} onChange={(e) => edit({ text: e.target.value }, 'sign')} /></label>
        <div className="choice fonts" role="group" aria-label="Schrift der Unterschrift">
          {FONTS.filter(([f]) => ['hand', 'schwung', 'feder', 'signatur'].includes(f)).map(([f, name]) => <button key={f} aria-label={name} title={name} aria-pressed={doc.sign.font === f} onClick={() => edit({ font: f })}><Sample text={name} font={f} /></button>)}
        </div>
      </>}
    </section>
  )
}
