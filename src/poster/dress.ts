import { plainLook, type Look, type PlacedFigure } from '../collage/types'
import { backdropOf, groundOf, quietZones } from './backdrop'
import { templates } from './templates'
import type { AlbumDoc, ImageAsset, Scene, SceneItem } from './types'

/** Sind Effekte auf dem Cover eingeschaltet? */
const active = (l: Partial<Look>) => (l.tone ?? 'farbe') !== 'farbe' || !!(l.halftone || l.grain || l.contrast || l.slices || l.glitch || l.trail || l.glow)

/** Effekte, wie sie gerade auf dem Cover liegen: Vorlage plus eigene Änderungen */
export function coverFx(doc: AlbumDoc, cover: ImageAsset | null): Partial<Look> {
  if (!cover) return doc.coverLook
  const s = templates[doc.template].layout(doc, doc.width, doc.height, cover)
  return Object.assign({}, ...s.items.map((i) => (i.kind === 'image' ? i.fx : null)), doc.coverLook)
}

/**
 * Gibt einem Album-Poster seinen gerechneten Untergrund und Bildeffekte.
 * Die Vorlagen selbst liefern nur Flächen, Bilder und Text.
 */
export function dress(scene: Scene, doc: AlbumDoc, cover: ImageAsset | null): Scene {
  const { kind, dark } = backdropOf(doc, cover)
  const { width, height } = scene, u = Math.min(width, height) / 100
  const base = scene.items[0].kind === 'rect' ? scene.items[0].fill ?? '#000000' : '#000000'
  const fx = Object.assign({}, ...scene.items.map((i) => (i.kind === 'image' ? i.fx : null)), doc.coverLook) as Partial<Look>
  const raster = kind !== 'farbe' || doc.backdrop.grain > 0
  const effects = active(fx) || !!scene.shade
  if (!raster && !effects) return scene

  const figures: PlacedFigure[] = []
  const items: SceneItem[] = []
  scene.items.forEach((i, n) => {
    if (n === 0 && raster) items.push({ kind: 'layer', layer: 'grund', x: 0, y: 0, w: width, h: height })
    else if (i.kind === 'image' && effects) {
      if (!figures.length) items.push({ kind: 'layer', layer: 'figuren', x: 0, y: 0, w: width, h: height })
      const id = `cover${figures.length}`
      figures.push({ id, imageId: i.assetId, maskId: null, box: i.crop ?? { x: 0, y: 0, w: 1, h: 1 }, lo: 0, hi: 1, mid: cover?.mid, fade: { l: false, t: false, r: false, b: false }, cx: i.x + i.w / 2, cy: i.y + i.h / 2, w: i.w, h: i.h, rot: 0, flip: false, z: figures.length })
    } else items.push(i)
  })
  return {
    ...scene, items,
    collage: {
      width, height, u, seed: doc.backdrop.seed, patches: [], figures, clipY: height + 50, floor: 0, ...(scene.shade ? { shade: scene.shade } : {}),
      look: { ...plainLook, tone: 'farbe', contrast: 0, grain: 0, glowColor: doc.palette[0] ?? '#ffffff', ...fx, base, base2: base, coarse: doc.backdrop.grain || (kind === 'farbe' ? 0 : 9) },
      ...(kind === 'grunge' ? { quiet: quietZones(items, u) } : {}),
      ...(kind !== 'farbe' ? { ground: groundOf(doc.backdrop, kind, dark, cover, doc.palette) } : {}),
    },
  }
}
