export interface LrcLine {
  time: number; // Sekunden
  text: string;
}

// Parst LRC-Text ("[mm:ss.xx] Text") in zeitlich sortierte Zeilen.
export function parseLrc(lrc: string): LrcLine[] {
  const lines: LrcLine[] = [];
  const re = /\[(\d{1,3}):(\d{1,2})(?:\.(\d{1,3}))?\]/g;
  for (const raw of lrc.split("\n")) {
    const text = raw.replace(/\[[^\]]*\]/g, "").trim();
    if (!text) continue;
    re.lastIndex = 0;
    let m;
    const times: number[] = [];
    while ((m = re.exec(raw)) !== null) {
      const min = parseInt(m[1], 10);
      const sec = parseInt(m[2], 10);
      const frac = m[3] ? parseInt(m[3].padEnd(3, "0"), 10) / 1000 : 0;
      times.push(min * 60 + sec + frac);
    }
    for (const t of times) lines.push({ time: t, text });
  }
  lines.sort((a, b) => a.time - b.time);
  return lines;
}

// Liefert den Index der aktuell aktiven Zeile zur Zeit t (letzte Zeile mit time <= t).
export function activeLineIndex(lines: LrcLine[], t: number): number {
  let idx = -1;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].time <= t) idx = i;
    else break;
  }
  return idx;
}
