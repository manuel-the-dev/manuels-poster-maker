import { expect, it } from 'vitest'
import { emptyDoc } from '../store'
import './testkit'
import { signOf } from './titled'
import type { AlbumDoc } from './types'

it('Unterschrift kommt bei Souly von selbst, sonst nur auf Wunsch', () => {
  const d = (artist: string, show: boolean | null = null): AlbumDoc => ({ ...emptyDoc, artist, sign: { ...emptyDoc.sign, show } })
  expect(signOf(d('Souly'))).toBe('Souly')
  expect(signOf(d('Souly & lucidbeatz'))).toBe('Souly')
  expect(signOf(d('Pashanim'))).toBe('')
  expect(signOf(d('Pashanim', true))).toBe('Pashanim')
  expect(signOf(d('Souly', false))).toBe('')
})
