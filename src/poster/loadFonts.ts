import regular from '@expo-google-fonts/schibsted-grotesk/400Regular/SchibstedGrotesk_400Regular.ttf?url'
import medium from '@expo-google-fonts/schibsted-grotesk/500Medium/SchibstedGrotesk_500Medium.ttf?url'
import bold from '@expo-google-fonts/schibsted-grotesk/700Bold/SchibstedGrotesk_700Bold.ttf?url'
import display from '@expo-google-fonts/archivo-narrow/700Bold/ArchivoNarrow_700Bold.ttf?url'
import hoch from '@expo-google-fonts/anton/400Regular/Anton_400Regular.ttf?url'
import breit from '@expo-google-fonts/archivo-black/400Regular/ArchivoBlack_400Regular.ttf?url'
import weit from '@expo-google-fonts/unbounded/800ExtraBold/Unbounded_800ExtraBold.ttf?url'
import gotik from '@expo-google-fonts/grenze-gotisch/800ExtraBold/GrenzeGotisch_800ExtraBold.ttf?url'
import serif from '@expo-google-fonts/instrument-serif/400Regular/InstrumentSerif_400Regular.ttf?url'
import pixel from '@expo-google-fonts/pixelify-sans/700Bold/PixelifySans_700Bold.ttf?url'
import schwung from '@expo-google-fonts/monsieur-la-doulaise/400Regular/MonsieurLaDoulaise_400Regular.ttf?url'
import feder from '@expo-google-fonts/pinyon-script/400Regular/PinyonScript_400Regular.ttf?url'
import signatur from '@expo-google-fonts/mrs-saint-delafield/400Regular/MrsSaintDelafield_400Regular.ttf?url'
import hand from '@expo-google-fonts/dancing-script/700Bold/DancingScript_700Bold.ttf?url'
import kursiv from '@expo-google-fonts/playfair-display/700Bold_Italic/PlayfairDisplay_700Bold_Italic.ttf?url'
import eng4 from '@expo-google-fonts/archivo-narrow/400Regular/ArchivoNarrow_400Regular.ttf?url'
import eng5 from '@expo-google-fonts/archivo-narrow/500Medium/ArchivoNarrow_500Medium.ttf?url'
import buch4 from '@expo-google-fonts/source-serif-4/400Regular/SourceSerif4_400Regular.ttf?url'
import buch5 from '@expo-google-fonts/source-serif-4/500Medium/SourceSerif4_500Medium.ttf?url'
import buch7 from '@expo-google-fonts/source-serif-4/700Bold/SourceSerif4_700Bold.ttf?url'
import mono4 from '@expo-google-fonts/ibm-plex-mono/400Regular/IBMPlexMono_400Regular.ttf?url'
import mono5 from '@expo-google-fonts/ibm-plex-mono/500Medium/IBMPlexMono_500Medium.ttf?url'
import mono7 from '@expo-google-fonts/ibm-plex-mono/700Bold/IBMPlexMono_700Bold.ttf?url'
import regularF from '@expo-google-fonts/onest/400Regular/Onest_400Regular.ttf?url'
import mediumF from '@expo-google-fonts/onest/500Medium/Onest_500Medium.ttf?url'
import boldF from '@expo-google-fonts/onest/700Bold/Onest_700Bold.ttf?url'
import { registerFont } from './fonts'

const bytes = async (url: string) => {
  const r = await fetch(url)
  if (!r.ok) throw new Error('Schrift konnte nicht geladen werden')
  return new Uint8Array(await r.arrayBuffer())
}

export async function loadFonts() {
  const files = await Promise.all([regular, regularF, medium, mediumF, bold, boldF, display, hoch, breit, weit, gotik, serif, pixel, schwung, feder, signatur, kursiv, hand,
    eng4, eng5, display, buch4, buch5, buch7, mono4, mono5, mono7].map(bytes))
  registerFont('regular', files[0], files[1])
  registerFont('medium', files[2], files[3])
  registerFont('bold', files[4], files[5]);
  (['schmal', 'hoch', 'breit', 'weit', 'gotik', 'serif', 'pixel', 'schwung', 'feder', 'signatur', 'kursiv', 'hand'] as const).forEach((k, i) => registerFont(k, files[6 + i], files[5]));
  (['eng', 'buch', 'mono'] as const).forEach((k, i) => (['regular', 'medium', 'bold'] as const).forEach((w, j) => registerFont(`${k}-${w}`, files[18 + i * 3 + j], files[1 + j * 2])))
}
