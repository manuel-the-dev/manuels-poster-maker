import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { canvas } from '../collage/cutout'
import { analyse, saveMask } from '../collage/segment'
import type { Figure } from '../collage/types'
import { assets } from '../lib/assets'

/** Freisteller von Hand nachbessern. Gemalt wird nur auf der Maske, nie auf dem Foto. */
export function Brush({ figure, onDone, onClose }: { figure: Figure; onDone: (p: Pick<Figure, 'maskId' | 'box' | 'cut' | 'lo' | 'hi' | 'mid' | 'sil'>) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null), view = useRef<HTMLCanvasElement>(null), wrap = useRef<HTMLDivElement>(null)
  const img = useRef<ImageBitmap | null>(null), mask = useRef<HTMLCanvasElement | null>(null)
  const past = useRef<ImageData[]>([])
  const last = useRef<{ x: number; y: number } | null>(null)
  const [erase, setErase] = useState(true)
  const [size, setSize] = useState(40)
  const [zoom, setZoom] = useState(1)
  const [fit, setFit] = useState({ w: 0, h: 0 })
  const [steps, setSteps] = useState(0)
  const [state, setState] = useState<'' | 'busy' | 'empty'>('')
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null)

  const paint = () => {
    const g = view.current?.getContext('2d'), m = mask.current, b = img.current
    if (!g || !m || !b) return
    const { width: w, height: h } = view.current!
    const cut = canvas(w, h), cg = cut.getContext('2d')!
    cg.drawImage(m, 0, 0)
    cg.globalCompositeOperation = 'source-in'
    cg.drawImage(b, 0, 0, w, h)
    g.globalAlpha = 1
    g.fillStyle = '#e5386d'
    g.fillRect(0, 0, w, h)
    g.globalAlpha = 0.32
    g.drawImage(b, 0, 0, w, h)
    g.globalAlpha = 1
    g.drawImage(cut, 0, 0)
  }

  useEffect(() => {
    dialog.current?.showModal()
    void (async () => {
      const a = assets.get(figure.imageId)!
      img.current = await createImageBitmap(await (await fetch(a.previewUrl)).blob())
      const { width: w, height: h } = img.current
      const m = canvas(w, h), g = m.getContext('2d', { willReadFrequently: true })!
      if (figure.maskId) {
        const b = await createImageBitmap(assets.get(figure.maskId)!.blob)
        g.imageSmoothingQuality = 'high'
        g.drawImage(b, 0, 0, w, h)
      } else { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h) }
      mask.current = m
      view.current!.width = w
      view.current!.height = h
      const r = wrap.current!.getBoundingClientRect(), k = Math.min((r.width - 4) / w, (r.height - 4) / h)
      setFit({ w: w * k, h: h * k })
      paint()
    })()
    return () => img.current?.close()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const at = (e: PointerEvent) => {
    const r = view.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.x) / r.width) * view.current!.width, y: ((e.clientY - r.y) / r.height) * view.current!.height }
  }
  /** Pinselradius in Maskenpixeln; am Bildschirm immer gleich groß, egal wie weit hineingezoomt ist */
  const radius = () => (size / 2 / (fit.w * zoom)) * view.current!.width
  const stamp = (x: number, y: number) => {
    const g = mask.current!.getContext('2d')!, r = Math.max(1, radius())
    const s = g.createRadialGradient(x, y, r * 0.6, x, y, r)
    s.addColorStop(0, '#fff')
    s.addColorStop(1, '#fff0')
    g.globalCompositeOperation = erase ? 'destination-out' : 'source-over'
    g.fillStyle = s
    g.beginPath()
    g.arc(x, y, r, 0, 7)
    g.fill()
    g.globalCompositeOperation = 'source-over'
  }
  const down = (e: PointerEvent) => {
    if (e.button || !mask.current) return
    e.currentTarget.setPointerCapture(e.pointerId)
    past.current.push(mask.current.getContext('2d')!.getImageData(0, 0, mask.current.width, mask.current.height))
    if (past.current.length > 15) past.current.shift()
    setSteps(past.current.length)
    setState('')
    last.current = at(e)
    stamp(last.current.x, last.current.y)
    paint()
  }
  const move = (e: PointerEvent) => {
    const r = wrap.current!.getBoundingClientRect()
    setCursor({ x: e.clientX - r.x, y: e.clientY - r.y })
    if (!last.current) return
    const p = at(e), from = last.current, d = Math.hypot(p.x - from.x, p.y - from.y), n = Math.max(1, Math.ceil(d / (radius() * 0.25)))
    for (let i = 1; i <= n; i++) stamp(from.x + ((p.x - from.x) * i) / n, from.y + ((p.y - from.y) * i) / n)
    last.current = p
    paint()
  }
  const back = () => {
    const d = past.current.pop()
    if (!d) return
    mask.current!.getContext('2d')!.putImageData(d, 0, 0)
    setSteps(past.current.length)
    paint()
  }
  const done = async () => {
    setState('busy')
    try {
      const copy = canvas(mask.current!.width, mask.current!.height)
      copy.getContext('2d')!.drawImage(mask.current!, 0, 0)
      const maskId = await saveMask(copy)
      onDone({ maskId, ...(await analyse(figure.imageId, maskId)) })
      dialog.current?.close()
    } catch { setState('empty') }
  }

  return (
    <dialog ref={dialog} className="brush" onClose={onClose} onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.stopPropagation(); back() } }}>
      <div className="brushbar">
        <h2>Freisteller nachbessern</h2>
        <div className="choice" role="group" aria-label="Pinsel">
          <button aria-pressed={erase} onClick={() => setErase(true)}>Wegnehmen</button>
          <button aria-pressed={!erase} onClick={() => setErase(false)}>Zurückholen</button>
        </div>
        <label>Pinsel<input type="range" min="6" max="160" value={size} onChange={(e) => setSize(+e.target.value)} /></label>
        <label>Zoom<input type="range" min="1" max="6" step="0.25" value={zoom} onChange={(e) => setZoom(+e.target.value)} /></label>
        <button className="secondary" disabled={!steps} onClick={back}>Strich zurück</button>
      </div>
      {state === 'empty' && <p className="note">So bleibt von der Person nichts übrig. Hol erst etwas zurück.</p>}
      <div className="brushwrap" onPointerLeave={() => setCursor(null)}>
        <div ref={wrap} className="brushscroll">
          <canvas ref={view} style={{ width: fit.w * zoom, height: fit.h * zoom }} onPointerDown={down} onPointerMove={move} onPointerUp={() => { last.current = null }} onPointerCancel={() => { last.current = null }} />
        </div>
        {cursor && <span className="ring" style={{ width: size, height: size, left: cursor.x - size / 2, top: cursor.y - size / 2 }} />}
      </div>
      <div className="brushbar">
        <p className="hint grow">Rosa ist entfernt. Das Foto selbst bleibt unverändert.</p>
        <button className="secondary" onClick={() => dialog.current?.close()}>Abbrechen</button>
        <button className="primary" disabled={state === 'busy'} onClick={() => void done()}>Übernehmen</button>
      </div>
    </dialog>
  )
}
