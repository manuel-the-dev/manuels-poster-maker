import type { AlbumDoc, ImageAsset, Scene, TitleFont } from '../types'
import { achse } from './achse'
import { gross } from './gross'
import { kante } from './kante'
import { klassik } from './klassik'
import { etikett, kopie, nebel, player, pur, schnitt, tour } from './neu'
import { takt } from './takt'

/** Titelschrift, die eine Vorlage von sich aus mitbringt */
export const TITLE_FONTS: Partial<Record<AlbumDoc['template'], TitleFont>> = { tour: 'breit', kopie: 'gotik', schnitt: 'weit', etikett: 'breit', pur: 'schwung' }

export const templates: Record<AlbumDoc['template'], { name: string; layout: (d: AlbumDoc, w: number, h: number, c: ImageAsset | null) => Scene }> = {
  klassik: { name: 'Klassik', layout: klassik },
  achse: { name: 'Achse', layout: achse },
  kante: { name: 'Kante', layout: kante },
  gross: { name: 'Groß', layout: gross },
  takt: { name: 'Takt', layout: takt },
  tour: { name: 'Tour', layout: tour },
  player: { name: 'Player', layout: player },
  nebel: { name: 'Nebel', layout: nebel },
  pur: { name: 'Pur', layout: pur },
  schnitt: { name: 'Schnitt', layout: schnitt },
  kopie: { name: 'Kopie', layout: kopie },
  etikett: { name: 'Etikett', layout: etikett },
}
