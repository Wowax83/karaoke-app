"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { detectPitch, freqToMidi } from "@/lib/pitch";
import { PREF_KEYS, prefGet, prefSet } from "@/lib/prefs";

export default function SettingsPage() {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceId, setDeviceId] = useState(() => prefGet(PREF_KEYS.mic) ?? "");
  const [level, setLevel] = useState(0);
  const [pitch, setPitch] = useState<number | null>(null);
  const [monitor, setMonitor] = useState(true);
  const [monitorVolume, setMonitorVolume] = useState(0.5);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const monitorGainRef = useRef<GainNode | null>(null);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    navigator.mediaDevices.enumerateDevices().then((ds) => {
      const inputs = ds.filter((d) => d.kind === "audioinput");
      setDevices(inputs);
      if (inputs.length > 0 && !deviceId) setDeviceId(inputs[0].deviceId);
    });
  }, []);

  const start = useCallback(async () => {
    setError(null);
    try {
      const constraints = deviceId
        ? { audio: { deviceId: { exact: deviceId } } }
        : { audio: true };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;
      const ctx = new AudioContext({ latencyHint: "interactive" });
      await ctx.resume().catch(() => {});
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.4;
      source.connect(analyser);
      const gain = ctx.createGain();
      gain.gain.value = monitor ? monitorVolume : 0;
      source.connect(gain);
      gain.connect(ctx.destination);
      ctxRef.current = ctx;
      analyserRef.current = analyser;
      monitorGainRef.current = gain;
      setRunning(true);
    } catch {
      setError("Mikrofon-Zugriff fehlgeschlagen. Prüfe die Browser-Berechtigung.");
    }
  }, [deviceId, monitor, monitorVolume]);

  const stop = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    ctxRef.current?.close().catch(() => {});
    ctxRef.current = null;
    setRunning(false);
    setLevel(0);
    setPitch(null);
  }, []);

  useEffect(() => {
    if (!running) return;
    const analyser = analyserRef.current;
    const ctx = ctxRef.current;
    const loop = () => {
      if (!analyser || !ctx) return;
      const buf = new Float32Array(analyser.fftSize);
      analyser.getFloatTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
      const rms = Math.sqrt(sum / buf.length);
      setLevel(Math.min(1, rms * 6));
      setPitch(detectPitch(buf, ctx.sampleRate));
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
  }, [running]);

  useEffect(() => {
    if (monitorGainRef.current) {
      monitorGainRef.current.gain.value = monitor ? monitorVolume : 0;
    }
  }, [monitor, monitorVolume]);

  useEffect(() => () => stop(), [stop]);

  return (
    <div className="mx-auto max-w-xl">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Einstellungen</h1>
        <a href="/" className="text-sm text-gray-500 transition hover:text-brand">
          ← Zurück
        </a>
      </div>

      <div className="mb-6 rounded-2xl border border-gray-100 bg-white p-5">
        <h2 className="mb-3 text-sm font-semibold text-gray-500">Mikrofon</h2>
        <select
          value={deviceId}
          onChange={(e) => {
            setDeviceId(e.target.value);
            prefSet(PREF_KEYS.mic, e.target.value);
          }}
          className="w-full rounded-lg border border-gray-200 px-3 py-2"
        >
          {devices.length === 0 && <option value="">Kein Mikrofon gefunden</option>}
          {devices.map((d) => (
            <option key={d.deviceId} value={d.deviceId}>
              {d.label || `Mikrofon ${d.deviceId.slice(0, 8)}`}
            </option>
          ))}
        </select>
        <p className="mt-2 text-xs text-gray-400">
          Wähle dein Mikrofon und teste den Eingang unten.
        </p>
      </div>

      <div className="mb-6 rounded-2xl border border-gray-100 bg-white p-5">
        <h2 className="mb-3 text-sm font-semibold text-gray-500">
          Eigene Stimme (Monitoring)
        </h2>
        <label className="mb-3 flex items-center gap-2 text-sm text-gray-600">
          <input
            type="checkbox"
            checked={monitor}
            onChange={(e) => setMonitor(e.target.checked)}
            className="h-4 w-4 accent-brand"
          />
          Stimme live über Lautsprecher/Kopfhörer wiedergeben
        </label>
        <div className="flex items-center gap-3">
          <span>🔊</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={monitorVolume}
            onChange={(e) => setMonitorVolume(Number(e.target.value))}
            className="flex-1 accent-brand"
          />
          <span className="w-10 text-right text-sm text-gray-500">
            {Math.round(monitorVolume * 100)}%
          </span>
        </div>
      </div>

      <div className="rounded-2xl border border-gray-100 bg-white p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-gray-500">Input-Test</h2>
          <button
            onClick={running ? stop : start}
            className={`rounded-full px-4 py-2 text-sm font-semibold text-white transition ${
              running ? "bg-red-500" : "bg-brand"
            }`}
          >
            {running ? "Stopp" : "Test starten"}
          </button>
        </div>
        {error && <p className="mb-3 text-red-500">{error}</p>}
        <div className="mb-3">
          <span className="mb-1 block text-xs text-gray-400">Pegel</span>
          <div className="h-3 w-full overflow-hidden rounded-full bg-gray-100">
            <div
              className="h-full bg-green-500 transition-[width] duration-75"
              style={{ width: `${Math.round(level * 100)}%` }}
            />
          </div>
        </div>
        <div className="flex gap-4 text-center">
          <div className="flex-1 rounded-lg bg-gray-50 py-3">
            <span className="block text-xs text-gray-400">Tonhöhe (Hz)</span>
            <span className="text-2xl font-bold text-gray-800">
              {pitch ? pitch.toFixed(1) : "—"}
            </span>
          </div>
          <div className="flex-1 rounded-lg bg-gray-50 py-3">
            <span className="block text-xs text-gray-400">Note (MIDI)</span>
            <span className="text-2xl font-bold text-gray-800">
              {pitch ? freqToMidi(pitch).toFixed(1) : "—"}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
