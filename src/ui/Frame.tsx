import type { ReactNode } from 'react'
import type { AlbumDoc, FrameStyle } from '../poster/types'

const LOOK: Record<Exclude<FrameStyle, 'ohne'>, { base: string; shade: string; sides: [number, number, number, number]; profile: number }> = {
  // Helligkeit der vier Leisten: oben, rechts, unten, links (Licht von links oben)
  schwarz: { base: '#1d1d1d', shade: '#fff', sides: [0.09, 0.02, 0.0, 0.05], profile: 1 },
  weiss: { base: '#f7f7f5', shade: '#000', sides: [0.0, 0.07, 0.1, 0.03], profile: 1 },
  eiche: { base: '#c9a372', shade: '#3a1e00', sides: [0.0, 0.12, 0.17, 0.05], profile: 1 },
  alu: { base: '#c3c6c8', shade: '#000', sides: [0.0, 0.14, 0.2, 0.06], profile: 0.55 },
}

/** Rahmenmaße in echten Millimetern, damit die Proportion zum Poster stimmt. */
export function frameSize(doc: AlbumDoc) {
  if (doc.frame === 'ohne') return { bar: 0, mat: 0, out: 0 }
  const side = Math.min(doc.width, doc.height)
  const bar = Math.min(24, Math.max(13, side * 0.045)) * LOOK[doc.frame].profile
  const mat = doc.mat ? Math.min(90, Math.max(30, side * 0.14)) : 0
  return { bar, mat, out: bar + mat }
}

export function Framed({ doc, children }: { doc: AlbumDoc; children: ReactNode }) {
  const { width: W, height: H } = doc
  if (doc.frame === 'ohne') return <>{children}</>
  const { bar: b, mat, out: o } = frameSize(doc)
  const look = LOOK[doc.frame]
  const x0 = -o, y0 = -o, x1 = W + o, y1 = H + o
  const sides = [
    `${x0},${y0} ${x1},${y0} ${x1 - b},${y0 + b} ${x0 + b},${y0 + b}`,
    `${x1},${y0} ${x1},${y1} ${x1 - b},${y1 - b} ${x1 - b},${y0 + b}`,
    `${x1},${y1} ${x0},${y1} ${x0 + b},${y1 - b} ${x1 - b},${y1 - b}`,
    `${x0},${y1} ${x0},${y0} ${x0 + b},${y0 + b} ${x0 + b},${y1 - b}`,
  ]
  const iw = W + 2 * mat, ih = H + 2 * mat
  const shadow = b * 0.75
  return (
    <>
      <defs>
        <linearGradient id="lip-y" x2="0" y2="1"><stop stopOpacity=".3" /><stop offset="1" stopOpacity="0" /></linearGradient>
        <linearGradient id="lip-x"><stop stopOpacity=".2" /><stop offset="1" stopOpacity="0" /></linearGradient>
        {doc.frame === 'eiche' && [false, true].map((v) => (
          <filter key={String(v)} id={v ? 'oak-v' : 'oak-h'} x="0" y="0" width="1" height="1" colorInterpolationFilters="sRGB">
            <feTurbulence type="fractalNoise" baseFrequency={v ? '0.35 0.006' : '0.006 0.35'} numOctaves="3" seed={v ? 4 : 9} />
            <feColorMatrix values="0 0 0 0 .38  0 0 0 0 .22  0 0 0 0 .07  1.5 0 0 0 -.52" />
            <feComposite in2="SourceGraphic" operator="in" />
          </filter>
        ))}
      </defs>
      {mat > 0 && (
        <>
          <rect x={-mat} y={-mat} width={iw} height={ih} fill="#fbfbf9" />
          {/* Schrägschnitt des Passepartouts */}
          <rect x={-1.2} y={-1.2} width={W + 2.4} height={H + 2.4} fill="#d9d9d5" />
          <path d={`M${-1.2} ${H + 1.2}V${-1.2}H${W + 1.2}l-1.200 1.200H0V${H}z`} fill="#b9b9b5" />
        </>
      )}
      {children}
      <rect x={-mat} y={-mat} width={iw} height={shadow} fill="url(#lip-y)" />
      <rect x={-mat} y={-mat} width={shadow * 0.8} height={ih} fill="url(#lip-x)" />
      {sides.map((points, i) => (
        <g key={i}>
          <polygon points={points} fill={look.base} />
          {doc.frame === 'eiche' && <polygon points={points} filter={`url(#${i % 2 ? 'oak-v' : 'oak-h'})`} />}
          <polygon points={points} fill={look.shade} opacity={look.sides[i]} />
        </g>
      ))}
      <rect x={-mat} y={-mat} width={iw} height={ih} fill="none" stroke="#000" strokeOpacity=".28" strokeWidth={b * 0.05} />
    </>
  )
}

/** Schlichte Wand mit Sideboard (160 × 48 cm) als Größenvergleich, alles maßstäblich. */
export function Room({ doc, children }: { doc: AlbumDoc; children: ReactNode }) {
  const { out } = frameSize(doc)
  const { width: W, height: H } = doc
  // Boden bei y = 0, nach oben negativ. Postermitte auf Augenhöhe, mindestens 12 cm über dem Möbel.
  const cy = Math.min(-1530, -480 - 120 - out - H / 2)
  const top = cy - H / 2 - out
  const vw = Math.max(1900, W + 2 * out + 500)
  return (
    <svg className="room" viewBox={`${-vw / 2} ${top - 260} ${vw} ${-top + 260 + 150}`} role="img" aria-label="Poster an der Wand">
      <defs>
        <linearGradient id="wall" x2="1" y2="1"><stop stopColor="#eceeee" /><stop offset="1" stopColor="#d3d7d8" /></linearGradient>
        <filter id="soft" x="-1" y="-1" width="3" height="3"><feGaussianBlur stdDeviation="22" /></filter>
        <filter id="near" x="-1" y="-1" width="3" height="3"><feGaussianBlur stdDeviation="5" /></filter>
      </defs>
      <rect x="-9000" y="-9000" width="18000" height="9000" fill="#e0e3e4" />
      <rect x={-vw} y={top - 1500} width={2 * vw} height={-top + 1500} fill="url(#wall)" opacity=".55" />
      <rect x="-9000" y="0" width="18000" height="6000" fill="#a89f93" />
      <rect x="-9000" y="-70" width="18000" height="70" fill="#f1f3f3" />
      <rect x="-9000" y="-2" width="18000" height="5" fill="#7d756b" />
      <ellipse cx="0" cy="14" rx="830" ry="16" fill="#000" opacity=".28" filter="url(#near)" />
      <g fill="#33383a">
        <rect x="-740" y="-130" width="26" height="140" /><rect x="714" y="-130" width="26" height="140" />
        <rect x="-800" y="-480" width="1600" height="360" />
      </g>
      <rect x="-800" y="-480" width="1600" height="16" fill="#454b4e" />
      <path d="M-267-456V-128M267-456V-128" stroke="#23282a" strokeWidth="5" />
      <g transform={`translate(${-W / 2} ${cy - H / 2})`}>
        <rect x={-out + 8} y={-out + 24} width={W + 2 * out} height={H + 2 * out} opacity=".3" filter="url(#soft)" />
        <rect x={-out + 1} y={-out + 5} width={W + 2 * out} height={H + 2 * out} opacity=".3" filter="url(#near)" />
        <Framed doc={doc}>{children}</Framed>
      </g>
    </svg>
  )
}
