# Lautstark — Funktionsumfang (abgeleitet aus UltraStar Deluxe)

Quellen: usdx.eu (About/Downloads), Wikipedia-Screenshot, GitHub README.

## Grundprinzip (SingStar-Klon)
Spieler singen in ein Mikrofon. Die App erkennt die Tonhöhe (Pitch) in Echtzeit und
vergibt Punkte, wenn die gesungene Note die Zielnote trifft (Tonhöhe + Timing).

## 1. Song-Auswahl
- Bibliothek mit Cover/Gradient, Titel, Künstler
- Suche + Filter
- UltraStar: 10.000+ Community-Songs; eigene Songs erstellbar (TXT-Format: Noten + Lyrics + Audio)

## 2. Karaoke-Modus (Kern)
### Lyrics
- Text oben (weiß, mit Schatten), aktuelle Zeile hervorgehoben
- UltraStar: mehrsprachig (zwei Zeilen parallel)

### Noten-Anzeige = „Pitch-Highway"
- Noten als **abgerundete Blöcke (Kapseln)**, die von **rechts nach links scrollen**
- **Vertikale Position = Tonhöhe** (höher = höhere Note)
- **Block-Länge = Noten-Dauer** (gehaltene Töne)
- Ein „Now"-Cursor (feste Linie), an der die Noten getroffen werden
- Farbe codiert den Spieler (P1 = blau, P2 = rot)

### Pitch-Erkennung
- Mikrofon via getUserMedia, Tonhöhe in Echtzeit (Autokorrelation)

### Scoring + Feedback
- Punkte für getroffene Noten (Tonhöhe + Timing)
- **Popups bei jeder Note:** „Perfect!" (grün) / „Good" / „Bad" (orange)
- Punktezähler (rechts, pro Spieler)

### Fortschritt
- **Time-Bar** unten (füllt von links nach rechts) + Zeitstempel (mm:ss)

### Hintergrund
- Vollbild: Musik-Video ODER Album-Cover ODER Bild (UI transparent darüber)

## 3. Multiplayer
- 2–6 Spieler, Duell- oder Team-Modus
- Spieler-Farben: P1 blau, P2 rot, …
- Jeder Spieler eigene Noten-Spur + eigener Score

## 4. Ergebnis-Screen
- Endpunktzahl, Sterne (1–5), Hit-Quote, „Nochmal"

## Abgleich mit aktuellem Build (Stand jetzt)
| Feature | Status |
|---|---|
| Song-Bibliothek + Suche | ✅ |
| Pitch-Erkennung (Mikrofon) | ✅ |
| Scoring (Note getroffen) | ✅ |
| Lyrics-Sync | ✅ |
| **Pitch-Highway (scrollende Noten)** | ❌ → statisch, muss scrollen |
| **Feedback-Popups (Perfect/Good/Bad)** | ❌ fehlt |
| **Time-Bar + Zeitstempel** | ⚠️ nur Text, keine Bar |
| **Multiplayer (2+ Spieler)** | ❌ fehlt |
| **Hintergrund-Video/Cover** | ❌ nur Gradient |
