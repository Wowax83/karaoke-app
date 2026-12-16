# To-do: Fehlende UltraStar-Deluxe-Punkte (Stand Player v2)

Grundlage: USDX-Screenshots (Sing-Screen mit Golden Notes/Line-Bonus/Popups, Song-Auswahl, Highscore-Screen)
und `game/languages/German.ini` (Original-Begriffe: „Phrasenbonus", „Perfekt!/Cool!/Toll!/Gut!/O.K.!/Schlecht!/Mies!/Grausam!",
Ränge „Nichtskönner … UltraStar", „Top-10-Spieler/Song+Schwierigkeit").

Bereits vorhanden: Pitch-Highway mit Silben, goldene Noten (×2), Video-Hintergrund, Lyrics (aktiv + nächste Zeile),
Score-Kasten, ZEIT-Leiste, Schwierigkeitsgrade, Instrumental, Monitoring, Mikro-Versatz, Oktav-Toleranz,
Bestwert, Countdown, Wake Lock, Pause/Abbruch, Aufnahme (MediaRecorder), Freestyle-Noten fehlen.

## 1. Scoring & Bewertung (spürbarste Lücke)
- [ ] **Phrasenbonus**: Bonus für eine komplett gut gesungene Zeile/Phrase (USDX: eigener Punktetopf „Phrasenbonus")
- [ ] **8-stufige Bewertung** statt 3: Perfekt / Cool / Toll / Gut / O.K. / Schlecht / Mies / Grausam (POPUP_* in USDX)
      → Notenwert proportional zur Tonhöhen-Abweichung (z. B. 100 % bei 0 Cent linear auf 0 % bei Toleranzgrenze),
      nicht feste Stufen 1.0 / 0.6 / 0
- [ ] **Punkte-Aufschlüsselung** im Ergebnis: Noten / Phrasenbonus / Goldene Noten / Gesamt (wie USDX-Highscore-Screen)
- [ ] **Rang/Note** zum Score: Nichtskönner, Amateur, Möchtegern, Fortgeschritten, Sternchen, Hit-Künstler, Superstar, UltraStar
- [ ] **Top-10-Highscoreliste** pro Song+Schwierigkeit mit Spielernamen (statt nur lokalem Bestwert) + Namenseingabe
- [ ] **Freestyle-Noten** (`F` im UltraStar-Format): kein Scoring, keine Notenbalken, Text kursiv; Rap-Golden (`G`) analog
- [ ] **Streak/Combo-Anzeige** (aufeinanderfolgende Perfekt-Noten) — USDX zeigt Sterne/Funken bei Serien

## 2. Optik Sing-Screen (USDX-Look)
- [ ] **Noten füllen sich während des Singens**: Balken von links nach rechts in Trefferfarbe füllen (aktuell nur Farbwechsel grün ≥ 50 %)
- [ ] **Notenhöhe/Breite je Schwierigkeit**: USDX zeichnet auf „Schwer" deutlich dünnere Noten (Trefferfenster sichtbar machen)
- [ ] **Notenlinien/Tonleiter** + Taktstriche (Beat-/Measure-Linien) im Highway
- [ ] **Spielerkennzeichnung** (P1/Name in Spielerfarbe, eigenes Score-Feld mit Rahmenfarbe, z. B. blau/rot)
- [ ] **Popup-Animation** neben dem Score („Perfekt!" einblenden + ausfaden) statt statischem Pill
- [ ] **Silben-Highlight** in der aktiven Textzeile: aktuelles Wort/Silbe progressiv mitlaufend einfärben
- [ ] **Zeilenmarker in der ZEIT-Leiste** (kleine Ticks pro Phrase) + „Gesamt"-Zeit
- [ ] **Hintergrundbild (Backdrop/Cover)** wenn kein Video, Video **synchron** zu `audio.currentTime` (aktuell unabhängige Loop)
- [ ] **Funken-/Glow-Effekte** bei Perfekt-Serien und goldenen Noten
- [ ] **Kamera-/Scroll-Optionen**: Vorausschauzeit, Textgröße, Notenlinien ein/aus (USDX: Optionen „Notenlinien", Textgröße)

## 3. Modi (Feature-Lücke)
- [ ] **Duett**: zwei Spuren (P1/P2), getrennte Lyrics (`DUETSINGERP1/P2`), getrennte Scores
- [ ] **Duell / Mehrspieler** (bis 6 Spieler, je eigene Farbe/Score, Difficulty pro Spieler)
- [ ] **Medley**: Refrain-Auswahl aus bis zu 5 Songs (`#START/#END`-Tags)
- [ ] **Party-Modus**: Runden, Teams, Mini-Spiele (USDX-Lua-Modi, z. B. „Balken halten")
- [ ] **Jukebox-Modus** (nur hören, keine Wertung)
- [ ] **Playlist / Song-Queue** + „Zufälliger Song" (USDX-Taste R)
- [ ] **Pause-Menü** (Overlay: Weiter / Neustart / Beenden) statt nur Button-Leiste

## 4. Song-Auswahl
- [ ] **Cover-Grid** mit Metadaten-Panel (Dauer, BPM, Notenanzahl, goldene Noten, Duett-/Medley-Kennzeichnung)
- [ ] **Filter**: Suche in Alle/Titel/Artist, Trefferzähler „N Song(s) gefunden", Kategorien/Ordner filtern
- [ ] **Sortierung** (Titel, Artist, Neu, Dauer) + Sprungleiste A–Z
- [ ] **Mehrere Spieler / Schwierigkeit direkt in der Auswahl** wählen
- [ ] **Statistik-Seite** (meistgesungene Songs, Bestwerte, Verlauf)

## 5. Tools & Infrastruktur
- [ ] **Song-Editor** (Beat-Raster, Noten setzen, Text silbieren, Vorschau) — entspricht USDX Song Editor
- [ ] **Import/Export**: `.txt` mit Duett-/Medley-Tags, `#INSTRUMENTAL`, `#VOCALS`-Lautstärke (Format-Seite usdx.eu/format)
- [ ] **Per-Spieler-Mikrofon** (Gerät, Pegel, Latenz) statt globale Einstellungen
- [ ] **Theme/Skin-Unterstützung** (Farben, Fonts)
- [ ] **Tastatur-Shortcuts** im Player (Leertaste Pause, +/- Versatz, Esc Menü)

## 6. Nicht übertragen (bewusst)
- Multi-Monitor-Betrieb (2–3 Spieler auf getrennten Screens) — im Browser nicht sinnvoll
- Online-Highscore-Upload — braucht Backend-Accounts
