"use client";

import { useEffect, useRef, useState } from "react";
import { detectPitch, freqToMidi } from "@/lib/pitch";

// Live-Tonhöhen-Monitor: Mikrofon an, gesungene Tonhöhe als Punkt auf einer MIDI-Skala.
// Für echte Songs (die keine Noten-Daten haben) — frei singen, Tonhöhe sehen.
export default function PitchMonitor() {
  const [active, setActive] = useState(false);
  const [midi, setMidi] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const toggle = async () => {
    if (active) {
      cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      audioCtxRef.current?.close().catch(() => {});
      audioCtxRef.current = null;
      analyserRef.current = null;
      setActive(false);
      setMidi(null);
      return;
    }
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const ctx = new AudioContext();
      await ctx.resume().catch(() => {});
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.4;
      ctx.createMediaStreamSource(stream).connect(analyser);
      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      setActive(true);
    } catch {
      setError("Mikrofon nicht verfügbar. Bitte Zugriff erlauben.");
    }
  };

  useEffect(() => {
    if (!active) return;
    const tick = () => {
      const ctx = audioCtxRef.current;
      const analyser = analyserRef.current;
      if (!ctx || !analyser) return;
      const buf = new Float32Array(analyser.fftSize);
      analyser.getFloatTimeDomainData(buf);
      const p = detectPitch(buf, ctx.sampleRate);
      setMidi(p !== null ? freqToMidi(p) : null);

      const canvas = canvasRef.current;
      if (canvas) {
        const c = canvas.getContext("2d");
        if (c) {
          const W = canvas.width;
          const H = canvas.height;
          c.clearRect(0, 0, W, H);
          // MIDI-Skala C3 (48) bis C6 (84)
          const lo = 48;
          const hi = 84;
          c.strokeStyle = "#e5e7eb";
          c.lineWidth = 1;
          for (let m = lo; m <= hi; m++) {
            const y = H - ((m - lo) / (hi - lo)) * H;
            c.beginPath();
            c.moveTo(0, y);
            c.lineTo(W, y);
            c.stroke();
          }
          if (p !== null) {
            const mm = freqToMidi(p);
            const y = H - ((mm - lo) / (hi - lo)) * H;
            c.fillStyle = "#3b82f6";
            c.beginPath();
            c.arc(W / 2, y, 9, 0, Math.PI * 2);
            c.fill();
          }
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [active]);

  return (
    <div className="mt-4 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between">
        <span className="font-semibold text-gray-700">🎤 Tonhöhe</span>
        <button
          onClick={toggle}
          className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${
            active
              ? "bg-gray-200 text-gray-700 hover:bg-gray-300"
              : "bg-brand text-white hover:bg-brand-dark"
          }`}
        >
          {active ? "Stopp" : "Tonhöhe anzeigen"}
        </button>
      </div>
      {error && <p className="mt-2 text-sm text-red-500">{error}</p>}
      {active && (
        <div className="mt-3">
          <canvas ref={canvasRef} width={600} height={200} className="w-full" />
          <p className="mt-2 text-center text-sm text-gray-500">
            {midi !== null
              ? `Ton: MIDI ${midi.toFixed(1)}`
              : "Singe, um deine Tonhöhe zu sehen"}
          </p>
        </div>
      )}
    </div>
  );
}
