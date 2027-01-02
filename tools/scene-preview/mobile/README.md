# FP02.4b.4 · Mobile Hero Composition

Mit den installierten Projektabhängigkeiten im Repository ausführen.

```sh
node tools/scene-preview/mobile/build.mjs
```

Der Build erzeugt die reguläre Website unter `.astro/mobile-preview/` und ergänzt
dort zwei Kopien der fertigen Startseite mit einem Variantenattribut und einem
lokalen Stylesheet. `dist/`, die öffentliche Startseite und die bisherige
Szenenvorschau bleiben getrennt. Nur das Ausgabeverzeichnis statisch auf
Loopback ausliefern und für die CSP-Prüfung die `globalHeaders` aus
`staticwebapp.config.json` als Antwortheader setzen.

| Pfad | Ansicht bis 1000 CSS-Pixel |
|---|---|
| `/` | Unveränderter Ausgangsstand |
| `/a/` | Editorial, Titel mit freiem Abstand über dem Würfel |
| `/b/` | Cinematic Depth, transparente WebGL-Silhouette vor der letzten Zeile |

Die Varianten verwenden dieselbe Navigation, denselben DOM-Titel und
denselben Renderer. Die erste Grid-Zeile folgt der tatsächlichen Texthöhe.
Der obere Scheitel liegt laut Projektion des aktuellen Meshs bei y ≈ 228
im 1586 × 992 großen Bild. Bei einer Änderung von Kamera oder Modell diesen
Bezugspunkt neu messen. Die Maske liegt nur auf der Landschaft und dem
Ruhebild. Dadurch kann der Canvas vor der Schrift liegen, während die
Landschaft dahinter bleibt.

Das statische Bild enthält den hellen Rand bereits. Bei B rückt das Bild
deshalb im Fallback um eine halbe Schriftgröße nach unten. Titel, Panel und
Bedienelemente behalten ihre Position. Ein zusätzliches Asset entfällt.

Zur Abnahme bei 320, 390, 430 und 768 CSS-Pixeln sowie quer und bei 200 %
Zoom die drei Ansichten vergleichen. Bei B auf die Unterlängen in
„Langfristig gedacht.“ achten. Navigation, Tastatur, Pause, reduzierte
Bewegung, fehlendes WebGL, Kontextverlust und deaktiviertes JavaScript
prüfen. Ab 1001 CSS-Pixeln müssen die Aufnahmen der drei Ansichten im
gleichen Pausenzustand pixelgleich sein.
