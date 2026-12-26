import { canvas } from '../collage/cutout'
import { paintFigures, paintGround } from '../collage/paint'
import { groundKey, previewSources } from '../collage/preview'
import { memo, useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import { assets } from '../lib/image'
import { CODE_W } from '../music/spotify'
import { textToPath } from '../poster/fonts'
import { cm, filled, sceneFor } from '../poster/formats'
import type { AlbumDoc, ImageAsset, Scene } from '../poster/types'
import type { SetDoc } from '../store'
import { Stage } from './Stage'
import { Framed, frameSize, Room } from './Frame'

interface Props { doc: AlbumDoc; cover: ImageAsset | null; upload: (f: File[]) => void; set: SetDoc; selected: string | null; select: (id: string | null) => void }

export function Preview({ doc, cover, upload, set, selected, select }: Props) {
  const fit = useRef<HTMLDivElement>(null)
  const collage = doc.mode === 'collage'
  const [over, setOver] = useState(false)
  const scene = useMemo(() => sceneFor(filled(doc), cover), [doc, cover])
  const drop = (e: DragEvent) => {
    e.preventDefault()
    setOver(false)
    const f = [...e.dataTransfer.files]
    if (f.length) upload(f)
  }
  const { out } = frameSize(doc)
  // Die Collage liegt als Zeichenfläche über dieser Marke.
  const poster = collage ? <rect data-poster width={doc.width} height={doc.height} fill="#0000" /> : <SceneGroup scene={scene} />
  const box = `${-out} ${-out} ${doc.width + 2 * out} ${doc.height + 2 * out}`
  return (
    <main className={`stage${over ? ' over' : ''}${doc.wall ? ' wall' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={drop}>
      <div className="fit" ref={fit}>
        {doc.wall
          ? <Room doc={doc}>{poster}</Room>
          : <svg className="poster" viewBox={box} role="img" aria-label={collage ? `Collage ${doc.collage.title}` : `Poster ${doc.title} von ${doc.artist}`}><Framed doc={doc}>{poster}</Framed></svg>}
        {collage && <Stage doc={doc} scene={scene} set={set} host={fit} selected={selected} select={select} />}
        {collage && !doc.collage.figures.length && <p className="drophint">Zieh Fotos hierher</p>}
      </div>
      <p className="size">
        {cm(doc.width)} × {cm(doc.height)} cm{out > 0 && `, mit Rahmen etwa ${Math.round((doc.width + 2 * out) / 10)} × ${Math.round((doc.height + 2 * out) / 10)} cm`}
      </p>
    </main>
  )
}

/** px: Breite, in der gerechnete Ebenen gezeichnet werden */
export const SceneGroup = memo(function SceneGroup({ scene, px = 1100 }: { scene: Scene; px?: number }) {
  return (
    <g>
      {scene.items.map((it, i) => {
        if (it.kind === 'layer') return <Layer key={i} scene={scene} layer={it.layer} px={px} />
        if (it.kind === 'rect') return <rect key={i} x={it.x} y={it.y} width={it.w} height={it.h} fill={it.fill ?? 'none'} stroke={it.stroke} strokeWidth={it.strokeWidth} />
        if (it.kind === 'image') {
          const href = assets.get(it.assetId)?.previewUrl, q = it.crop
          if (!q) return <image key={i} x={it.x} y={it.y} width={it.w} height={it.h} href={href} preserveAspectRatio="none" />
          return <svg key={i} x={it.x} y={it.y} width={it.w} height={it.h} viewBox={`${q.x} ${q.y} ${q.w} ${q.h}`} preserveAspectRatio="none"><image width="1" height="1" href={href} preserveAspectRatio="none" /></svg>
        }
        if (it.kind === 'path') return <path key={i} d={it.d} fill={it.fill} transform={`translate(${it.x} ${it.y}) scale(${it.w / CODE_W})`} />
        return <path key={i} d={textToPath(it)} fill={it.fill} {...(it.weight ? { stroke: it.fill, strokeWidth: it.weight * it.size, strokeLinejoin: 'round' as const } : {})} data-role={it.role} />
      })}
    </g>
  )
})

/** Gerechnete Ebene als Bild; dasselbe Zeichenwerk wie im Export. */
function Layer({ scene, layer, px }: { scene: Scene; layer: 'grund' | 'figuren'; px: number }) {
  const [url, setUrl] = useState('')
  const [tick, again] = useState(0)
  const c = scene.collage!
  const w = Math.round(px), h = Math.round((px * scene.height) / scene.width)
  const key = layer === 'grund' ? groundKey(c, w, h) : JSON.stringify([w, h, c.width, c.look, c.figures, c.seed])
  useEffect(() => {
    let alive = true
    const id = setTimeout(() => {
      const { src, ready } = previewSources(c)
      ready?.then(() => alive && again((n) => n + 1), () => {})
      if (ready && layer === 'figuren') return
      const el = canvas(w, h), g = el.getContext('2d', { willReadFrequently: true })!, k = w / scene.width
      const v = { kx: k, ky: k, ox: 0, oy: 0, w, h }
      if (layer === 'grund') paintGround(g, v, c, src)
      else paintFigures(g, v, c, src)
      el.toBlob((b) => { if (alive && b) setUrl(URL.createObjectURL(b)) }, layer === 'grund' ? 'image/jpeg' : 'image/png', 0.92)
    }, 0)
    return () => { alive = false; clearTimeout(id) }
    // key fasst alles zusammen, was das Bild verändert
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, tick])
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])
  return url ? <image width={scene.width} height={scene.height} href={url} preserveAspectRatio="none" /> : layer === 'grund' ? <rect width={scene.width} height={scene.height} fill={c.look.base} /> : null
}
