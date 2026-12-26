import { makeCutout, type Cutout } from '../collage/cutout'
import type { Sources } from '../collage/paint'
import type { ImageAsset, Scene } from '../poster/types'

/** Lädt für den Export alle Bilder in Originalgröße, nie die Vorschaufassungen. */
export async function originals(scene: Scene, get: (id: string) => ImageAsset | undefined): Promise<Sources & { free: () => void }> {
  const images = new Map<string, ImageBitmap>(), cutouts = new Map<string, Cutout>()
  const load = async (id: string) => {
    const a = get(id)
    if (!a) throw new Error('Ein Bild fehlt.')
    return createImageBitmap(a.blob)
  }
  for (const i of scene.items) if (i.kind === 'image' && !images.has(i.assetId)) images.set(i.assetId, await load(i.assetId))
  const back = scene.collage?.ground?.imageId
  if (back && !images.has(back)) images.set(back, await load(back))
  for (const f of scene.collage?.figures ?? []) {
    const img = await load(f.imageId), mask = f.maskId ? await load(f.maskId) : null
    cutouts.set(f.id, makeCutout(img, mask, f, scene.collage!.look))
    img.close()
    mask?.close()
  }
  return {
    image: (id) => images.get(id) ?? null,
    cutout: (id) => cutouts.get(id) ?? null,
    free: () => {
      images.forEach((b) => b.close())
      cutouts.forEach((c) => { c.photo.width = c.shape.width = c.shadow.width = 0 })
    },
  }
}
