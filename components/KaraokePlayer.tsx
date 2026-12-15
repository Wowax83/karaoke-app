"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { detectPitch, freqToMidi, midiToFreq } from "@/lib/pitch";
import { songDuration, type Song } from "@/lib/songs";

type Phase = "idle" | "running" | "done";

export default function KaraokePlayer({ song }: { song: Song }) {
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const startTimeRef = useRef<number>(0);
  const rafRef = useRef<number>(0);
  const hitNotesRef = useRef<Set<number>>(new Set());
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [currentPitch, setCurrentPitch] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [currentLyric, setCurrentLyric] = useState(-1);
  const [feedback, setFeedback] = useState<string>("");

  const duration = songDuration(song);
  const midiMin = Math.min(...song.notes.map((n) => n.midi)) - 2;
  const midiMax = Math.max(...song.notes.map((n) => n.midi)) + 2;

  // ---- Audio setup: mic + synth melody ----
  const start = useCallback(async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      await ctx.resume().catch(() => {});

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.4;
      ctx.createMediaStreamSource(stream).connect(analyser);
      analyserRef.current = analyser;

      // Synthesize the melody (guide track)
      const master = ctx.createGain();
      master.gain.value = 0.22;
      master.connect(ctx.destination);
      const t0 = ctx.currentTime + 0.1;
      for (const note of song.notes) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.value = midiToFreq(note.midi);
        const s = t0 + note.start;
        const e = t0 + note.start + note.duration;
        gain.gain.setValueAtTime(0, s);
        gain.gain.linearRampToValueAtTime(0.5, s + 0.03);
        gain.gain.setValueAtTime(0.5, Math.max(s + 0.03, e - 0.06));
        gain.gain.linearRampToValueAtTime(0, e);
        osc.connect(gain).connect(master);
        osc.start(s);
        osc.stop(e);
      }

      startTimeRef.current = t0;
      hitNotesRef.current = new Set();
      setPhase("running");
      setCurrentTime(0);
      setScore(0);
      setCurrentLyric(-1);
      setFeedback("");
    } catch {
      setError(
        "Mikrofon-Zugriff fehlgeschlagen. Bitte erlaube den Zugriff und starte erneut."
      );
    }
  }, [song]);

  const stop = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
  }, []);

  // ---- Main loop ----
  const tick = useCallback(() => {
    const ctx = audioCtxRef.current;
    const analyser = analyserRef.current;
    if (!ctx || !analyser) return;

    const t = ctx.currentTime - startTimeRef.current;

    const buf = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(buf);
    const pitch = detectPitch(buf, ctx.sampleRate);
    setCurrentPitch(pitch);

    // Scoring + live feedback
    let fb = "";
    if (pitch !== null) {
      const m = freqToMidi(pitch);
      for (let i = 0; i < song.notes.length; i++) {
        const note = song.notes[i];
        if (t >= note.start && t <= note.start + note.duration) {
          const diff = Math.abs(m - note.midi);
          if (diff <= 0.3) {
            hitNotesRef.current.add(i);
            fb = "Perfect!";
          } else if (diff <= 0.7) {
            fb = "Good";
          } else {
            fb = "Daneben…";
          }
          break;
        }
      }
    }
    setFeedback(fb);

    // Current lyric line
    let line = -1;
    for (let i = 0; i < song.lyrics.length; i++) {
      if (t >= song.lyrics[i].start) line = i;
    }
    setCurrentLyric(line);
    setCurrentTime(t);
    setScore(hitNotesRef.current.size);

    drawCanvas(t, pitch);

    if (t >= duration) {
      setPhase("done");
      return;
    }
    rafRef.current = requestAnimationFrame(tick);
  }, [song, duration]);

  // ---- Pitch highway rendering (notes scroll right -> left) ----
  const drawCanvas = useCallback(
    (t: number, pitch: number | null) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const c = canvas.getContext("2d");
      if (!c) return;

      const dpr = window.devicePixelRatio || 1;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      const W = canvas.width / dpr;
      const H = canvas.height / dpr;
      const padL = 44;
      const padR = 12;
      const padT = 10;
      const padB = 16;
      const plotW = W - padL - padR;
      const plotH = H - padT - padB;

      const nowX = padL + plotW * 0.2; // fixed "now" cursor
      const pxPerSec = plotW / 5; // 5 seconds visible ahead

      const y = (midi: number) =>
        padT + ((midiMax - midi) / (midiMax - midiMin)) * plotH;

      c.clearRect(0, 0, W, H);

      // Note blocks (scrolling)
      song.notes.forEach((note, i) => {
        const x1 = nowX + (note.start - t) * pxPerSec;
        const x2 = nowX + (note.start + note.duration - t) * pxPerSec;
        if (x2 < padL || x1 > W - padR) return;

        const y1 = y(note.midi + 0.45);
        const y2 = y(note.midi - 0.45);
        const hit = hitNotesRef.current.has(i);
        const done = t > note.start + note.duration;

        if (hit) c.fillStyle = "#22c55e";
        else if (done) c.fillStyle = "#ef4444";
        else c.fillStyle = "#3b82f6";

        c.globalAlpha = done ? 0.5 : 1;
        const r = Math.min(8, (y2 - y1) / 2, (x2 - x1) / 2);
        roundRect(c, x1, y1, x2 - x1, y2 - y1, r);
        c.fill();
        c.globalAlpha = 1;
      });

      // Now cursor (vertical line)
      c.strokeStyle = "#fbbf24";
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(nowX, padT);
      c.lineTo(nowX, padT + plotH);
      c.stroke();

      // Detected pitch dot on the cursor
      if (pitch !== null) {
        const m = freqToMidi(pitch);
        if (m >= midiMin && m <= midiMax) {
          c.fillStyle = "#dc2626";
          c.beginPath();
          c.arc(nowX, y(m), 7, 0, Math.PI * 2);
          c.fill();
          c.fillStyle = "#fff";
          c.font = "11px sans-serif";
          c.fillText(m.toFixed(0), nowX + 12, y(m) + 4);
        }
      }
    },
    [song, duration, midiMin, midiMax]
  );

  function roundRect(
    c: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ) {
    const rr = Math.max(0, Math.min(r, w / 2, h / 2));
    c.beginPath();
    c.moveTo(x + rr, y);
    c.arcTo(x + w, y, x + w, y + h, rr);
    c.arcTo(x + w, y + h, x, y + h, rr);
    c.arcTo(x, y + h, x, y, rr);
    c.arcTo(x, y, x + w, y, rr);
    c.closePath();
  }

  useEffect(() => {
    if (phase === "running") rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [phase, tick]);

  // Canvas responsiv auf Container-Breite skalieren (Handy + Desktop)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const w = parent.clientWidth;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(220 * dpr);
      canvas.style.width = "100%";
      canvas.style.height = "220px";
    };
    resize();
    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);
    return () => ro.disconnect();
  }, [phase]);

  useEffect(() => () => stop(), [stop]);

  const totalNotes = song.notes.length;
  const hitCount = score;
  const percent = totalNotes ? Math.round((hitCount / totalNotes) * 100) : 0;
  const finalScore = totalNotes ? Math.round((hitCount / totalNotes) * 10000) : 0;
  const stars =
    percent >= 90 ? 5 : percent >= 70 ? 4 : percent >= 50 ? 3 : percent >= 25 ? 2 : percent > 0 ? 1 : 0;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{song.title}</h1>
          <p className="text-sm text-gray-500">{song.artist}</p>
        </div>
        <a href="/" className="text-sm text-gray-500 transition hover:text-brand">
          ← Zurück
        </a>
      </div>

      {phase === "idle" && (
        <div
          className="flex min-h-[420px] flex-col items-center justify-center rounded-2xl border border-gray-100 text-center"
          style={{ background: "linear-gradient(180deg, #fff, #f9fafb)" }}
        >
          <p className="mb-6 max-w-md text-gray-500">
            Erlaube den Mikrofon-Zugriff und singe die Noten. Die App erkennt
            deine Tonhöhe und zählt Punkte.
          </p>
          <button
            onClick={start}
            className="rounded-full bg-brand px-8 py-4 text-lg font-semibold text-white shadow-sm transition hover:bg-brand-dark"
          >
            🎤 Mikrofon freigeben &amp; starten
          </button>
          {error && <p className="mt-4 text-sm text-red-600">{error}</p>}
        </div>
      )}

      {(phase === "running" || phase === "done") && (
        <div
          className="relative overflow-hidden rounded-2xl border border-blue-200"
          style={{
            background: "linear-gradient(180deg, #bfdbfe 0%, #93c5fd 55%, #60a5fa 100%)",
          }}
        >
          {/* Notenpapier-Linien */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundImage:
                "repeating-linear-gradient(0deg, transparent 0px, transparent 39px, rgba(255,255,255,0.25) 39px, rgba(255,255,255,0.25) 40px)",
            }}
          />

          <div className="relative">
            {/* Text-Blase oben */}
            <div className="flex justify-center px-4 pt-6">
              <div className="flex min-h-[100px] w-full max-w-md items-center justify-center rounded-[50%] border-4 border-white/70 bg-gradient-to-b from-white via-white to-blue-100 px-10 py-6 text-center shadow-[0_0_35px_rgba(255,255,255,0.55)]">
                <p className="text-2xl font-bold leading-snug text-gray-900 sm:text-3xl">
                  {currentLyric >= 0 ? song.lyrics[currentLyric].text : "Bereit…"}
                </p>
              </div>
            </div>

            {/* Highway + Score/Feedback rechts */}
            <div className="flex items-center gap-2 px-3 py-4 sm:gap-3 sm:px-4">
              <div className="min-w-0 flex-1">
                <canvas ref={canvasRef} width={1000} height={220} className="w-full" />
              </div>
              <div className="flex w-24 shrink-0 flex-col items-center gap-2 sm:w-28">
                <div className="w-full rounded-lg border-2 border-red-900 bg-gradient-to-b from-red-500 to-red-700 py-2 text-center shadow-md">
                  <span className="font-mono text-lg font-bold tracking-wider text-white sm:text-xl">
                    {String(finalScore).padStart(5, "0")}
                  </span>
                </div>
                <span className="text-xs text-blue-900/70">
                  Ton:{" "}
                  {currentPitch !== null ? freqToMidi(currentPitch).toFixed(1) : "—"}
                </span>
                {feedback && (
                  <span
                    className={`rounded-full px-3 py-1 text-sm font-bold text-white shadow ${
                      feedback === "Perfect!"
                        ? "bg-gradient-to-b from-green-400 to-green-600"
                        : feedback === "Good"
                        ? "bg-gradient-to-b from-blue-400 to-blue-600"
                        : "bg-gradient-to-b from-orange-400 to-orange-600"
                    }`}
                  >
                    {feedback}
                  </span>
                )}
              </div>
            </div>

            {/* Lyrics unten (Banner) */}
            <div className="bg-gradient-to-b from-blue-100 to-gray-200 px-4 py-3 text-center">
              {currentLyric >= 0 && (
                <p className="text-lg font-medium text-gray-700">
                  {song.lyrics[currentLyric].text}
                </p>
              )}
              {currentLyric + 1 < song.lyrics.length && (
                <p className="text-gray-500">
                  {song.lyrics[currentLyric + 1].text}
                </p>
              )}
            </div>

            {/* ZEIT-Balken */}
            <div className="flex items-center gap-3 bg-gray-900 px-4 py-2">
              <span className="text-sm font-bold text-white">ZEIT</span>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-gray-700">
                <div
                  className="h-full rounded-full bg-white transition-[width] duration-100"
                  style={{ width: `${Math.min(100, (currentTime / duration) * 100)}%` }}
                />
              </div>
              <span className="font-mono text-sm font-bold text-white">
                {formatTime(currentTime)}
              </span>
            </div>
          </div>
        </div>
      )}

      {phase === "done" && (
        <div className="mt-6 rounded-2xl border border-gray-100 bg-white p-8 text-center shadow-sm">
          <h2 className="text-2xl font-bold text-gray-900">Ergebnis</h2>
          <p className="mt-2 text-5xl font-extrabold text-brand">{finalScore}</p>
          <p className="mt-1 text-sm text-gray-500">Punkte</p>
          <div className="mt-3 text-2xl tracking-widest">
            {"★".repeat(stars)}
            <span className="text-gray-200">{"★".repeat(5 - stars)}</span>
          </div>
          <p className="mt-2 text-gray-500">
            {hitCount} von {totalNotes} Noten getroffen ({percent}%)
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <button
              onClick={start}
              className="rounded-full bg-brand px-6 py-3 font-semibold text-white transition hover:bg-brand-dark"
            >
              Nochmal singen
            </button>
            <a
              href="/"
              className="rounded-full border border-gray-200 px-6 py-3 font-semibold text-gray-700 transition hover:bg-gray-50"
            >
              Zur Songliste
            </a>
          </div>
        </div>
      )}
    </div>
  );
}

function formatTime(s: number): string {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, "0")}`;
}
