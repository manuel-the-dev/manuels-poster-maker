import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react'
import { canvas } from '../collage/cutout'
import { extraBox } from '../collage/extras'
import { paintGround, paintScene, type View } from '../collage/paint'
import { groundKey, previewSources } from '../collage/preview'
import { freeze } from '../collage/templates'
import type { Extra, Placement } from '../collage/types'
import type { AlbumDoc, Scene } from '../poster/types'
import type { SetDoc } from '../store'

/** Vorlagenbilder nacheinander zeichnen, damit die Bedienung dazwischen reagieren kann */
const jobs = new Set<() => void>()
let running = false
function later(job: () => void) {
  jobs.add(job)
  if (!running) {
    running = true
    const next = () => {
      const j = jobs.values().next().value
      if (!j) { running = false; return }
      jobs.delete(j)
      j()
      setTimeout(next, 0)
    }
    setTimeout(next, 60)
  }
  return () => { jobs.delete(job) }
}

/** Breite während schneller Änderungen; das scharfe Bild folgt, sobald kurz Ruhe ist */
const QUICK = 560

/**
 * Zeichnet eine Collage-Szene; nutzt genau das Zeichenwerk des Exports in Bildschirmauflösung.
 * Ist das zu langsam zum Ziehen, kommt erst eine grobe Fassung und gleich danach die scharfe.
 */
