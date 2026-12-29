import { expect, it } from 'vitest'
import { wholeImage } from './pdf'

it('setzt Bildausschnitte im PDF unverzerrt an die richtige Stelle', () => {
  expect(wholeImage({ x: 5, y: 6, w: 7, h: 8 })).toEqual({ x: 5, y: 6, w: 7, h: 8 })
  const p = wholeImage({ x: 10, y: 20, w: 90, h: 30, crop: { x: 0, y: 1 / 3, w: 1, h: 1 / 3 } })
  expect(p.w).toBeCloseTo(p.h); expect(p.y + p.h / 3).toBeCloseTo(20); expect(p.x).toBeCloseTo(10)
})
