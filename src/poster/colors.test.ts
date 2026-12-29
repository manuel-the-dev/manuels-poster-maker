import { expect, it } from 'vitest'
import { templates } from './templates'
import { cover, make } from './testkit'
import { titled } from './titled'

it('Titel, Songs und kleine Texte haben eigene Farben und die Songs eine eigene Schrift', () => {
  const d = make(5, { artist: 'Pashanim', titleStyle: { ...make(1).titleStyle, color: '#ff0000' }, songColor: '#00ff00', textColor: '#0000ff', songFont: 'hoch' })
  const s = titled(d, null, (x) => templates.klassik.layout(x, 500, 700, cover))
  const of = (role: string) => s.items.flatMap((i) => (i.kind === 'text' && i.role === role ? [i] : []))
  expect(of('titel').every((i) => i.fill === '#ff0000')).toBe(true)
  for (const r of ['song', 'nr', 'zeit']) { expect(of(r).length).toBe(5); expect(of(r).every((i) => i.fill === '#00ff00' && i.font === 'hoch')).toBe(true) }
  for (const r of ['künstler', 'fakt']) expect(of(r).every((i) => i.fill === '#0000ff')).toBe(true)
})
