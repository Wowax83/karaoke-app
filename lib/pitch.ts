// Pitch detection via normalized autocorrelation (NSDF) with parabolic
// interpolation for sub-sample precision. Dependency-free.
// Returns the detected frequency in Hz, or null if the signal is too quiet.

export function detectPitch(buffer: Float32Array, sampleRate: number): number | null {
  const n = buffer.length;
  if (n < 256) return null;

  // RMS gate to reject silence / noise
  let sumSq = 0;
  for (let i = 0; i < n; i++) sumSq += buffer[i] * buffer[i];
  const rms = Math.sqrt(sumSq / n);
  if (rms < 0.01) return null;

  // Plausible voice range (~70 Hz .. ~1000 Hz)
  const minLag = Math.max(2, Math.floor(sampleRate / 1000));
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
