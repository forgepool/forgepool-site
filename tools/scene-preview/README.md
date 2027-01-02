# FP02.4b.1 · Lokale Szenenvorschau

Die Vorschau verwendet ein eigenes Astro-Quellverzeichnis. Die Startseite und die isolierte Vorschau teilen sich HeroScene, Styles, Lichtsteuerung und Assets. Nur die Vorschau interpretiert die Diagnoseparameter. Für die lokale Prüfung im Repository mit Node ab 22.12 und installierten Projektabhängigkeiten:

```sh
npm run dev -- --config tools/scene-preview/astro.config.mjs
```

[Master](http://127.0.0.1:4322/?type=master) · [Still bei 4,2 s](http://127.0.0.1:4322/?time=4.2) · [Niedrige Leistungsstufe](http://127.0.0.1:4322/?quality=low)

Mit der Maus die Lichtquelle bewegen. Beim Verlassen kehrt sie zur Ausgangsposition zurück. Touch verwendet das Standardlicht. Die Schaltfläche hält Licht, Reflexe und Impulse gemeinsam an. Soweit der Browser lokalen Speicher zulässt, bleibt die Pause beim Neuladen aktiv. Für reproduzierbare Vergleiche friert `time` die Szene bei einer Zeit in Sekunden ein. `light` akzeptiert `left`, `center`, `right`, `neutral` oder `below`. Ohne Parameter gilt V7. Der separate Build mit `npm run build -- --config tools/scene-preview/astro.config.mjs` schreibt nach `.astro/scene-preview`.

## AP2.3 · Integrated Hero Review

Die Vorschau verwendet Header und Footer aus BaseLayout, Panel und ButtonLink. Die Zielseiten der Links gehören zum öffentlichen Build. Für die vollständige lokale Linkprüfung zuerst den Inhalt von `dist` in ein leeres Verzeichnis kopieren, dann den Inhalt von `.astro/scene-preview` darüberlegen und dieses Verzeichnis nur auf Loopback bereitstellen.

- [Kontrolle A](http://127.0.0.1:4322/?glass=a&time=0) mit 1 % neutraler Tönung, 0,5 px Blur und ohne Texthilfe
- [Review](http://127.0.0.1:4322/?time=0) mit 2 % Tönung und 2 px Blur. Auf dem Desktop begrenzt ein lokaler Schatten die Kontrastverluste an den Dünenkämmen. Die gemeinsame Glanzprojektion bleibt in beiden Ansichten aktiv.
- Bei 1440 × 900 und 1280 × 600 die Unterkante von Pre-Launch und Panel sowie den Fokus bis zur Pause prüfen. Mobil und bei 200 % Zoom zum Inhalt scrollen, das Menü mit Escape schließen und den Fokus prüfen.

Die Versuche bleiben auf die Vorschau beschränkt. Vor einer Migration sind die visuelle Freigabe, der Abgleich auf echter Mobilhardware, ein aktuelles statisches Bild und die dauerhafte Sicherung des vollständigen Masters erforderlich.

## Aufbau

- `camera.mjs` projiziert die V5-Kamera in Blender-Koordinaten mit Z nach oben. Der 760er Ausschnitt wird auf der 1586 × 992 großen Landschaft anhand der V7-Alpha-Grenzen platziert. Die Szene hat eine feste Perspektive.
- `lighting.mjs` glättet die Winkelkoordinaten der gemeinsamen Quelle in zwei zeitbasierten Schritten. Der erste begrenzt die Geschwindigkeit, der zweite dämpft Beschleunigung und Richtungswechsel. Jede Zwischenposition liegt auf der Kugel mit dem Radius des V7-Keys. Der Strahl von der Mitte jedes Glases zur Lichtprojektion schneidet dessen abgerundeten Rand. Die Glasprofile folgen der gerundeten Außenkontur. Die CSS-Maske dient als Ersatz bei fehlendem Canvas-Kontext. Die Pausentaste hat keine Reflexschicht.
- `emission.mjs` erzeugt 14 endliche Segmente aus den beiden geschlossenen Blender-Pfaden in `paths.mjs` und berechnet die Position beider Lichtpakete. Die projizierten V7-Referenzlängen bleiben für die vier bewegten Segmente erhalten. Deckel und zweite Schleife verwenden den statischen Anfangswert. Die Geometrie bleibt im Weltkoordinatensystem.
- `renderer.mjs` und `shaders.mjs` verwenden WebGL 2 ohne zusätzliche Bibliothek. Der Stein erhält diffuses und gerichtetes spiegelndes Licht aus der gemeinsamen Position. Die vorhandene Normalenkarte liefert feines und gröberes Relief aus zwei Mip-Stufen. Die gemessene Rauheit beeinflusst Breite und Stärke der Reflexion.
- `controller.mjs` steuert den Zustand, die Zeit, die CSS-Reflexionen und die Freigabe der GPU-Ressourcen. `assets.mjs` lädt die lokalen Daten und prüft das Mesh. Die Ansicht zeigt zuerst den eingefrorenen Master und wechselt erst nach erfolgreichem Upload, Bilddekodierung und erstem Rendern. Bei reduzierter Bewegung, fehlendem WebGL, Ladefehler oder Kontextverlust bleibt das Ruhebild sichtbar.
- `pages/index.astro` verwendet BaseLayout, die vorhandene Navigation, Panel, Inter und die Markenfarben. AP2.2a begrenzt die Kontrasthilfe auf die Schriftkonturen und kurze Textschatten. Der Kontrast neuer Inhalte und anderer Bildausschnitte ist separat zu prüfen.

Die Standardstufe rendert mit 760 × 760 und maximal 30 Aktualisierungen pro Sekunde. Die niedrige Stufe nutzt 480 × 480 und maximal 20 Aktualisierungen pro Sekunde. Beide glätten die Kanten mit bis zu vier Samples. Touch und Geräte mit höchstens vier logischen Prozessoren wählen die niedrige Stufe. Die Werte sind Obergrenzen.

## AP2.2 · Optik im eingefrorenen Modell

Die Fugenbeleuchtung entsteht direkt an sichtbaren Fragmenten des Steins. Der Tiefentest berücksichtigt die geschnittenen Schlitzlippen. Innerhalb von 0,027 Welteinheiten berechnet `received` den Abstand des Sichtstrahls zur endlichen Quelllinie. Ein heller Kern entsteht nur bei hinreichender Tiefe und wenn der Blick zur eingebetteten Quelle frei ist. Einfallswinkel, Entfernung und örtlicher Scanwert steuern die Streuung. Am Knick gilt das Maximum der Beiträge beider Schenkel, damit der Übergang ohne doppelte Lichtspitze auskommt. Das Verfahren ist eine lokale Näherung ohne Strahlverfolgung durch das Volumen.

Der bestehende zweite Farboutput speichert den warmen Rand in Rot, die Fugenenergie in Grün und die räumliche Begrenzung in Blau. Die Komposition nutzt zwei nahe Mip-Stufen für den blauen Halo. Damit entfallen die beiden separaten Röhren-Zeichenaufrufe. Geometrie, Pfade, Texturen, Lichtsteuerung und Kamera entsprechen `09c2dd7`.

Für die Abnahme beide Schleifen unter seitlichem Licht und in Schrägansicht prüfen. Impulspositionen bei 4,2 und 17,9 Sekunden vergleichen. Den Glanz rund um alle vier Ecken sowie die aktive Navigation beobachten. Die Taste muss ohne Glanz bedienbar bleiben. Vor einer späteren Integration das V7-Ruhebild nach Owner-Freigabe durch einen Render des finalen Modells ersetzen und alle Fallbacks erneut prüfen.

## Quellen und Grenzen

Die fünf Laufzeitdateien stammen aus dem vom Owner bereitgestellten Paket FP02.4b.1. Die vier Originalscans [ambientCG Rock047](https://ambientcg.com/view?id=Rock047) sind laut Paket CC0. Der C.1-Master, die Landschaft und die V7-Komposition stammen aus dem ForgePool-Designpaket. Inter wird mit der bestehenden OFL im Projekt geführt.

| Quelle | Laufzeitdatei unter `src/assets/scene` | Bytes |
| --- | --- | ---: |
| AP2.1 B aus AP2 und C.1 | `slate.bin`, gzip-komprimiertes Mesh | 526.553 |
| Rock047 Color 2K, 10.219.784 Bytes | `slate.webp`, 1024², Petrol-Farbrampe | 377.546 |
| NormalGL, Roughness und Displacement 2K, 33.458.406 Bytes | `surface.png`, 768², Normalen XY und Rauheit | 1.419.904 |
| Landschaft, V3-Bloom, V3-Grade und V4-Sand, 3.329.684 Bytes | `environment.webp`, 1586 × 992 | 70.516 |
| Master 46eb552 ohne UI, Standardlicht bei t = 0 | `fallback.webp`, 1586 × 992 | 566.232 |

## Visueller Stand 46eb552

Die Startseite und die Master-Vorschau nutzen die Lichtprofile in `src/scripts/scene/glass-profile.mjs` und zeichnen die beiden Ränder mit `src/scripts/scene/glass-light.mjs` über der bestehenden Lichtprojektion. Der statische Hintergrund enthält die Tonwertkurven von Landschaft und Würfel. Navigation, Text und Glas bleiben im Browser.

Für die Aufnahme in Edge `?type=master&time=0` bei 1586 × 992 und DPR 1 öffnen. Nach `data-state="ready"` die UI per visibility ausblenden, die Szene und SVG-Filter sichtbar lassen. Den PNG-Screenshot mit `ffmpeg -i scene.png -c:v libwebp -lossless 1 -compression_level 6 fallback.webp` kodieren. Das Ruhebild nach Kontextverlust mit der Aufnahme vergleichen.

## Vollständiger Master und reproduzierbarer Export

Kanonische Quelle ist die separat archivierte `ForgePool-AP2.1-B.blend` mit vier eingebetteten Rock047-Scans. SHA-256 der ausgelieferten Datei ist `16e1f7cc65c84e9955436811ac4ed1b2ad29ef0cbfd63916b495a570604b4c6e`. Die vorherige AP2-Datei bleibt erhalten. Blender 4.3.2 mit NumPy und FFmpeg 9.1 mit libwebp im Suchpfad verwenden.

```powershell
# Optionaler Neuaufbau aus AP2 in ein frisches Verzeichnis
blender -b --disable-autoexec C:/Lab/AP2/ForgePool-AP2.blend --python-exit-code 1 -P tools/scene-preview/master.py -- C:/Lab/AP21
# Regulärer Export direkt aus dem gespeicherten Master
blender -b --disable-autoexec C:/Lab/AP21/ForgePool-AP2.1-B.blend --python-exit-code 1 -P tools/scene-preview/export.py -- C:/Lab/AP21/export
```

AP2 stammt aus dem C.1-Master mit dem Exportskript bei `6abf89e`. SHA-256 der verwendeten AP2-Datei ist `749551dc435fd826aaaa2f42f6a247648795ccc9cd6f2f36b0eea1bb3cc7e6b8`. Die Prüfsummen der Blender-Dateien identifizieren die archivierten Exemplare. Blender kann beim Speichern neue Metadaten schreiben.

`master.py` übernimmt Material, UV-Projektionen, Kamera, Licht und Emissionsmaterial. Die unabhängig verformten Platten überlappten an den Außenkanten. Die neue Geometrie ist die zusammenhängende Grenze eines Vollkörpers mit rechtwinkligen Einschnitten auf sechs Seiten. Alle Schnitte reichen nominal 0,021 tief. Die zwei aufrechten V7-Schlitze und ihre Anschlüsse öffnen sich auf rund 0,020 Breite, die übrigen auf 0,014 vor Fase. Die Achse der beiden geschlossenen Splines liegt nominal 0,010 unter der Oberfläche. Die Fase und ein gemeinsames räumliches Relief sind geometrisch ausgeführt. Die letzte Normalenkorrektur bleibt als Modifier editierbar.

`export.py` prüft den ausgewerteten Körper, seine Normalen, Orientierung, Volumen, Manifold-Kanten, Material und die Abstände der beiden Kurven zum Stein. Das Mesh passt ohne Decimation und ohne Entfernen von Innen- oder Außenflächen in das bestehende Format. UV-Nähte und abweichende Normalen erzeugen getrennte Web-Vertices. Der Test verschweißt sie anhand der quantisierten Koordinaten und prüft jede gerichtete Dreieckskante mit ihrem Gegenstück.

Der Bake mittelt die ursprünglichen 2K-Scans in linearen 2×2-Blöcken, wertet die Petrol-Rampe aus und kombiniert NormalGL mit dem Höhengefälle. Die Normalenkomponenten und Rauheit werden gemeinsam mit Lanczos auf 768² reduziert. Der 1024²-Versuch erhöhte die Größe der Map auf 2.598.121 Bytes bei geringer zusätzlicher Detailwirkung. Die lokalen V3/V4-Landschafts- und Fallback-Dateien werden beim Modell-Export nicht neu kodiert.

Vor Übernahme der drei Assets nach `src/assets/scene` und der Pfade nach `src/scripts/scene` die ausgegebenen SHA-256-Werte vergleichen. Referenzwerte für zwei lokale Windows-Läufe mit identischen Werkzeugen:

```text
91ab78317e351fd9dfba4a740b42286dffadd729bcfa3e2367174e1a3df40483  slate.bin
9b111f6b190037f3c2fc12ee67c6d3fc2394f78ccdcee2c2576110a22ac84fc7  slate.webp
91ab5c23b3919dfa21ce87351794ba071a80e3de676545c39908ec340e7474f0  surface.png
2138e4c82861484fe086c51254911c7733d7328050b06d041aad1ca1b623ee96  paths.mjs
```

28.940 Vertices, 42.612 Dreiecke, größter Index 28.939. Der Export bricht bei mehr als 65.536 Vertices vor dem Uint16-Cast ab.

Das Binärformat enthält zwei Little-Endian-Uint32 für Vertex- und Indexanzahl, 16 Bytes pro Vertex und Uint16-Indizes. Die Positionen sind Int16 mit Faktor 30.000, die Normalen normalisierte Int8, das Kernmerkmal ein Uint8, die UVs Int16 mit Faktor 16.000. Zwei Bytes bleiben frei.

Die Shader nähern den indirekten Anteil von Himmel und Sand mit einem festen Umgebungsanteil an. Die gerichtete Kantenaufhellung und der Bloom folgen der Hauptlichtquelle. Der WebGL-Renderer verwendet eine eigene Tonwertkompression. Gegenüber V7 sind die Fasen regelmäßiger. Der rechte Lichtimpuls bleibt bei schräger Sicht stärker verdeckt. Die Schieferstruktur ist unregelmäßiger als das Relief der Referenz 4.10. Die niedrigere Auflösung reduziert feine Details. Die Prüfung im Browser ersetzt die visuelle Freigabe durch den Owner nicht.
