import { expect, it } from 'vitest'
import { withBleed } from '../poster/formats'
import { info, make } from './kit'
import { hash } from './noise'
import { collageScene } from './templates'

it('führt angeschnittene Personen bis hinter den Beschnitt', () => {
  const doc = make({ template: 'reihe' }, 3)
  const plain = collageScene(doc, 500, 700, info), wide = withBleed(plain, 3)
  wide.collage!.figures.forEach((f, i) => {
    const p = plain.collage!.figures[i]
    if (Math.abs(p.cy + p.h / 2 - 700) < 1) expect(f.cy + f.h / 2).toBeGreaterThanOrEqual(703)
    expect(f.w / f.h).toBeCloseTo(p.w / p.h, 6)
    expect(f.w / p.w).toBeLessThan(1.05)
  })
})

it('Zufall hängt nur von der Stelle ab und ist gleichmäßig verteilt', () => {
  let sum = 0
  for (let i = 0; i < 20000; i++) sum += hash(i % 200, (i / 200) | 0, 3)
  expect(sum / 20000).toBeCloseTo(0.5, 1)
  expect(hash(5, 9, 1)).toBe(hash(5, 9, 1))
})
