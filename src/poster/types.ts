import type { Collage, CollageRaster, Look } from '../collage/types'

export interface Track {
  id: string
  title: string
  /** Länge als Text, z. B. "3:07"; leer, wenn unbekannt. */
  length: string
}

export type FrameStyle = 'ohne' | 'schwarz' | 'weiss' | 'eiche' | 'alu'

export type BackdropKind = 'farbe' | 'verlauf' | 'aura' | 'blur' | 'foto' | 'grunge' | 'papier'
/** kind und dark: null = passend zur Vorlage */
export interface Backdrop { kind: BackdropKind | null; dark: boolean | null; strength: number; grain: number; seed: number; source: 'foto' | 'cover' }

export interface AlbumDoc {
  /** Kennung des Projekts; ein neu gewähltes Album bekommt eine neue. */
  id: string
  mode: 'album' | 'collage'
  collage: Collage
  template: 'klassik' | 'achse' | 'kante' | 'gross' | 'takt' | 'tour' | 'kopie' | 'player' | 'schnitt' | 'nebel' | 'etikett' | 'pur'
    | 'vollbild' | 'platte' | 'riesig' | 'sofort' | 'baender' | 'echo' | 'zeilen' | 'szenen' | 'kacheln' | 'galerie'
  backdrop: Backdrop
  /** Eigene Bildeffekte auf dem Cover */
  coverLook: Partial<Look>
  /** Titelschrift; null = Schrift der Vorlage. Gilt auch für die Collage. */
  titleFont: TitleFont | null
  titleStyle: TitleStyle
  textFont: TextFont | null
  /** Eigene Farbe für Künstler und Angaben; null = wie die Vorlage */
  textColor: string | null
  /** Schrift und Farbe der Songliste; null = wie die kleinen Texte */
  songFont: TitleFont | null
  songColor: string | null
  /** Unterschrift unten rechts. show null: von selbst bei Souly; text null: Künstlername */
  sign: { show: boolean | null; text: string | null; font: TitleFont }
  title: string
  artist: string
  year: string
  /** Erscheinungsdatum als fertiger Text */
  release: string
  label: string
  /** Papierfarbe; null = automatisch passend zum Cover */
  paper: string | null
  /** null = automatisch aus der Songliste */
  countText: string | null
  totalText: string | null
  customText: string
  tracks: Track[]
  /** path: Kontur des Original-Codes in 360 × 60 Einheiten */
  spotify: { show: boolean; url: string | null; title: string; path: string | null }
  coverId: string | null
  showPalette: boolean
  palette: string[]
  /** Endformat in Millimetern */
  width: number
  height: number
  /** Nur für die Vorschau, nie im Export */
  frame: FrameStyle
  mat: boolean
  wall: boolean
  bleed: boolean
}

/** Bild im Original plus verkleinerte Fassung nur für die Bildschirmvorschau. */
export interface ImageAsset {
  id: string
  blob: Blob
  previewUrl: string
  width: number
  height: number
  /** Sehr heller Rand: braucht auf weißem Papier eine feine Kontur. */
  lightEdge: boolean
  /** Randfarbe, falls der Rand einfarbig ist */
  edge: string | null
  /** Hauptfarben des Bildes */
  palette?: string[]
  /** Mittlere Helligkeit, 0 bis 1 */
  mid?: number
}

export type TitleFont = 'schmal' | 'hoch' | 'breit' | 'weit' | 'gotik' | 'serif' | 'pixel' | 'schwung' | 'feder' | 'signatur' | 'kursiv' | 'hand'
/** Schrift für Songs und Angaben; null = Schibsted Grotesk */
export type TextFont = 'eng' | 'buch' | 'mono'
/** Feineinstellung der Titelschrift */
export interface TitleStyle {
  /** Prozent der Größe, die die Vorlage vorsieht */
  size: number
  /** Zusätzliche Laufweite in Hundertstel Geviert */
  spacing: number
  /** Schrägstellung in Grad */
  slant: number
  /** Verstärkung der Strichstärke, 0 bis 100 */
  weight: number
  /** null = wie die Vorlage */
  letters: null | 'normal' | 'gross' | 'klein'
  color: string | null
  /** Künstlername in derselben Schrift */
  artist: boolean
  align: 'links' | 'mitte' | 'rechts'
}
/** head und display stehen für die gewählte Titelschrift und werden beim Setzen aufgelöst. */
export type FontKey = 'regular' | 'medium' | 'bold' | 'display' | 'head' | TitleFont | `${TextFont}-${'regular' | 'medium' | 'bold'}`

/** Alle Maße in Millimetern, Ursprung oben links. Text: x = linke Kante, y = Grundlinie. */
export type SceneItem =
  /** Gerechnete Bildebene der Collage; Inhalt steht in scene.collage */
  | { kind: 'layer'; layer: 'grund' | 'figuren'; x: number; y: number; w: number; h: number }
  | { kind: 'rect'; x: number; y: number; w: number; h: number; fill?: string; stroke?: string; strokeWidth?: number; deco?: boolean }
  /** fx: Bildeffekte der Vorlage; crop: Ausschnitt 0 bis 1; deco: darf unter anderem liegen */
  | { kind: 'image'; x: number; y: number; w: number; h: number; assetId: string; fx?: Partial<Look>; crop?: { x: number; y: number; w: number; h: number }; deco?: boolean }
  /** Kontur nur aus M, L, C, Z; w = 360 Einheiten */
  | { kind: 'path'; x: number; y: number; w: number; h: number; d: string; fill: string; deco?: boolean }
  | {
      kind: 'text'; x: number; y: number; w: number; text: string; font: FontKey; size: number
      tracking: number; tnum: boolean; fill: string; role: string
      /** Um 90° gegen den Uhrzeigersinn um (x, y) gedreht: läuft von unten nach oben */
      up?: boolean
      /** Schrägstellung als Tangens */
      slant?: number
      /** Zusätzliche Strichstärke in Geviert */
      weight?: number
      deco?: boolean
    }

export interface Scene {
  width: number
  height: number
  items: SceneItem[]
  collage?: CollageRaster
  /** Bilder laufen zwischen from und to in die Grundfarbe aus */
  shade?: { from: number; to: number }
}
