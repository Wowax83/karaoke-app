// Pitch detection via autocorrelation (simple, dependency-free)
// Returns the detected frequency in Hz, or null if the signal is too quiet.

export function detectPitch(buffer: Float32Array, sampleRate: number): number | null {
  const n = buffer.length;
  if (n < 64) return null;

  // RMS gate to reject silence / noise
  let sumSq = 0;
  for (let i = 0; i < n; i++) sumSq += buffer[i] * buffer[i];
  const rms = Math.sqrt(sumSq / n);
  if (rms < 0.01) return null;

  // Autocorrelation over plausible voice range (~70 Hz .. ~1000 Hz)
  const minLag = Math.max(2, Math.floor(sampleRate / 1000));
  const maxLag = Math.floor(sampleRate / 70);
  if (maxLag >= n) return null;

  let bestLag = -1;
  let bestCorr = 0;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let corr = 0;
    for (let i = 0; i < n - lag; i++) {
      corr += buffer[i] * buffer[i + lag];
    }
    // Normalize slightly to avoid favoring very short lags
    if (corr > bestCorr) {
      bestCorr = corr;
      bestLag = lag;
    }
  }
  if (bestLag <= 0) return null;
  return sampleRate / bestLag;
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