export function SceneCanvas({ scene, width, stage }: { scene: Scene; width: number; stage?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const grounds = useRef(new Map<string, HTMLCanvasElement>())
  const cost = useRef(0)
  const [tick, again] = useState(0)
  useEffect(() => {
    let alive = true, timer = 0
    const draw = (width: number) => {
      const el = ref.current
      if (!el || width < 4) return
      const t = performance.now()
      const k = width / scene.width, w = Math.round(width), h = Math.round(scene.height * k)
      const v: View = { kx: k, ky: k, ox: 0, oy: 0, w, h }
      const c = scene.collage!
      const { src, ready } = previewSources(c, stage ? 'big' : 'small')
      const key = groundKey(c, w, h)
      let ground = grounds.current.get(key)
      if (!ground) {
        ground = canvas(w, h)
        paintGround(ground.getContext('2d', { willReadFrequently: true })!, v, c, src)
        // Grob und scharf je einmal behalten
        if (grounds.current.size >= 2) grounds.current.delete(grounds.current.keys().next().value!)
        grounds.current.set(key, ground)
      }
      ready?.then(() => alive && again((n) => n + 1), () => {})
      if (el.width !== w || el.height !== h) { el.width = w; el.height = h }
      paintScene(el.getContext('2d', { willReadFrequently: true })!, scene, v, src, ground)
      return performance.now() - t
    }
    if (!stage) {
      const stop = later(() => { if (alive) draw(width) })
      return () => { alive = false; stop() }
    }
    const id = requestAnimationFrame(() => {
      if (cost.current > 22 && width > QUICK) {
        draw(QUICK)
        timer = window.setTimeout(() => { cost.current = draw(width) ?? 0 }, 140)
      } else cost.current = draw(width) ?? 0
    })
    return () => { alive = false; cancelAnimationFrame(id); clearTimeout(timer) }
  }, [scene, width, stage, tick])
  return <canvas ref={ref} data-stage={stage || undefined} />
}

/** Alles, was sich auf dem Poster anfassen lässt: Personen, Texte, Formen */
interface Item { id: string; cx: number; cy: number; w: number; h: number; rot: number; flip: boolean; extra?: Extra }
type Drag = { mode: 'move' | 'scale' | 'rotate'; id: string; px: number; py: number; start: Item; all: Record<string, Placement>; key: string }
type Pinch = { id: string; dist: number; angle: number; mx: number; my: number; start: Item; all: Record<string, Placement>; key: string }

interface Props { doc: AlbumDoc; scene: Scene; set: SetDoc; host: RefObject<HTMLDivElement | null>; selected: string | null; select: (id: string | null) => void }

/** Bedienbare Fläche genau über dem Poster: anfassen, verschieben, skalieren, drehen. Zwei Finger ziehen groß und drehen. */
export function Stage({ doc, scene, set, host, selected, select }: Props) {
  const [rect, setRect] = useState({ x: 0, y: 0, w: 0, h: 0 })
  const [tick, setTick] = useState(0)
  const [guide, setGuide] = useState({ x: false, y: false })
  const box = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null), pinch = useRef<Pinch | null>(null)
  const fingers = useRef(new Map<number, { x: number; y: number }>())

  useLayoutEffect(() => {
    const p = host.current?.querySelector('[data-poster]')?.getBoundingClientRect(), o = host.current?.getBoundingClientRect()
    if (!p || !o) return
    const n = { x: p.x - o.x, y: p.y - o.y, w: p.width, h: p.height }
    setRect((r) => (Math.abs(r.x - n.x) + Math.abs(r.y - n.y) + Math.abs(r.w - n.w) + Math.abs(r.h - n.h) < 0.1 ? r : n))
  }, [host, doc.width, doc.height, doc.frame, doc.mat, doc.wall, tick])
  useEffect(() => {
    if (!host.current) return
    const ro = new ResizeObserver(() => setTick((t) => t + 1))
    ro.observe(host.current)
    return () => ro.disconnect()
  }, [host])

  const { width: W, height: H } = scene, min = Math.min(W, H)
  const figs = scene.collage!.figures
  const thing = (e: Extra): Item => ({ id: e.id, ...extraBox(e, W, H), rot: e.rot, flip: false, extra: e })
  const over = doc.collage.extras.filter((e) => !e.behind).map(thing), under = doc.collage.extras.filter((e) => e.behind).map(thing)
  const items: Item[] = [...under, ...figs, ...over]
  const k = rect.w / W || 1
  const point = (e: { clientX: number; clientY: number }) => {
    const r = box.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.x) / r.width) * W, y: ((e.clientY - r.y) / r.height) * H }
  }
  /** Lage des Zeigers in der gedrehten Fläche; 0 bis 1 liegt innen */
  const local = (f: Item, x: number, y: number) => {
    const a = (-f.rot * Math.PI) / 180, dx = x - f.cx, dy = y - f.cy
    return { u: (dx * Math.cos(a) - dy * Math.sin(a)) * (f.flip ? -1 : 1) / f.w + 0.5, v: (dx * Math.sin(a) + dy * Math.cos(a)) / f.h + 0.5 }
  }
  /** Oberstes Teil unter dem Zeiger; durchsichtige Stellen einer Person lassen den Klick durch. */
  const hit = (x: number, y: number): Item | null => {
    const { src } = previewSources(scene.collage!)
    const touch = (f: Item) => {
      // Dünne Schrift braucht etwas Rand zum Treffen.
      const { u, v } = local(f, x, y), ru = 10 / k / f.w, rv = 10 / k / f.h
      return u > -ru && v > -rv && u < 1 + ru && v < 1 + rv
    }
    const top = [...over].reverse().find(touch)
    if (top) return top
    for (const f of [...figs].reverse()) {
      const { u, v } = local(f, x, y)
      if (u < 0 || v < 0 || u >= 1 || v >= 1 || y > scene.collage!.clipY) continue
      const a = src.cutout(f.id)?.alpha
      if (!a || a[Math.floor(v * 48) * 48 + Math.floor(u * 48)] > 40) return f
    }
    return [...under].reverse().find(touch) ?? null
  }
  /** x, y, s, rot gelten für Personen und freie Teile gleich. */
  const place = (f: Item, all: Record<string, Placement>, p: { x?: number; y?: number; s?: number; rot?: number }, key: string) =>
    set((d) => ({
      collage: f.extra
        ? { ...d.collage, extras: d.collage.extras.map((e) => (e.id === f.id ? { ...e, ...p } : e)) }
        : { ...d.collage, placements: { ...all, [f.id]: { ...all[f.id], ...p } } },
    }), key)
  const sizeOf = (f: Item) => (f.extra ? f.w : f.h) / min
  const limit = (s: number) => Math.min(6, Math.max(0.03, s))
  const turn = (r: number) => ((((r + 180) % 360) + 360) % 360) - 180

  const down = (e: PointerEvent, mode?: Drag['mode']) => {
    if (e.button) return
    const p = point(e)
    fingers.current.set(e.pointerId, p)
    if (fingers.current.size === 2) {
      // Zweiter Finger: ab jetzt größer, kleiner, drehen
      const f = items.find((x) => x.id === selected)
      drag.current = null
      if (!f) return
      const [a, b] = [...fingers.current.values()]
      pinch.current = { id: f.id, dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), angle: Math.atan2(b.y - a.y, b.x - a.x), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, start: f, all: freeze(scene), key: `pinch${f.id}${e.timeStamp}` }
      box.current!.setPointerCapture(e.pointerId)
      e.stopPropagation()
      return
    }
    const f = mode ? items.find((x) => x.id === selected) : hit(p.x, p.y)
    box.current!.setPointerCapture(e.pointerId)
    // Auf leerer Fläche bleibt die Auswahl beim Tippen mit dem Finger, bis klar ist, dass kein zweiter kommt.
    if (!f) { if (e.pointerType !== 'touch') select(null); return }
    select(f.id)
    e.stopPropagation()
    drag.current = { mode: mode ?? 'move', id: f.id, px: p.x, py: p.y, start: f, all: freeze(scene), key: `drag${f.id}${e.timeStamp}` }
  }
  const move = (e: PointerEvent) => {
    if (!fingers.current.has(e.pointerId)) return
    const p = point(e)
    fingers.current.set(e.pointerId, p)
    const z = pinch.current
    if (z && fingers.current.size >= 2) {
      const [a, b] = [...fingers.current.values()], s = z.start
      const angle = ((Math.atan2(b.y - a.y, b.x - a.x) - z.angle) * 180) / Math.PI
      let rot = turn(s.rot + angle)
      if (Math.abs(rot) < 3) rot = 0
      place(s, z.all, { s: limit((sizeOf(s) * Math.hypot(a.x - b.x, a.y - b.y)) / z.dist), rot, x: (s.cx + (a.x + b.x) / 2 - z.mx) / W, y: (s.cy + (a.y + b.y) / 2 - z.my) / H }, z.key)
      return
    }
    const d = drag.current
    if (!d) return
    const s = d.start
    if (Math.hypot(p.x - d.px, p.y - d.py) * k < 3) return
    if (d.mode === 'move') {
      let x = s.cx + p.x - d.px, y = s.cy + p.y - d.py
      // Nahe der Mitte einrasten; mit gedrückter Umschalttaste nicht
      const near = 7 / k, gx = !e.shiftKey && Math.abs(x - W / 2) < near, gy = !e.shiftKey && Math.abs(y - H / 2) < near
      if (gx) x = W / 2
      if (gy) y = H / 2
      setGuide((g) => (g.x === gx && g.y === gy ? g : { x: gx, y: gy }))
      place(s, d.all, { x: x / W, y: y / H }, d.key)
    } else if (d.mode === 'scale') {
      const f = Math.hypot(p.x - s.cx, p.y - s.cy) / Math.max(1, Math.hypot(d.px - s.cx, d.py - s.cy))
      place(s, d.all, { s: limit(sizeOf(s) * f) }, d.key)
    } else {
      let r = turn(s.rot + ((Math.atan2(p.y - s.cy, p.x - s.cx) - Math.atan2(d.py - s.cy, d.px - s.cx)) * 180) / Math.PI)
      if (e.shiftKey) r = Math.round(r / 15) * 15
      else if (Math.abs(r) < 1.5) r = 0
      place(s, d.all, { rot: r }, d.key)
    }
  }
  const up = (e: PointerEvent) => {
    const tapped = fingers.current.size === 1 && !drag.current && !pinch.current && e.type === 'pointerup'
    fingers.current.delete(e.pointerId)
    if (tapped) select(null)
    if (!fingers.current.size) pinch.current = null
    drag.current = null
    setGuide((g) => (g.x || g.y ? { x: false, y: false } : g))
  }
  const f = items.find((x) => x.id === selected)
  const keys = (e: KeyboardEvent) => {
    const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
    if (e.key === 'Escape') select(null)
    if (!f) return
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      select(null)
      set((d) => ({ collage: { ...d.collage, extras: d.collage.extras.filter((x) => x.id !== f.id), figures: d.collage.figures.filter((x) => x.id !== f.id), mainId: d.collage.mainId === f.id ? null : d.collage.mainId } }))
      return
    }
    if (!by) return
    e.preventDefault()
    const step = e.shiftKey ? 0.02 : 0.004
    place(f, freeze(scene), { x: f.cx / W + by[0] * step, y: f.cy / H + by[1] * step * (W / H) }, `keys${f.id}`)
  }

  const px = 1 / k, grip = matchMedia('(pointer: coarse)').matches ? 11 : 6
  return (
    <div ref={box} className={`collage${doc.frame !== 'ohne' ? ' framed' : ''}`} style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }} tabIndex={0} aria-label="Collage. Person, Text oder Form anklicken, dann mit den Pfeiltasten verschieben."
      onPointerDown={(e) => down(e)} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={keys}>
      <SceneCanvas scene={scene} width={Math.min(1700, rect.w * Math.min(2, window.devicePixelRatio || 1))} stage />
      <svg viewBox={`0 0 ${W} ${H}`}>
        {guide.x && <line x1={W / 2} x2={W / 2} y1="0" y2={H} className="sel" />}
        {guide.y && <line y1={H / 2} y2={H / 2} x1="0" x2={W} className="sel" />}
        {f && (
          <g transform={`translate(${f.cx} ${f.cy}) rotate(${f.rot})`}>
            <rect x={-f.w / 2} y={-f.h / 2} width={f.w} height={f.h} className="sel" />
            <line x1="0" y1={-f.h / 2} x2="0" y2={-f.h / 2 - 26 * px} className="sel" />
            <circle cx="0" cy={-f.h / 2 - 26 * px} r={(grip + 1) * px} className="grip turn" onPointerDown={(e) => down(e, 'rotate')} />
            {[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => (
              <rect key={`${a}${b}`} x={(a * f.w) / 2 - grip * px} y={(b * f.h) / 2 - grip * px} width={2 * grip * px} height={2 * grip * px} className={`grip ${a * b > 0 ? 'nwse' : 'nesw'}`} onPointerDown={(e) => down(e, 'scale')} />
            ))}
          </g>
        )}
      </svg>
    </div>
  )
}
