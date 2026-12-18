// Pitch detection via normalized autocorrelation (NSDF) with parabolic
// interpolation for sub-sample precision. Dependency-free.
// Returns the detected frequency in Hz, or null if the signal is too quiet.

export function detectPitch(
  buffer: Float32Array,
  sampleRate: number,
  minRms = 0.01,
  minClarity = 0
): number | null {
  const n = buffer.length;
  if (n < 256) return null;

  // RMS gate to reject silence / noise
  let sumSq = 0;
  for (let i = 0; i < n; i++) sumSq += buffer[i] * buffer[i];
  const rms = Math.sqrt(sumSq / n);
  if (rms < minRms) return null;

  // Plausible voice range (~70 Hz .. ~1500 Hz ≈ E6/Höhe von „Hamma!" midi 88).
  // Vorher 1000 Hz: Noten ab C6 (1046 Hz) wurden nie erkannt, sondern landeten
  // per Autokorrelation eine Oktave zu tief (z. B. 1109 Hz → 554 Hz → midi 73).
  const minLag = Math.max(2, Math.floor(sampleRate / 1500));
  const maxLag = Math.min(Math.floor(sampleRate / 70), n - 2);
  if (maxLag <= minLag + 2) return null;

  // NSDF: 2 * Σ x[i]·x[i+lag] / Σ (x[i]² + x[i+lag]²)  → in [-1, 1]
  // Raw autocorrelation sums over (n - lag) terms and therefore favours short
  // lags (octave-up errors); normalising by the overlap energy fixes that.
  const nsdf = new Float32Array(maxLag + 2);
  for (let lag = minLag - 1; lag <= maxLag + 1; lag++) {
    let ac = 0;
    let energy = 0;
    const limit = n - lag;
    for (let i = 0; i < limit; i++) {
      const a = buffer[i];
      const b = buffer[i + lag];
      ac += a * b;
      energy += a * a + b * b;
    }
    nsdf[lag] = energy > 0 ? (2 * ac) / energy : 0;
  }

  let globalMax = 0;
  for (let lag = minLag; lag <= maxLag; lag++) {
    if (nsdf[lag] > globalMax) globalMax = nsdf[lag];
  }
  if (globalMax <= 0) return null;
  // Klarheit: bei Rauschen/Zischlauten ist der NSDF-Peak niedrig — solche
  // Frames lieber verwerfen als eine Zufallstonhöhe zu melden.
  if (globalMax < minClarity) return null;

  // Pick the FIRST local maximum close to the global one. This avoids locking
  // onto a multiple of the period (an octave down) when the waveform is
  // asymmetric, which is common for voices.
  const threshold = globalMax * 0.9;
  let bestLag = -1;
  for (let lag = minLag; lag <= maxLag; lag++) {
    if (
      nsdf[lag] >= threshold &&
      nsdf[lag] > nsdf[lag - 1] &&
      nsdf[lag] >= nsdf[lag + 1]
    ) {
      bestLag = lag;
      break;
    }
  }
  if (bestLag <= 0) {
    for (let lag = minLag; lag <= maxLag; lag++) {
      if (nsdf[lag] === globalMax) {
        bestLag = lag;
        break;
      }
    }
  }
  if (bestLag <= 0) return null;

  // Parabolic interpolation around the peak → sub-sample lag. Without this the
  // frequency resolution is one lag step: at 880 Hz that is ~34 cents, which is
  // coarser than the "hard" difficulty tolerance (25 cents).
  const y0 = nsdf[bestLag - 1];
  const y1 = nsdf[bestLag];
  const y2 = nsdf[bestLag + 1];
  const denom = y0 - 2 * y1 + y2;
  const delta =
    denom !== 0 ? Math.max(-1, Math.min(1, (0.5 * (y0 - y2)) / denom)) : 0;
  const lag = bestLag + delta;
  if (lag <= 0) return null;

  return sampleRate / lag;
}

// Zeitliche Stabilisierung der Tonhöhe (MIDI-Halbtöne, darf gebrochen sein):
// - Median über die letzten 3 Messwerte → einzelne Ausreißer prallen ab
// - Sprünge > 7 Halbtöne gelten erst, wenn sie zweimal hintereinander kommen
//   (Oktavfehler der Autokorrelation vs. echter Wechsel in den nächsten Ton)
// - kurze Aussetzer (bis 3 Frames) werden überbrückt, damit gehaltene Töne
//   nicht abreißen (vorher: jeder Null-Frame setzte den Punkt zurück)
function median3(a: number[]): number {
  const s = [...a].sort((x, y) => x - y);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
}

export class PitchStabilizer {
  private hist: number[] = [];
  private out: number | null = null;
  private nulls = 0;
  private jump: number | null = null;
  private jumpN = 0;

  reset(): void {
    this.hist = [];
    this.out = null;
    this.nulls = 0;
    this.jump = null;
    this.jumpN = 0;
  }

  push(midi: number | null): number | null {
    if (midi === null) {
      this.nulls += 1;
      if (this.nulls >= 4) this.reset();
      return this.out;
    }
    this.nulls = 0;
    if (this.hist.length === 0) {
      this.hist = [midi];
      this.out = midi;
      return midi;
    }
    const med = median3(this.hist);
    if (Math.abs(midi - med) > 7) {
      if (this.jump !== null && Math.abs(midi - this.jump) <= 2) this.jumpN += 1;
      else {
        this.jump = midi;
        this.jumpN = 1;
      }
      if (this.jumpN < 2) return this.out;
      // Echter Sprung (z. B. Melodie springt eine Oktave)
      this.hist = [midi];
      this.out = midi;
      this.jump = null;
      this.jumpN = 0;
      return midi;
    }
    this.jump = null;
    this.jumpN = 0;
    this.hist.push(midi);
    if (this.hist.length > 3) this.hist.shift();
    // Median, noch ohne Glättung: die Wertung soll sofort auf den neuen Ton
    // reagieren; das Nachglätten für die Anzeige macht der Player.
    this.out = median3(this.hist);
    return this.out;
  }
}

export function freqToMidi(freq: number): number {
  return 12 * Math.log2(freq / 440) + 69;
}

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function nearestNoteMidi(freq: number): number {
  return Math.round(freqToMidi(freq));
}

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

export function midiToNoteName(midi: number): string {
  const r = Math.round(midi);
  return `${NOTE_NAMES[((r % 12) + 12) % 12]}${Math.floor(r / 12) - 1}`;
}
