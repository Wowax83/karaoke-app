# To-do: Fehlende UltraStar-Deluxe-Punkte (Stand Player v2)

Grundlage: USDX-Screenshots (Sing-Screen mit Golden Notes/Line-Bonus/Popups, Song-Auswahl, Highscore-Screen)
und `game/languages/German.ini` (Original-Begriffe: „Phrasenbonus", „Perfekt!/Cool!/Toll!/Gut!/O.K.!/Schlecht!/Mies!/Grausam!",
Ränge „Nichtskönner … UltraStar", „Top-10-Spieler/Song+Schwierigkeit").

Bereits vorhanden: Pitch-Highway mit Silben, goldene Noten (×2), Video-Hintergrund, Lyrics (aktiv + nächste Zeile),
Score-Kasten, ZEIT-Leiste, Schwierigkeitsgrade, Instrumental, Monitoring, Mikro-Versatz, Oktav-Toleranz (jetzt fest an, wie USDX),
Bestwert, Countdown, Wake Lock, Pause/Abbruch, Aufnahme (MediaRecorder), Mikrofon-Auswahl (Geräte-Dropdown), Freestyle-Noten fehlen.

## 1. Scoring & Bewertung (spürbarste Lücke)
- [x] **Phrasenbonus** genau wie USDX (`UScreenSingController.OnSentenceEnd`): 1000 Punkte gleichmäßig auf die Zeilen, `MaxLineScore = 9000 · Line.ScoreValue / Song.ScoreValue`, `LinePerfection = clamp(LineScore / (MaxLineScore − 2), 0, 1)`, Bonus `= (1000/N) · LinePerfection` (eigener Punktetopf „Phrasenbonus“)
- [x] **Wertung exakt nach USDX** (`UNote.pas`, `UMusic.pas`): 10000 Max = 9000 Noten + 1000 Zeilenbonus; Notenpunkte `(9000 / Σ(Dauer·ScoreFactor)) · Dauer · ScoreFactor` (normal 1, golden 2, freestyle 0, rap 1, rap-golden 2); erkannte Tonhöhe auf ganze Halbtöne gerundet und automatisch in die Oktave der Note geholt (`while ±6 → ±12`); Treffer wenn `|Tone − Note| ≤ Range` mit `Range = 2 − Difficulty` → Leicht 2, Mittel 1, Schwer 0 Halbtöne; jeder getroffene Zeitanteil einer Note zählt anteilig (kein centgenaues Abklingen)
- [x] **8-stufige Bewertung** am **Zeilenende** (wie USDX-Popup): `Rating = round(LinePerfection · 8)` → Grausam!/Grausam!/Mies!/Schlecht!/O.K.!/Gut!/Toll!/Cool!/Perfekt! (`POPUP_*` in German.ini, Index 1 = wie 0), ~1,4 s sichtbar
- [x] **Punkte-Aufschlüsselung** im Ergebnis: Noten / Phrasenbonus / Goldene Noten / Gesamt (wie USDX-Highscore-Screen)
- [x] **Rang/Note** zum Score: Nichtskönner, Amateur, Möchtegern, Fortgeschritten, Sternchen, Hit-Künstler, Superstar, UltraStar
- [x] **Top-10-Highscoreliste** pro Song+Schwierigkeit mit Spielernamen (localStorage, Namenseingabe im Ergebnis)
- [ ] **Freestyle-Noten** (`F` im UltraStar-Format): kein Scoring, keine Notenbalken, Text kursiv; Rap-Golden (`G`) analog
- [x] **Streak/Combo-Anzeige** (aufeinanderfolgende Perfekt-Noten): „🔥 Nx" im Player, längste Serie im Ergebnis

