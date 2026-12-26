import type { Ground } from '../poster/backdrop'
import type { Backdrop, TitleFont } from '../poster/types'

export type CollageKey = 'buehne' | 'fragment' | 'sonne' | 'reihe' | 'echo' | 'plakat' | 'kopie' | 'glut' | 'schnitt' | 'nebel' | 'raster'

/** Ein freigestelltes Foto. Das Original bleibt unverändert; die Maske liegt als eigenes Bild daneben. */
export interface Figure {
  id: string
  imageId: string
  maskId: string | null
  /** Umriss der Person im Foto, 0 bis 1 */
  box: { x: number; y: number; w: number; h: number }
  /** An welchen Fotorändern die Person angeschnitten ist */
  cut: { l: boolean; t: boolean; r: boolean; b: boolean }
  /** Dunkelster und hellster Tonwert der Person, zum Angleichen verschiedener Fotos */
  lo: number
  hi: number
  /** Mittlere Helligkeit der Person */
  mid?: number
  /** Gesicht im Foto, 0 bis 1, falls erkannt */
  face?: { x: number; y: number; w: number; h: number }
  /** Womit freigestellt wurde */
  by?: 'mac' | 'modell'
  /** Umriss als 16 × 16 Raster */
  sil?: string
  /** Eigene Einstellungen nur für diese Person */
  fx?: Fx
}

/** tone null: wie das Poster; light: -100 bis 100; alpha: 0 bis 100 */
export interface Fx { tone: Look['tone'] | null; light: number; alpha: number }
export const plainFx: Fx = { tone: null, light: 0, alpha: 100 }

/** Frei platzierter Text oder Form. x, y: Mitte relativ zum Poster; s: Breite relativ zur kurzen Seite */
export interface Extra {
  id: string
  kind: 'text' | 'stern' | 'funke' | 'zacken' | 'herz' | 'blitz' | 'kreis' | 'ring' | 'kreuz' | 'pfeil' | 'balken' | 'band' | 'rahmen' | 'code'
  text: string
  font: TitleFont
  color: string
  x: number; y: number; s: number; rot: number
  /** Hinter den Personen */
  behind: boolean
}

/** x, y: Mitte der Person relativ zum Poster (0 bis 1); s: Höhe relativ zur kurzen Posterseite */
export interface Placement { x: number; y: number; s: number; rot: number; flip: boolean; z: number }

export interface Look {
  tone: 'farbe' | 'sw' | 'duotone' | 'kopie' | 'negativ' | 'raster'
  dark: string
  light: string
  contrast: number
  grain: number
  halftone: number
  shadow: boolean
  outline: number
  outlineColor: string
  /** In Streifen zerschnitten und versetzt */
  slices: number
  /** Farbkanäle verschoben */
  glitch: number
  /** Bewegungsspur */
  trail: number
  glow: number
  glowColor: string
  base: string
  base2: string
  gradient: boolean
  accent: string
  paper: number
  coarse: number
  typo: boolean
  shapes: boolean
}

export interface Collage {
  template: CollageKey
  seed: number
  mainId: string | null
  title: string
  sub: string
  text: string
  figures: Figure[]
  /** null = automatische Komposition */
  placements: Record<string, Placement> | null
  backdrop: Backdrop
  /** Eigene Abweichungen vom Look der Vorlage */
  look: Partial<Look>
  extras: Extra[]
}

export interface Patch { kind: 'flaeche' | 'kreis' | 'pixel' | 'glitzer'; x: number; y: number; w: number; h: number; color: string; seed: number }

export interface PlacedFigure {
  id: string; imageId: string; maskId: string | null
  box: Figure['box']; lo: number; hi: number; mid?: number
  fade: Figure['cut']
  fx?: Fx
  /** Mitte und Größe in Millimetern */
  cx: number; cy: number; w: number; h: number
  rot: number; flip: boolean; z: number
  /** Kopf in Millimetern: dieser Bereich wird nie zerschnitten */
  face?: { from: number; to: number }
}

/** Alles, was als Bild gerechnet wird. Schrift bleibt daneben Vektor. */
export interface CollageRaster {
  width: number; height: number; u: number; seed: number
  look: Look
  ground?: Ground
  patches: Patch[]
  figures: PlacedFigure[]
  /** Unterhalb dieser Linie sind keine Figuren zu sehen */
  clipY: number
  /** Höhe des weichen Bodens, der angeschnittene Körper auslaufen lässt */
  floor: number
  shade?: { from: number; to: number }
  /** Bereiche mit kleiner Schrift: hier hält sich die Struktur zurück */
  quiet?: { x: number; y: number; w: number; h: number }[]
}

export const emptyBackdrop: Backdrop = { kind: null, dark: null, strength: 55, grain: 0, seed: 0, source: 'foto' }

export const plainLook: Look = {
  tone: 'sw', dark: '#101010', light: '#f4f4f1', contrast: 35, grain: 22, halftone: 0, shadow: false, outline: 0, outlineColor: '#ffffff', slices: 0, glitch: 0, trail: 0, glow: 0, glowColor: '#ffffff',
  base: '#000000', base2: '#000000', gradient: false, accent: '#ffffff', paper: 0, coarse: 0, typo: true, shapes: true,
}

export const emptyCollage: Collage = {
  template: 'buehne', seed: 0, mainId: null, title: '', sub: '', text: '', figures: [], placements: null, backdrop: emptyBackdrop, look: {}, extras: [],
}
