import { describe, expect, it } from 'vitest'
import { sort } from './index'
import { bare, isExact, lead, tips } from './songs'
import type { Hit } from './types'

const e = (artistName: string, trackName: string) => ({ artistName, trackName })
const hit = (p: Partial<Hit>): Hit => ({ key: Math.random() + '', source: 'itunes', id: '1', title: 'x', artist: 'y', year: '2024', kind: 'Album', trackCount: 9, thumb: '', ...p })

describe('Songsuche', () => {
  it('findet den Künstler zum Songtitel, auch ohne dass er genannt wird', () => {
    const list = [e('Ringelspü', 'Nimm de Maske weg'), e('Souly', 'Maske weg'), e('Souly', 'Maske weg (Paused)'), e('Souly', 'Maske weg'), e('Sido', "Aus'm Weg")]
    expect(tips('maske weg', list)).toEqual([{ artist: 'Souly', exact: true, count: 3 }, { artist: 'Ringelspü', exact: false, count: 1 }])
    expect(tips('Maske Weg souly', list)[0]).toMatchObject({ artist: 'Souly', exact: true })
    expect(tips('maske weg', [{} as never, e('', 'Maske weg')])).toEqual([])
  })
  it('sieht über Zusätze und Gäste hinweg', () => {
    expect(bare('Komet (feat. Apache 207) - Live')).toBe('komet')
    expect(lead('Udo Lindenberg & Apache 207')).toBe('Udo Lindenberg')
    expect(lead('Xavier Naidoo')).toBe('Xavier Naidoo')
    expect(isExact('udo lindenberg komet', 'Komet', 'Udo Lindenberg & Apache 207')).toBe(true)
    expect(isExact('komet', 'Komet Mond', 'A')).toBe(false)
  })
  it('stellt den bekannten genauen Treffer vor unbekannte, Teiltreffer und DJ-Mixe', () => {
    const r = sort([hit({ artist: 'Wer', song: 'Maske weg' }), hit({ artist: 'Ringelspü', song: 'Nimm de Maske weg', fame: 9 }), hit({ artist: 'DJ', song: 'Maske weg (Mixed)', fame: 9 }), hit({ artist: 'Souly', title: 'Maske weg', song: 'Maske weg', kind: 'Single', fame: 8 }), hit({ artist: 'Souly', title: 'traence', song: 'Maske weg', fame: 8 })], 'maske weg')
    expect(r.map((h) => h.title + h.artist).slice(0, 3)).toEqual(['traenceSouly', 'Maske wegSouly', 'xWer'])
  })
})
