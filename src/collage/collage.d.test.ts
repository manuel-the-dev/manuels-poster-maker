import { describe, expect, it } from 'vitest'
import { within } from './cutout'
import { info, make } from './kit'
import { collageScene } from './templates'

describe('Raster', () => {
  it('füllt das Poster lückenlos, zeigt jedes Foto einmal und verzerrt nichts', () => {
    for (const [W, H] of [[210, 297], [700, 500], [300, 300]]) for (let n = 0; n <= 9; n++) {
      const f = collageScene(make({ template: 'raster' }, n, W, H), W, H, info).collage!.figures
      expect(f).toHaveLength(n)
      if (n) expect(f.reduce((a, x) => a + x.w * x.h, 0)).toBeCloseTo(W * H, 3)
      for (const x of f) {
        const a = info(x.imageId)
        expect((x.box.w * a.width) / (x.box.h * a.height)).toBeCloseTo(x.w / x.h, 5)
        expect(x.box.x).toBeGreaterThanOrEqual(0); expect(x.box.x + x.box.w).toBeLessThanOrEqual(1.000001)
        expect(x.box.y).toBeGreaterThanOrEqual(0); expect(x.box.y + x.box.h).toBeLessThanOrEqual(1.000001)
      }
    }
  })
})

it('Ausschnitte ragen nie über das Foto hinaus', () => {
  for (const full of [743, 900, 1080, 1440, 2880]) for (let a = 0; a < 256; a++) for (let b = a + 1; b <= 256; b += 5) {
    const [at, n] = within(a / 256, (b - a) / 256, full)
    expect(at >= 0 && n >= 1 && at + n <= full && Number.isInteger(at) && Number.isInteger(n)).toBe(true)
  }
  expect(within(0.484375, 0.515625, 1440)).toEqual([697, 743])
})
