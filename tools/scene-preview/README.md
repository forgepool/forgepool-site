# FP02.4b.1 · Lokale Szenenvorschau

Die Vorschau verwendet ein eigenes Astro-Quellverzeichnis. Der reguläre Site-Build enthält weder die Vorschau noch deren Assets. Für die lokale Prüfung im Repository mit Node ab 22.12 und installierten Projektabhängigkeiten:

```sh
npm run dev -- --config tools/scene-preview/astro.config.mjs
```

[Live-Vorschau](http://127.0.0.1:4322/) · [Still bei 4,2 s](http://127.0.0.1:4322/?time=4.2) · [Niedrige Leistungsstufe](http://127.0.0.1:4322/?quality=low)

Mit der Maus die Lichtquelle bewegen. Beim Verlassen kehrt sie zur Ausgangsposition zurück. Touch verwendet das Standardlicht. Die Schaltfläche hält Licht, Reflexe und Impulse gemeinsam an. Soweit der Browser lokalen Speicher zulässt, bleibt die Pause beim Neuladen aktiv. Für reproduzierbare Vergleiche friert `time` die Szene bei einer Zeit in Sekunden ein. `light` akzeptiert `left`, `center`, `right`, `neutral` oder `below`. Ohne Parameter gilt V7. Der separate Build mit `npm run build -- --config tools/scene-preview/astro.config.mjs` schreibt nach `.astro/scene-preview`.

## Aufbau

- `camera.mjs` projiziert die V5-Kamera in Blender-Koordinaten mit Z nach oben. Der 760er Ausschnitt wird auf der 1586 × 992 großen Landschaft anhand der V7-Alpha-Grenzen platziert. Die Szene hat eine feste Perspektive.
- `lighting.mjs` glättet die Winkelkoordinaten der gemeinsamen Quelle in zwei zeitbasierten Schritten. Der erste begrenzt die Geschwindigkeit, der zweite dämpft Beschleunigung und Richtungswechsel. Jede Zwischenposition liegt auf der Kugel mit dem Radius des V7-Keys. Für jedes Glas wird die Richtung zum oberen Rand aus dessen aktuellem Rechteck berechnet.
- `emission.mjs` erzeugt die vier räumlichen Fugen als Röhre und berechnet die Position beider Lichtpakete. Die Bogenlänge in der Projektion hält die sichtbare Geschwindigkeit konstant. Die Geometrie bleibt im Weltkoordinatensystem.
- `renderer.mjs` und `shaders.mjs` verwenden WebGL 2 ohne zusätzliche Bibliothek. Der Stein erhält diffuses und gerichtetes spiegelndes Licht aus der gemeinsamen Position. Ein separater Farbkanal für warme Kanten verhindert, dass die blauen Impulse den Bloom verändern. Die zweite, transparente Fugenhülle wird mit Tiefentest gezeichnet.
- `controller.mjs` steuert den Zustand, die Zeit, die CSS-Reflexionen und die Freigabe der GPU-Ressourcen. `assets.mjs` lädt die lokalen Daten und prüft das Mesh. Die Ansicht zeigt zuerst das V7-Ruhebild und wechselt erst nach erfolgreichem Upload, Bilddekodierung und erstem Rendern. Bei reduzierter Bewegung, fehlendem WebGL, Ladefehler oder Kontextverlust bleibt das Ruhebild sichtbar.
- `pages/index.astro` verwendet BaseLayout, die vorhandene Navigation, Panel, Inter und die Markenfarben. Das Glas und die Pausensteuerung dienen der lokalen Prüfung. Die Kontrastfreigabe für echte Inhalte bleibt offen.

Die Standardstufe rendert mit 760 × 760 und maximal 30 Aktualisierungen pro Sekunde. Die niedrige Stufe nutzt 480 × 480 und maximal 20 Aktualisierungen pro Sekunde. Beide glätten die Kanten mit bis zu vier Samples. Touch und Geräte mit höchstens vier logischen Prozessoren wählen die niedrige Stufe. Die Werte sind Obergrenzen.

## Quellen und Grenzen

Die fünf Laufzeitdateien stammen aus dem vom Owner bereitgestellten Paket FP02.4b.1. Die vier Originalscans [ambientCG Rock047](https://ambientcg.com/view?id=Rock047) sind laut Paket CC0. Der C.1-Master, die Landschaft und die V7-Komposition stammen aus dem ForgePool-Designpaket. Inter wird mit der bestehenden OFL im Projekt geführt.

| Quelle | Laufzeitdatei unter `src/assets/scene` | Bytes |
| --- | --- | ---: |
| C.1-Master, 1.217.813 Bytes | `slate.bin`, gzip-komprimiertes Mesh | 749.349 |
| Rock047 Color 2K, 10.219.784 Bytes | `slate.webp`, 1024², Petrol-Farbrampe | 377.546 |
| NormalGL, Roughness und Displacement 2K, 33.458.406 Bytes | `surface.png`, 768², Normalen XY und Rauheit | 1.366.371 |
| Landschaft, V3-Bloom, V3-Grade und V4-Sand, 3.329.684 Bytes | `environment.webp`, 1586 × 992 | 70.516 |
| V7-Szene ohne UI, 1.719.571 Bytes | `fallback.webp`, 1586 × 992 | 107.376 |

Der Export aus Blender 4.3.2 wertet die lokalen Kantenmodifikatoren bei Frame 96 aus. Die feste Kamera erlaubt das Auslassen der drei verdeckten Platten und rückwärtiger Dreiecke. Die 29 sichtbaren Platten werden nach der Auswertung mit einem Decimate-Verhältnis von 0,055 reduziert. Der Kern bleibt erhalten. Das Mesh hat 37.194 Vertices und 61.240 Dreiecke. Bei einer Kameradrehung wäre ein neuer Export erforderlich.

Das Binärformat enthält zwei Little-Endian-Uint32 für Vertex- und Indexanzahl, 16 Bytes pro Vertex und Uint16-Indizes. Die Positionen sind Int16 mit Faktor 30.000, die Normalen normalisierte Int8, das Kernmerkmal ein Uint8, die UVs Int16 mit Faktor 16.000. Zwei Bytes bleiben frei.

Die Shader nähern den indirekten Anteil von Himmel und Sand mit einem festen Umgebungsanteil an. Die gerichtete Kantenaufhellung und der Bloom folgen der Hauptlichtquelle. Der WebGL-Renderer verwendet eine eigene Tonwertkompression. Gegenüber V7 erscheinen der Stein etwas weicher, einzelne Plattenkanten heller und die Fugen schmaler. Die niedrigere Auflösung reduziert feine Details. Die Prüfung im Browser ersetzt die visuelle Freigabe durch den Owner nicht.
