# Public Design System 2.0 Â· Foundation

`BaseLayout` aktiviert mit `publicTheme` die Klasse `.public-theme` und das helle Original-Logo. Die Voreinstellung ist false. Als Ausgangspunkt dient ein Layout ohne bestehende Seiten-Overrides. FÃ¼r die spÃ¤tere Migration mÃ¼ssen deren eigene Regeln separat geprÃ¼ft werden.

| ZustÃ¤ndigkeit | Vorschlag fÃ¼r die SichtprÃ¼fung |
| --- | --- |
| `tokens.css` | Bestehende Markenfarben und lokales Inter. Heller Sand auf Petrol, helles Akzentblau fÃ¼r Text und Markenblau fÃ¼r den beschrifteten Statuspunkt. |
| `shell.css` | Gemeinsame Geometrie fÃ¼r Logo, Navigation und Footer. Die 8 px Scrollreserve halten den Fokusrahmen bei Zoom sichtbar. |
| `hero-master.css` | Eigene Kontrastbehandlung und Positionierung Ã¼ber dem bestehenden Hero. |
| `public-theme.css` | Display mit Gewicht 350 und 32â€“60 px fÃ¼r leichte Ãœberschriften. FlieÃŸtext 16â€“18 px mit ZeilenhÃ¶he 1,55 und maximal 68 Zeichenbreiten. UI 16 px mit Gewicht 500. |
| Layout | AbstÃ¤nde in rem auf einem 4-px-Raster. Seitenrand 16â€“64 px, kompakte Radien 10 px, Panels 18 px. Die 44 px MindestgrÃ¶ÃŸe lÃ¤sst Platz fÃ¼r Touch und Fokus. |
| OberflÃ¤chen | Das bestehende Panel nutzt 4 % Cream, 22 % Kante und 1 px Blur. `data-surface="reading"` erhÃ¶ht die Deckkraft auf 94 % Petrol fÃ¼r lÃ¤ngere Texte. |
| Licht | Szene und Kanten nutzen denselben viewportbezogenen Punkt bei 96 % / 8 %. 18 % heller Sand im Verlauf begrenzen die Aufhellung fÃ¼r lesbare Akzente. Diese CSS-NÃ¤herung muss bei spÃ¤teren Bildmotiven an deren tatsÃ¤chlichen Ausschnitt angepasst werden. |
| Interaktion | Sand als primÃ¤re Aktion, klare Kontur als sekundÃ¤re Aktion. Cream und Petrol bilden den zweifarbigen Fokusrahmen. Die aktive Navigation trÃ¤gt eine sichtbare Kante und `aria-current`. |

Die Werte sind VorschlÃ¤ge. Der lokale Testaufbau verwendet den CSS-Verlauf als Hintergrund. Die Bildkomposition und die individuellen Seitenlayouts folgen in eigenen Arbeitspaketen.
