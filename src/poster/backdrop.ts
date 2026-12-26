import type { AlbumDoc, Backdrop, BackdropKind, ImageAsset, SceneItem } from './types'

/** Hintergründe, die als Bild gerechnet werden. „farbe“ bleibt eine reine Vektorfläche. */
export const BACKDROPS: [BackdropKind, string][] = [
  ['farbe', 'Farbe'], ['verlauf', 'Verlauf'], ['aura', 'Aura'], ['blur', 'Unscharf'], ['foto', 'Bild groß'], ['grunge', 'Grunge'], ['papier', 'Zerknittert'],
]

/** Flächen mit kleiner Schrift, je Rolle zusammengefasst */
export function quietZones(items: SceneItem[], u: number) {
  const zones = new Map<string, { x: number; y: number; r: number; b: number }>()
  for (const i of items) {
    if (i.kind !== 'text' || i.up || i.size > 3.2 * u) continue
    const role = ['song', 'nr', 'zeit', 'punkte'].includes(i.role) ? 'songs' : i.role
    const z = zones.get(role), x = i.x - 1.2 * u, y = i.y - i.size - 0.6 * u, r = i.x + i.w + 1.2 * u, b = i.y + i.size * 0.3 + 0.6 * u
    zones.set(role, z ? { x: Math.min(z.x, x), y: Math.min(z.y, y), r: Math.max(z.r, r), b: Math.max(z.b, b) } : { x, y, r, b })
  }
  return [...zones.values()].map((z) => ({ x: z.x, y: z.y, w: z.r - z.x, h: z.b - z.y }))
}

export interface Ground { kind: BackdropKind; imageId: string | null; colors: string[]; dark: boolean; strength: number; seed: number }

const auto: Partial<Record<AlbumDoc['template'], BackdropKind>> = { player: 'blur', nebel: 'blur', etikett: 'grunge', kopie: 'papier' }
/** Diese Vorlagen bringen ihren hellen Grund mit. */
const light = new Set<AlbumDoc['template']>(['kopie', 'schnitt'])

export function backdropOf(doc: AlbumDoc, cover: ImageAsset | null) {
  let kind = doc.backdrop.kind ?? auto[doc.template] ?? 'farbe'
  if (!cover && (kind === 'blur' || kind === 'foto')) kind = 'farbe'
  return { kind, dark: doc.backdrop.dark ?? !light.has(doc.template) }
}

/** Grundton, auf dem Schriftfarben berechnet werden */
export const groundPaper = (kind: BackdropKind, dark: boolean, paper: string | null) =>
  (kind === 'grunge' || kind === 'papier' ? paper ?? (dark ? '#0d0d0d' : '#e8e6df') : dark ? '#161616' : '#ebebea')

export const groundOf = (b: Backdrop, kind: BackdropKind, dark: boolean, img: ImageAsset | null | undefined, palette: string[]): Ground => ({
  kind, dark, strength: b.strength, seed: b.seed, imageId: kind === 'blur' || kind === 'foto' ? img?.id ?? null : null,
  colors: palette.length ? palette : ['#3a3f4a', '#7a4a3a', '#1c2a3a'],
})