## 2. Optik Sing-Screen (USDX-Look)
- [x] **Noten füllen sich während des Singens**: Balken füllt sich von links in Trefferfarbe (aktuell nur Farbwechsel grün ≥ 50 % → beides)
- [x] **Notenhöhe/Breite je Schwierigkeit**: USDX zeichnet auf „Schwer" deutlich dünnere Noten (Trefferfenster sichtbar machen)
- [x] **Notenlinien/Tonleiter** + Taktstriche (Beat-/Measure-Linien) im Highway
- [ ] **Spielerkennzeichnung** (P1/Name in Spielerfarbe, eigenes Score-Feld mit Rahmenfarbe) — P1-Badge vorhanden, Name/Mehrspieler folgt mit Duett
- [x] **Popup-Animation** neben dem Score („Perfekt!" skaliert ein) statt statischem Pill
- [x] **Silben-Highlight** in der aktiven Textzeile: getroffene Silben grün, aktuelle füllt sich von links, verpasste grau
- [x] **Zeilenmarker in der ZEIT-Leiste** (Ticks pro Phrase) + „Gesamt"-Zeit
- [x] **Hintergrundbild (Backdrop/Cover)** wenn kein Video, Video **synchron** zu `audio.currentTime` (Drift-Korrektur, pausiert mit)
- [x] **Funken-/Glow-Effekte**: Partikelwolke bei getroffenen Noten (mehr bei „Perfekt"/golden), goldene Noten pulsieren mit Glow
- [x] **Eigene-Stimme-Anzeige** (extra): Verlauf der letzten 1,6 s, farbiger Punkt (grün/gelb/rot), gestrichelte Linie zur Zielnote, Notenname im Label
- [x] **Kamera-/Scroll-Optionen**: Vorausschau automatisch nach Bildschirmbreite (7/9/10 s), Textgröße und Notenlinien ein/aus als Optionen im Start-Screen

## 3. Modi (Feature-Lücke)
- [ ] **Duett**: zwei Spuren (P1/P2), getrennte Lyrics (`DUETSINGERP1/P2`), getrennte Scores
- [ ] **Duell / Mehrspieler** (bis 6 Spieler, je eigene Farbe/Score, Difficulty pro Spieler)
- [ ] **Medley**: Refrain-Auswahl aus bis zu 5 Songs (`#START/#END`-Tags)
- [ ] **Party-Modus**: Runden, Teams, Mini-Spiele (USDX-Lua-Modi, z. B. „Balken halten")
- [ ] **Jukebox-Modus** (nur hören, keine Wertung)
- [ ] **Playlist / Song-Queue** + „Zufälliger Song" (USDX-Taste R)
- [x] **Pause-Menü** (Overlay: Weiter / Neustart / Beenden, Leertaste/Esc-Hinweis) + Button-Leiste

## 4. Song-Auswahl
- [ ] **Cover-Grid** mit Metadaten-Panel (Dauer, BPM, Notenanzahl, goldene Noten, Duett-/Medley-Kennzeichnung)
- [ ] **Filter**: Suche in Alle/Titel/Artist, Trefferzähler „N Song(s) gefunden", Kategorien/Ordner filtern
- [ ] **Sortierung** (Titel, Artist, Neu, Dauer) + Sprungleiste A–Z
- [ ] **Mehrere Spieler / Schwierigkeit direkt in der Auswahl** wählen
- [ ] **Statistik-Seite** (meistgesungene Songs, Bestwerte, Verlauf)

## 5. Tools & Infrastruktur
- [x] **Spieler + Einstellungen am Anfang** (wie USDX-Startbildschirm): Spielerliste mit Name/Farbe (bis 6, `karaoke.players`), Einstellungs-Seite `/einstellungen` mit Spiel (Schwierigkeit, Oktav-Toleranz), Mikrofon (Versatz), Anzeige (Notenlinien, großer Text); Startseite mit Spieler-Bereich, Nav-Link „Einstellungen“; P1-Kachel im Player in Spielerfarbe + Name, Bestenliste mit Spielernamen vorbelegt
- [ ] **Song-Editor** (Beat-Raster, Noten setzen, Text silbieren, Vorschau) — entspricht USDX Song Editor
- [ ] **Import/Export**: `.txt` mit Duett-/Medley-Tags, `#INSTRUMENTAL`, `#VOCALS`-Lautstärke (Format-Seite usdx.eu/format)
- [ ] **Per-Spieler-Mikrofon** (Gerät, Pegel, Latenz) statt globale Einstellungen
- [ ] **Theme/Skin-Unterstützung** (Farben, Fonts)
- [ ] **Tastatur-Shortcuts** im Player (Leertaste Pause, +/- Versatz, Esc Menü)

## 6. Nicht übertragen (bewusst)
- Multi-Monitor-Betrieb (2–3 Spieler auf getrennten Screens) — im Browser nicht sinnvoll
- Online-Highscore-Upload — braucht Backend-Accounts
