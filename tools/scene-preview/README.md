# FP02.4b.1 · Lokale Szenenvorschau

Die Vorschau verwendet ein eigenes Astro-Quellverzeichnis. Der reguläre Site-Build enthält weder die Vorschau noch deren Assets. Für die lokale Prüfung im Repository mit Node ab 22.12 und installierten Projektabhängigkeiten:

```sh
npm run dev -- --config tools/scene-preview/astro.config.mjs
```

[Live-Vorschau](http://127.0.0.1:4322/) · [Still bei 4,2 s](http://127.0.0.1:4322/?time=4.2) · [Niedrige Leistungsstufe](http://127.0.0.1:4322/?quality=low)

Mit der Maus die Lichtquelle bewegen. Beim Verlassen kehrt sie zur Ausgangsposition zurück. Touch verwendet das Standardlicht. Die Schaltfläche hält Licht, Reflexe und Impulse gemeinsam an. Soweit der Browser lokalen Speicher zulässt, bleibt die Pause beim Neuladen aktiv. Für reproduzierbare Vergleiche friert `time` die Szene bei einer Zeit in Sekunden ein. `light` akzeptiert `left`, `center`, `right`, `neutral` oder `below`. Ohne Parameter gilt V7. Der separate Build mit `npm run build -- --config tools/scene-preview/astro.config.mjs` schreibt nach `.astro/scene-preview`.

## Aufbau

- `camera.mjs` projiziert die V5-Kamera in Blender-Koordinaten mit Z nach oben. Der 760er Ausschnitt wird auf der 1586 × 992 großen Landschaft anhand der V7-Alpha-Grenzen platziert. Die Szene hat eine feste Perspektive.
- `lighting.mjs` glättet die Winkelkoordinaten der gemeinsamen Quelle in zwei zeitbasierten Schritten. Der erste begrenzt die Geschwindigkeit, der zweite dämpft Beschleunigung und Richtungswechsel. Jede Zwischenposition liegt auf der Kugel mit dem Radius des V7-Keys. Der Strahl von der Mitte jedes Glases zur Lichtprojektion schneidet dessen abgerundeten Rand. Der Glanz folgt der dortigen Tangente. Die Pausentaste hat keine Reflexschicht.
- `emission.mjs` erzeugt die vier räumlichen Fugen als Röhre und berechnet die Position beider Lichtpakete. Die Bogenlänge in der Projektion hält die sichtbare Geschwindigkeit konstant. Die Geometrie bleibt im Weltkoordinatensystem.
- `renderer.mjs` und `shaders.mjs` verwenden WebGL 2 ohne zusätzliche Bibliothek. Der Stein erhält diffuses und gerichtetes spiegelndes Licht aus der gemeinsamen Position. Ein separater Farbkanal für warme Kanten verhindert, dass die blauen Impulse den Bloom verändern. Der Tiefentest verdeckt die Fugenröhre hinter Schiefer. Ein stationärer Scanwert moduliert ihre sichtbare Öffnung. Ein zweiter, weicher Mantel und die Beleuchtung naher Steinkanten folgen denselben Segmenten und Impulsen.
- `controller.mjs` steuert den Zustand, die Zeit, die CSS-Reflexionen und die Freigabe der GPU-Ressourcen. `assets.mjs` lädt die lokalen Daten und prüft das Mesh. Die Ansicht zeigt zuerst das V7-Ruhebild und wechselt erst nach erfolgreichem Upload, Bilddekodierung und erstem Rendern. Bei reduzierter Bewegung, fehlendem WebGL, Ladefehler oder Kontextverlust bleibt das Ruhebild sichtbar.
- `pages/index.astro` verwendet BaseLayout, die vorhandene Navigation, Panel, Inter und die Markenfarben. Das Glas und die Pausensteuerung dienen der lokalen Prüfung. Die Kontrastfreigabe für echte Inhalte bleibt offen.

Die Standardstufe rendert mit 760 × 760 und maximal 30 Aktualisierungen pro Sekunde. Die niedrige Stufe nutzt 480 × 480 und maximal 20 Aktualisierungen pro Sekunde. Beide glätten die Kanten mit bis zu vier Samples. Touch und Geräte mit höchstens vier logischen Prozessoren wählen die niedrige Stufe. Die Werte sind Obergrenzen.

## Quellen und Grenzen

Die fünf Laufzeitdateien stammen aus dem vom Owner bereitgestellten Paket FP02.4b.1. Die vier Originalscans [ambientCG Rock047](https://ambientcg.com/view?id=Rock047) sind laut Paket CC0. Der C.1-Master, die Landschaft und die V7-Komposition stammen aus dem ForgePool-Designpaket. Inter wird mit der bestehenden OFL im Projekt geführt.

| Quelle | Laufzeitdatei unter `src/assets/scene` | Bytes |
| --- | --- | ---: |
| C.1-Master, 1.217.813 Bytes | `slate.bin`, gzip-komprimiertes Mesh | 1.178.199 |
| Rock047 Color 2K, 10.219.784 Bytes | `slate.webp`, 1024², Petrol-Farbrampe | 377.546 |
| NormalGL, Roughness und Displacement 2K, 33.458.406 Bytes | `surface.png`, 768², Normalen XY und Rauheit | 1.419.904 |
| Landschaft, V3-Bloom, V3-Grade und V4-Sand, 3.329.684 Bytes | `environment.webp`, 1586 × 992 | 70.516 |
| V7-Szene ohne UI, 1.719.571 Bytes | `fallback.webp`, 1586 × 992 | 107.376 |

## Vollständiger Master und reproduzierbarer Export

Benötigt werden Blender 4.3.2 mit integriertem NumPy und FFmpeg 9.1 mit libwebp im Suchpfad. Die Quellstruktur des externen Pakets einschließlich der vier Rock047-Maps beibehalten. Aus dem Repository in ein separates Ausgabeverzeichnis exportieren.

```powershell
$source = 'C:/Lab/Repos/ForgePool-FP02.4b.1/cube-master-study/pbr-scan/slate-refined/ForgePool-Cube-Master-Slate.blend'
blender -b --disable-autoexec $source --python-exit-code 1 -P tools/scene-preview/export.py -- C:/Lab/ForgePool-AP2-Export
```

Der geprüfte SHA-256 des C.1-Masters ist `c4f9cdc57a2eb2fc72fff096f92702e79671e1570c29f65d8981c152d633fc49`. Das Skript schreibt eine eigenständige `ForgePool-AP2.blend` mit gepackten Texturen. Die Ausgabe enthält alle 32 Platten, den geschlossenen Kern und die vier V7-Kurven. Rückseite, linke Seite und Oberseite bestehen im Original aus jeweils einer großen Platte. Die drei übrigen Flächen behalten ihre Unterteilung. Die Außenabschlüsse reichen bis 1,007 bei einer nominalen Außenebene von 1,011. Die Außenfase erhält 42 % der ursprünglichen Breite. Die inneren Fasen und lokalen Verformungen bleiben erhalten.

Für die Webfassung werden bei Frame 96 alle Platten nach der Modifier-Auswertung mit dem bisherigen Verhältnis 0,055 reduziert. Nur vollständig im Kern liegende innere Dreiecke entfallen. Der Kern bleibt geschlossen. Die Projektion des vollständigen Modells misst 530,787 native Pixel Höhe und wird auf 460 px registriert. Die Kamera dient ausschließlich der Darstellung.

Der Bake mittelt die ursprünglichen 2K-Scans in linearen 2×2-Blöcken, wertet die Petrol-Rampe aus und kombiniert NormalGL mit dem Höhengefälle. Die Normalenkomponenten und Rauheit werden gemeinsam mit Lanczos auf 768² reduziert. Der 1024²-Versuch erhöhte die Größe der Map auf 2.598.121 Bytes bei geringer zusätzlicher Detailwirkung. Die lokalen V3/V4-Landschafts- und V7-Fallback-Dateien werden beim Modell-Export nicht neu kodiert.

Vor Übernahme nach `src/assets/scene` die ausgegebenen SHA-256-Werte vergleichen. Referenzwerte für zwei lokale Windows-Läufe mit identischen Werkzeugen:

```text
a58160295a0b5dd6b45c6fae89fe3559b0eb97192364112115593b700016b1ab  slate.bin
9b111f6b190037f3c2fc12ee67c6d3fc2394f78ccdcee2c2576110a22ac84fc7  slate.webp
91ab5c23b3919dfa21ce87351794ba071a80e3de676545c39908ec340e7474f0  surface.png
```

57.427 Vertices, 100.592 Dreiecke, größter Index 57.426. Der Export bricht bei mehr als 65.536 Vertices vor dem Uint16-Cast ab.

Das Binärformat enthält zwei Little-Endian-Uint32 für Vertex- und Indexanzahl, 16 Bytes pro Vertex und Uint16-Indizes. Die Positionen sind Int16 mit Faktor 30.000, die Normalen normalisierte Int8, das Kernmerkmal ein Uint8, die UVs Int16 mit Faktor 16.000. Zwei Bytes bleiben frei.

Die Shader nähern den indirekten Anteil von Himmel und Sand mit einem festen Umgebungsanteil an. Die gerichtete Kantenaufhellung und der Bloom folgen der Hauptlichtquelle. Der WebGL-Renderer verwendet eine eigene Tonwertkompression. Gegenüber V7 erscheinen der Stein etwas weicher, einzelne Plattenkanten heller und die Fugen schmaler. Die niedrigere Auflösung reduziert feine Details. Die Prüfung im Browser ersetzt die visuelle Freigabe durch den Owner nicht.
