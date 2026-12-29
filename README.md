# Manuels Poster Maker

Musikposter und Künstler-Collagen selbst gestalten und in Druckqualität laden. Kein Account, kein API-Key.

**[Hier öffnen](https://manuel-the-dev.github.io/manuels-poster-maker/)**, auf Handy, Tablet und Rechner.

## Auf dem eigenen Rechner

    npm install
    npm run dev      # http://localhost:5180
    npm test         # Layout-Tests über alle Formate und Songzahlen

Zwei Arten von Postern: Album-Poster und Künstler-Collage, mit 22 und elf Vorlagen (zehn der Album-Vorlagen sind für einzelne Songs gemacht). Hintergrund (Verlauf, Aura, Unscharf, Bild groß, Grunge, Zerknittert), Schrift (Art, Größe, Abstand, Schräge, Dicke, Farbe, getrennt für Titel, Songs und kleine Texte) und Bildeffekte sind frei wählbar. Dazu Formate, Rahmenvorschau, Spotify-Code, PDF- und PNG-Export, Projekte. Souly-Poster bekommen unten rechts von selbst eine Unterschrift, für andere Künstler lässt sie sich einschalten.

## Freistellen

Alles läuft auf dem eigenen Gerät, Fotos werden nie hochgeladen.

- Lokal auf dem Mac schneidet macOS die Personen aus (`native/freistellen.swift`, wird beim ersten Start mit den Xcode-Werkzeugen übersetzt).
- Im Netz und auf anderen Rechnern übernehmen zwei kleine Modelle im Browser: MediaPipe Selfie Multiclass (Google) und MODNet, beide Apache 2.0. Sie laden beim ersten Foto einmalig rund 30 MB.

## Veröffentlichen

    npm run build:web   # fertige Seite in dist-web, läuft auf jedem einfachen Webspace

`dist-web` liegt im Zweig `gh-pages`. Die Seite braucht keinen Server: Musiksuche, Cover und Spotify-Codes holt der Browser direkt. `public/sw.js` macht sie schnell und nach dem ersten Besuch auch ohne Netz nutzbar.

## Aufbau

- `src/poster/templates` Vorlagen; sie liefern Elemente in Millimetern
- `src/poster/fonts.ts` Textsatz aus den Schriftdateien, Grundlage für Vorschau und Export
- `src/collage` Collage: `compose.ts` ordnet Personen an, `templates.ts` Vorlagen, `paint.ts` zeichnet Vorschau und Export, `segment.ts`, `worker.ts` und `matte.ts` stellen frei, `extras.ts` freie Texte und Formen
- `src/poster/backdrop.ts`, `dress.ts` und `src/collage/texture.ts` Hintergründe und Cover-Effekte
- `src/music` iTunes (LRCLIB hilft, zu einem Songtitel den Künstler zu finden), Ersatz MusicBrainz und Cover Art Archive
- `src/export` PDF (Vektor, eingebettete Schriften) und PNG (300 dpi, streifenweise)
- `src/lib/db.ts` Projekte in der Browser-Datenbank
- `freistellen.ts` lokaler Dienst fürs Freistellen mit macOS
- `proxy.ts` lokaler Proxy, nur für diese Musikdienste

## Hinweise

Cover, Albumdaten und Spotify-Codes gehören den jeweiligen Rechteinhabern. Die Poster sind für den privaten Gebrauch gedacht. Die Schriften stehen unter der SIL Open Font License, die Liste steht in `package.json`. Kein Angebot von Spotify, Apple oder den gezeigten Künstlern.
