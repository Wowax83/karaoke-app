"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { fetchLyrics } from "@/lib/backend";
import { parseLrc, activeLineIndex, type LrcLine } from "@/lib/lrc";
import PitchMonitor from "@/components/PitchMonitor";

interface SongData {
  id: string;
  title: string;
  artist: string;
  album: string;
  audio: string;
  coverUrl: string | null;
}

export default function SongPlayer({ song }: { song: SongData }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const masterRef = useRef<GainNode | null>(null);
  const gainsRef = useRef<{ stereo: GainNode[]; karaoke: GainNode[] } | null>(null);

  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [vocalReduction, setVocalReduction] = useState(0); // 0–100
  const [error, setError] = useState<string | null>(null);
  const [lyrics, setLyrics] = useState<LrcLine[]>([]);

  // Audio-Graph einmalig aufbauen: MediaElementSource -> Stereo/Karaoke-Mix
  const setupAudioGraph = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || ctxRef.current) return;
    try {
      const ctx = new AudioContext();
      ctxRef.current = ctx;

      const source = ctx.createMediaElementSource(audio);
      const splitter = ctx.createChannelSplitter(2);
      const merger = ctx.createChannelMerger(2);
      const master = ctx.createGain();
      master.gain.value = volume;
      masterRef.current = master;

      const stereoL = ctx.createGain();
      const stereoR = ctx.createGain();
      const karaokeL = ctx.createGain();
      const karaokeR = ctx.createGain();
      const inv = ctx.createGain();
      inv.gain.value = -1;

      source.connect(splitter);

      // Stereo-Pfad: L->L, R->R
      splitter.connect(stereoL, 0);
      splitter.connect(stereoR, 1);
      stereoL.connect(merger, 0, 0);
      stereoR.connect(merger, 0, 1);

      // Karaoke-Pfad: (L - R) auf beide Kanäle (Center/Vocals entfernen)
      splitter.connect(karaokeL, 0);
      splitter.connect(karaokeR, 1);
      karaokeR.connect(inv);
      karaokeL.connect(merger, 0, 0);
      karaokeL.connect(merger, 0, 1);
      inv.connect(merger, 0, 0);
      inv.connect(merger, 0, 1);

      merger.connect(master).connect(ctx.destination);

      stereoL.gain.value = 1;
      stereoR.gain.value = 1;
      karaokeL.gain.value = 0;
      karaokeR.gain.value = 0;

      gainsRef.current = { stereo: [stereoL, stereoR], karaoke: [karaokeL, karaokeR] };
    } catch {
      setError("Audio konnte nicht initialisiert werden.");
    }
  }, [volume]);

  // Vocal-Reduction-Mix anwenden (0 = Stereo, 100 = volle Reduktion)
  useEffect(() => {
    const g = gainsRef.current;
    if (!g) return;
    const k = vocalReduction / 100;
    g.stereo.forEach((n) => (n.gain.value = 1 - k));
    g.karaoke.forEach((n) => (n.gain.value = k));
  }, [vocalReduction]);

  // Lautstärke
  useEffect(() => {
    if (masterRef.current) masterRef.current.gain.value = volume;
  }, [volume]);

  const togglePlay = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!ctxRef.current) {
      setupAudioGraph();
    }
    const ctx = ctxRef.current;
    if (ctx && ctx.state === "suspended") await ctx.resume().catch(() => {});
    if (audio.paused) await audio.play().catch(() => {});
    else audio.pause();
  }, [setupAudioGraph]);

  const seek = (t: number) => {
    const audio = audioRef.current;
    if (audio && duration > 0) audio.currentTime = t;
  };

  // Synchronisierte Lyrics laden
  useEffect(() => {
    fetchLyrics(song.id).then((r) => {
      if (r.lyrics) setLyrics(parseLrc(r.lyrics));
    });
  }, [song.id]);

  const currentLine = activeLineIndex(lyrics, currentTime);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{song.title}</h1>
          <p className="text-sm text-gray-500">
            {song.artist} · {song.album}
          </p>
        </div>
        <a href="/" className="text-sm text-gray-500 transition hover:text-brand">
          ← Zurück
        </a>
      </div>

      {/* Synchronisierte Lyrics */}
      {lyrics.length > 0 && (
        <div className="mb-6 rounded-2xl bg-gray-900 p-5 text-center text-white sm:p-6">
          {currentLine >= 0 && (
            <p className="text-2xl font-bold leading-snug drop-shadow sm:text-3xl">
              {lyrics[currentLine].text}
            </p>
          )}
          {currentLine + 1 < lyrics.length && (
            <p className="mt-2 text-lg text-gray-400">
              {lyrics[currentLine + 1].text}
            </p>
          )}
        </div>
      )}

      {/* Player mit Wallpaper (Cover als Hintergrund) */}
      <div
        className="relative overflow-hidden rounded-2xl border border-gray-100"
        style={{
          backgroundImage: song.coverUrl ? `url(${song.coverUrl})` : undefined,
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      >
        {/* Abdunkel-Overlay */}
        <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />

        <div className="relative flex min-h-[360px] flex-col items-center justify-center p-6 text-white sm:min-h-[420px] sm:p-8">
          {song.coverUrl && (
            <img
              src={song.coverUrl}
              alt={song.title}
              className="mb-5 h-32 w-32 rounded-xl object-cover shadow-2xl sm:mb-6 sm:h-44 sm:w-44"
            />
          )}
          <h2 className="text-2xl font-bold drop-shadow sm:text-3xl">{song.title}</h2>
          <p className="mt-1 text-lg text-gray-200">{song.artist}</p>

          {error && <p className="mt-4 text-sm text-red-400">{error}</p>}

          {/* Controls */}
          <div className="mt-8 w-full max-w-md">
            <button
              onClick={togglePlay}
              className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-brand text-2xl text-white shadow-lg transition hover:bg-brand-dark"
              aria-label={playing ? "Pause" : "Abspielen"}
            >
              {playing ? "⏸" : "▶"}
            </button>

            {/* Seek */}
            <input
              type="range"
              min={0}
              max={duration || 0}
              step={0.1}
              value={currentTime}
              onChange={(e) => seek(Number(e.target.value))}
              className="mt-6 w-full accent-brand"
              disabled={duration === 0}
            />
            <div className="mt-1 flex justify-between text-xs text-gray-300">
              <span>{formatTime(currentTime)}</span>
              <span>{formatTime(duration)}</span>
            </div>

            {/* Vocal-Reduction */}
            <div className="mt-6 rounded-xl bg-black/30 p-4">
              <div className="flex items-center justify-between text-sm">
                <span>Stimme reduzieren</span>
                <span className="font-semibold text-brand-light">{vocalReduction}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={vocalReduction}
                onChange={(e) => setVocalReduction(Number(e.target.value))}
                className="mt-2 w-full accent-brand-light"
              />
            </div>

            {/* Lautstärke */}
            <div className="mt-3 flex items-center gap-3 text-sm">
              <span>🔊</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                className="w-full accent-white"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Verstecktes Audio-Element */}
      <audio
        ref={audioRef}
        src={song.audio}
        preload="metadata"
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
      />

      {/* Live-Tonhöhen-Anzeige (optional, für echte Songs ohne Noten) */}
      <PitchMonitor />
    </div>
  );
}

function formatTime(s: number): string {
  if (!isFinite(s) || s < 0) return "0:00";
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, "0")}`;
}
