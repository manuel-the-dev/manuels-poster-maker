import type { AlbumDoc, ImageAsset, Scene, TitleFont } from '../types'
import { achse } from './achse'
import { gross } from './gross'
import { kante } from './kante'
import { klassik } from './klassik'
import { etikett, kopie, nebel, player, pur, schnitt, tour } from './neu'
import { baender, echo, galerie, kacheln, platte, riesig, sofort, szenen, vollbild, zeilen } from './single'
import { takt } from './takt'

/** Höchstens drei Songs: Die Single-Vorlagen stehen zuerst. */
export const isSingle = (d: AlbumDoc) => { const n = d.tracks.filter((t) => t.title.trim()).length; return n > 0 && n <= 3 }

/** Titelschrift, die eine Vorlage von sich aus mitbringt */
export const TITLE_FONTS: Partial<Record<AlbumDoc['template'], TitleFont>> = { tour: 'breit', kopie: 'gotik', schnitt: 'weit', etikett: 'breit', pur: 'schwung',
  platte: 'breit', sofort: 'hand', zeilen: 'serif', szenen: 'kursiv', baender: 'hoch', kacheln: 'weit', riesig: 'hoch', echo: 'breit' }

export const templates: Record<AlbumDoc['template'], { name: string; /** Entworfen für einen einzelnen Song */ single?: true; layout: (d: AlbumDoc, w: number, h: number, c: ImageAsset | null) => Scene }> = {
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
  vollbild: { name: 'Vollbild', single: true, layout: vollbild },
  platte: { name: 'Platte', single: true, layout: platte },
  riesig: { name: 'Riesig', single: true, layout: riesig },
  sofort: { name: 'Sofortbild', single: true, layout: sofort },
  baender: { name: 'Bänder', single: true, layout: baender },
  echo: { name: 'Echo', single: true, layout: echo },
  zeilen: { name: 'Zeilen', single: true, layout: zeilen },
  szenen: { name: 'Szenen', single: true, layout: szenen },
  kacheln: { name: 'Kacheln', single: true, layout: kacheln },
  galerie: { name: 'Galerie', single: true, layout: galerie },
}
