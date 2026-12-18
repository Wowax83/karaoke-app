"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { detectPitch, freqToMidi, midiToFreq, midiToNoteName, PitchStabilizer } from "@/lib/pitch";
import { loadPlayers, PREF_KEYS, prefGet, prefSet, type PlayerProfile } from "@/lib/prefs";

export interface KaraokeNote {
  start: number;
  duration: number;
  midi: number;
  golden?: boolean;
  text?: string;
}
export interface KaraokeLine {
  start: number;
  text: string;
}
export interface KaraokeSongData {
  id: string;
  title: string;
  artist: string;
  notes: KaraokeNote[];
  lyrics: KaraokeLine[];
  audio: string;
  coverUrl: string | null;
  videoUrl: string | null;
  instrumentalUrl: string | null;
}

const DIFFICULTIES = {
  // UltraStar Deluxe: Range = 2 − Difficulty als Ganzzahl-Halbtöne. Die erkannte
  // Tonhöhe wird dafür auf Halbtöne gerundet (Tone: integer) und in die Oktave
  // der Note geholt. halfH = halbe Balkenhöhe (optisch).
  easy: { range: 2, halfH: 0.58, label: "Leicht" },
  medium: { range: 1, halfH: 0.38, label: "Mittel" },
  hard: { range: 0, halfH: 0.28, label: "Schwer" },
} as const;
type Difficulty = keyof typeof DIFFICULTIES;

const OFFSET_KEY = "karaoke.offsetMs";
const MAX_OFFSET_MS = 300;
// Anteil der Notendauer, ab dem eine Note als „getroffen“ gilt (Farbe + Zähler).
const HIT_THRESHOLD = 0.5;

// --- Wertung wie UltraStar Deluxe (UNote.pas / UScreenSingController.pas) ---
// 10000 Maximalpunkte: 9000 für die Noten (Beat für Beat) + 1000 Zeilenbonus.
const MAX_SONG_SCORE = 10000;
const MAX_SONG_LINE_BONUS = 1000;
const MAX_NOTE_SCORE = MAX_SONG_SCORE - MAX_SONG_LINE_BONUS;
type FeedbackTone = "perfect" | "good" | "ok" | "bad";
// Zeilen-Popups: Rating = round(LinePerfection · 8) → POPUP_* aus German.ini.
const POPUP_LABELS: { label: string; tone: FeedbackTone }[] = [
  { label: "Grausam!", tone: "bad" }, // 0 POPUP_AWFUL
  { label: "Grausam!", tone: "bad" }, // 1 = wie 0 (UThemes: LineBonusText[1] := [0])
  { label: "Mies!", tone: "bad" }, // 2 POPUP_POOR
  { label: "Schlecht!", tone: "bad" }, // 3 POPUP_BAD
  { label: "O.K.!", tone: "ok" }, // 4 POPUP_NOTBAD
  { label: "Gut!", tone: "good" }, // 5 POPUP_GOOD
  { label: "Toll!", tone: "good" }, // 6 POPUP_GREAT
  { label: "Cool!", tone: "perfect" }, // 7 POPUP_AWESOME
  { label: "Perfekt!", tone: "perfect" }, // 8 POPUP_PERFECT
];

// USDX holt die erkannte Tonhöhe (ganzzahliger Halbton) in die Oktave der Note:
// while tone − note > 6: tone −= 12; while tone − note < −6: tone += 12.
function foldTone(tone: number, target: number): number {
  let t = tone;
  while (t - target > 6) t -= 12;
  while (t - target < -6) t += 12;
  return t;
}
// Ränge wie im USDX-Highscore (SING_SCORE_*), bezogen auf den Prozentwert.
const RANKS: { min: number; label: string }[] = [
  { min: 90, label: "UltraStar" },
  { min: 80, label: "Superstar" },
  { min: 70, label: "Hit-Künstler" },
  { min: 55, label: "Sternchen" },
  { min: 40, label: "Fortgeschritten" },
  { min: 30, label: "Möchtegern" },
  { min: 20, label: "Amateur" },
  { min: 0, label: "Nichtskönner" },
];

function rankFor(percent: number): string {
  for (const r of RANKS) if (percent >= r.min) return r.label;
  return "Nichtskönner";
}

// Phrasen = Textzeilen. Noten werden über ihre Startzeit der letzten
// Lyrics-Zeile zugeordnet; Noten vor der ersten Zeile bilden eine eigene Gruppe.
function buildPhrases(song: KaraokeSongData): { noteIdxs: number[]; end: number }[] {
  const lines = song.lyrics.map((l) => l.start);
  const phrases: { noteIdxs: number[]; end: number }[] = [];
  let key = -2;
  let cur: { noteIdxs: number[]; end: number } | null = null;
  for (let i = 0; i < song.notes.length; i++) {
    const n = song.notes[i];
    let k = -1;
    for (let li = 0; li < lines.length; li++) {
      if (lines[li] <= n.start) k = li;
      else break;
    }
    if (!cur || k !== key) {
      cur = { noteIdxs: [], end: 0 };
      key = k;
      phrases.push(cur);
    }
    cur.noteIdxs.push(i);
    cur.end = Math.max(cur.end, n.start + n.duration);
  }
  return phrases;
}
// Tonhöhe wird nicht in jedem Frame berechnet — 30 Hz reicht und schont das Handy.
const DETECT_INTERVAL_MS = 20;
// UI-Update-Rate (Score/Text/Zeit) — 10 Hz statt 60 fps React-Renders.
const PUSH_INTERVAL_MS = 100;
// Vorlauf vor dem ersten Ton (Countdown 3-2-1).
const COUNTDOWN_STEP_MS = 800;
const LINES_KEY = "karaoke.noteLines";
const BIGTEXT_KEY = "karaoke.bigText";

function readStorage(key: string): string | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    if (typeof window !== "undefined") window.localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
}

function bestKey(songId: string, d: Difficulty): string {
  return `karaoke.best.${songId}.${d}`;
}

interface Highscore {
  name: string;
  score: number;
  date: string;
}

function hsKey(songId: string, d: Difficulty): string {
  return `karaoke.hs.${songId}.${d}`;
}

function readHighscores(songId: string, d: Difficulty): Highscore[] {
  try {
    const raw = readStorage(hsKey(songId, d));
    if (!raw) return [];
    const arr: unknown = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr
      .filter(
        (e): e is Highscore =>
          !!e && typeof (e as Highscore).name === "string" && typeof (e as Highscore).score === "number"
      )
      .map((e) => ({
        name: e.name.slice(0, 24),
        score: Math.round(e.score),
        date: typeof e.date === "string" ? e.date : "",
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 10);
  } catch {
    return [];
  }
}

function readBest(songId: string, d: Difficulty): number {
  const raw = readStorage(bestKey(songId, d));
  const v = raw != null ? Number(raw) : 0;
  return Number.isFinite(v) && v > 0 ? Math.round(v) : 0;
}

// Echter Karaoke-Player: spielt die echte Audio ab, erkennt die gesungene
// Tonhöhe und scored gegen die UltraStar-Noten (anhaltende Treffer, Teilerfolge).
export default function KaraokeSongPlayer({ song }: { song: KaraokeSongData }) {
  const [phase, setPhase] = useState<"idle" | "running" | "done">("idle");
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [currentPitch, setCurrentPitch] = useState<number | null>(null);
  const [hitCount, setHitCount] = useState(0);
  const [goldenHit, setGoldenHit] = useState(0);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [scorePoints, setScorePoints] = useState(0);
  const [currentLyric, setCurrentLyric] = useState(-1);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [volume, setVolume] = useState(1);
  const [difficulty, setDifficulty] = useState<Difficulty>(() => {
    const d = prefGet(PREF_KEYS.difficulty);
    return d === "easy" || d === "hard" ? d : "medium";
  });
  // Mikrofon-Auswahl: Geräte-Liste + gewählte deviceId (localStorage).
  const [micId, setMicId] = useState<string>(() => prefGet(PREF_KEYS.mic) ?? "");
  const [audioInputs, setAudioInputs] = useState<{ id: string; label: string }[]>([]);
  const refreshAudioInputs = useCallback(async () => {
    try {
      const ds = await navigator.mediaDevices.enumerateDevices();
      setAudioInputs(
        ds
          .filter((d) => d.kind === "audioinput" && d.deviceId)
          .map((d, i) => ({ id: d.deviceId, label: d.label || `Mikrofon ${i + 1}` }))
      );
    } catch {
      /* enumerateDevices nicht verfügbar */
    }
  }, []);
  useEffect(() => {
    void refreshAudioInputs();
  }, [refreshAudioInputs]);
  const chooseMic = useCallback((id: string) => {
    setMicId(id);
    prefSet(PREF_KEYS.mic, id);
  }, []);
  // Spielerprofil (Name + Farbe) aus den Einstellungen — erst nach Mount, SSR-sicher.
  const [player, setPlayer] = useState<PlayerProfile | null>(null);
  useEffect(() => {
    setPlayer(loadPlayers()[0]);
  }, []);
  const playerName = player?.name?.trim() || "Spieler 1";
  const playerColor = player?.color || "#dc2626";
  const [monitor, setMonitor] = useState(true);
  const [monitorVolume, setMonitorVolume] = useState(0.5);
  const [instrumental, setInstrumental] = useState(false);
  const [offsetMs, setOffsetMs] = useState<number>(() => {
    if (typeof window === "undefined") return 0;
    try {
      const raw = window.localStorage.getItem(OFFSET_KEY);
      const v = raw != null ? Number(raw) : 0;
      if (!Number.isFinite(v)) return 0;
      return Math.max(-MAX_OFFSET_MS, Math.min(MAX_OFFSET_MS, v));
    } catch {
      return 0;
    }
  });
  const [best, setBest] = useState<number>(() => readBest(song.id, "medium"));
  const [highscores, setHighscores] = useState<Highscore[]>(() => readHighscores(song.id, "medium"));
  const [nameInput, setNameInput] = useState("");
  const [canSubmit, setCanSubmit] = useState(false);
  const [newBest, setNewBest] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [paused, setPaused] = useState(false);
  const [recordingUrl, setRecordingUrl] = useState<string | null>(null);
  const [feedbackTone, setFeedbackTone] = useState<FeedbackTone>("bad");
  const [breakdown, setBreakdown] = useState<{
    notes: number;
    phrase: number;
    golden: number;
    rank: string;
  }>({ notes: 0, phrase: 0, golden: 0, rank: "" });
  const [showLines, setShowLines] = useState<boolean>(() => readStorage(LINES_KEY) !== "0");
  const [bigText, setBigText] = useState<boolean>(() => readStorage(BIGTEXT_KEY) === "1");


  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const monitorGainRef = useRef<GainNode | null>(null);
  const rafRef = useRef<number>(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const playerRef = useRef<HTMLDivElement | null>(null);
  // Eigene-Stimme-Anzeige: geglätteter MIDI-Wert + Verlauf der letzten 1,6 s
  const smoothMidiRef = useRef<number | null>(null);
  const steadyMidiRef = useRef<number | null>(null);
  const stabilizerRef = useRef<PitchStabilizer | null>(null);
  const trailRef = useRef<{ t: number; midi: number; color: string }[]>([]);
  // Funken-Partikel (Perfekt-Serien, goldene Noten)
  const particlesRef = useRef<
    { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number }[]
  >([]);
  const burstRef = useRef<{ midi: number; golden: boolean; perfect: boolean }[]>([]);
  const lastDrawMsRef = useRef(0);
  // Analyse-Puffer einmal allokieren (nicht jeden Frame new Float32Array).
  const bufRef = useRef<Float32Array<ArrayBuffer> | null>(null);
  // Scoring-Zustand: pro Note angesammelter Punkte-Anteil (0..1).
  const noteScoreRef = useRef<Float32Array>(new Float32Array(0));
  const hitCountRef = useRef(0);
  const goldenHitRef = useRef(0);
  const streakRef = useRef(0);
  const maxStreakRef = useRef(0);
  const scoreRef = useRef(0); // USDX „Score“: normale Noten
  const goldenScoreRef = useRef(0); // USDX „ScoreGolden“: goldene Noten
  const phraseBonusRef = useRef(0); // USDX „ScoreLine“: Zeilenbonus
  const popupTimerRef = useRef<number>(0);
  const phraseIdxRef = useRef(0);
  const phrases = useMemo(() => buildPhrases(song), [song]);
  // USDX: ScoreValue = Σ(Duration · ScoreFactor), ScoreFactor normal 1, golden 2.
  const noteWeights = useMemo(
    () => song.notes.map((n) => Math.max(n.duration, 0.05) * (n.golden ? 2 : 1)),
    [song]
  );
  const totalNoteWeight = useMemo(
    () => Math.max(1e-9, noteWeights.reduce((a, b) => a + b, 0)),
    [noteWeights]
  );
  // Punkte, die eine Note bei komplett gehaltenem Ton bringt (max. 9000 gesamt).
  const notePoints = useMemo(
    () => noteWeights.map((w) => (MAX_NOTE_SCORE / totalNoteWeight) * w),
    [noteWeights, totalNoteWeight]
  );
  // Noten je Lyrics-Zeile — für das Silben-Highlight im Liedtext.
  const lineNotes = useMemo(() => {
    const starts = song.lyrics.map((l) => l.start);
    const out: number[][] = song.lyrics.map(() => []);
    for (let i = 0; i < song.notes.length; i++) {
      const n = song.notes[i];
      let k = -1;
      for (let li = 0; li < starts.length; li++) {
        if (starts[li] <= n.start) k = li;
        else break;
      }
      if (k >= 0) out[k].push(i);
    }
    return out;
  }, [song]);
  const [syllScores, setSyllScores] = useState<number[]>([]);
  const noteIdxRef = useRef(0);
  const lastTimeRef = useRef(0);
  const lastDetectRef = useRef(0);
  const lastPitchRef = useRef<number | null>(null);
  const lastPushRef = useRef(0);
  const offsetRef = useRef(0);
  const countdownTimersRef = useRef<number[]>([]);
  const wakeLockRef = useRef<{ release(): Promise<void> } | null>(null);
  const micSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const elementSourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const musicGainRef = useRef<GainNode | null>(null);
  const recDestRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recChunksRef = useRef<Blob[]>([]);
  const recDiscardRef = useRef(false);
  const recUrlRef = useRef<string | null>(null);
  const recExtRef = useRef("webm");

  const hasNotes = song.notes.length > 0;
  // Feste Halbton-Spanne für alle Songs: vorher skalierte die Y-Achse auf den
  // Tonumfang des jeweiligen Liedes, dadurch war dieselbe Toleranz (z. B. ±4,5
  // Halbtöne auf „Leicht“) bei Tubthumping (19 Halbtöne Umfang) optisch fast
  // doppelt so breit wie bei Hamma! (28). 28 = größter Umfang im Bestand;
  // breitere Songs werden weiter passend skaliert, statt Noten abzuschneiden.
  const SPAN_SEMITONES = 28;
  const rawMin = hasNotes ? Math.min(...song.notes.map((n) => n.midi)) : 48;
  const rawMax = hasNotes ? Math.max(...song.notes.map((n) => n.midi)) : 72;
  const span = Math.max(SPAN_SEMITONES, rawMax - rawMin + 4);
  const centerMidi = (rawMin + rawMax) / 2;
  const midiMin = centerMidi - span / 2;
  const midiMax = centerMidi + span / 2;
  const totalNotes = song.notes.length;
  const goldenCount = song.notes.filter((n) => n.golden).length;
  // Punkte laufen bereits auf der USDX-Skala 0..10000.
  const finalScore = Math.round(Math.min(MAX_SONG_SCORE, scorePoints));
  const percent = Math.round((finalScore / MAX_SONG_SCORE) * 100);
  const stars = percent >= 90 ? 5 : percent >= 75 ? 4 : percent >= 50 ? 3 : percent >= 25 ? 2 : 1;

  const start = useCallback(async () => {
    setError(null);
    // AudioContext synchron im Klick-Handler anlegen/fortsetzen — iOS/Safari
    // erlaubt das nur direkt in der Geste, nicht erst nach einem await.
    let ctx = audioCtxRef.current;
    if (!ctx) {
      ctx = new AudioContext({ latencyHint: "interactive" });
      audioCtxRef.current = ctx;
    }
    void ctx.resume().catch(() => {});
    try {
      let stream = await navigator.mediaDevices.getUserMedia(
        micId ? { audio: { deviceId: { exact: micId } } } : { audio: true }
      ).catch(async (e) => {
        // Gewähltes Mikrofon verschwunden/umbenannt → Standardgerät versuchen.
        if (!micId) throw e;
        return navigator.mediaDevices.getUserMedia({ audio: true });
      });
      streamRef.current = stream;
      // Labels der Geräte kommen erst nach erteilter Berechtigung → Liste neu laden.
      void refreshAudioInputs();
      await ctx.resume().catch(() => {});
      if (!recDestRef.current) {
        recDestRef.current = ctx.createMediaStreamDestination();
      }
      micSourceRef.current?.disconnect();
      const source = ctx.createMediaStreamSource(stream);
      micSourceRef.current = source;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.4;
      source.connect(analyser);
      // Monitoring: eigene Stimme live + latenzarm wiedergeben
      const monitorGain = ctx.createGain();
      monitorGain.gain.value = monitor ? monitorVolume : 0;
      source.connect(monitorGain);
      monitorGain.connect(ctx.destination);
      monitorGainRef.current = monitorGain;
      analyserRef.current = analyser;
      // Mikro für die Aufnahme zum Misch-Ziel
      source.connect(recDestRef.current);
      bufRef.current = new Float32Array(analyser.fftSize);

      // Musik durch den Graph leiten (für die Aufnahme) und den Pegel über
      // einen Gain-Node regeln.
      const audioEl = audioRef.current;
      if (audioEl) {
        try {
          if (!elementSourceRef.current) {
            elementSourceRef.current = ctx.createMediaElementSource(audioEl);
          }
          let musicGain = musicGainRef.current;
          if (!musicGain) {
            musicGain = ctx.createGain();
            elementSourceRef.current.connect(musicGain);
            musicGain.connect(ctx.destination);
            musicGainRef.current = musicGain;
          }
          musicGain.connect(recDestRef.current);
          musicGain.gain.value = volume;
          audioEl.volume = 1;
        } catch {
          /* Routing nicht möglich – Wiedergabe läuft dann ohne Aufnahme */
        }
      }

      const n = song.notes.length;
      noteScoreRef.current = new Float32Array(n);
      hitCountRef.current = 0;
      goldenHitRef.current = 0;
      streakRef.current = 0;
      maxStreakRef.current = 0;
      scoreRef.current = 0;
      goldenScoreRef.current = 0;
      phraseBonusRef.current = 0;
      phraseIdxRef.current = 0;
      noteIdxRef.current = 0;
      lastTimeRef.current = 0;
      lastDetectRef.current = 0;
      lastPitchRef.current = null;
      lastPushRef.current = 0;
      smoothMidiRef.current = null;
      steadyMidiRef.current = null;
      if (!stabilizerRef.current) stabilizerRef.current = new PitchStabilizer();
      stabilizerRef.current.reset();
      trailRef.current = [];
      particlesRef.current = [];
      burstRef.current = [];
      lastDrawMsRef.current = 0;

      const audio = audioRef.current;
      setPhase("running");
      setCurrentTime(0);
      setCurrentPitch(null);
      setHitCount(0);
      setGoldenHit(0);
      setStreak(0);
      setMaxStreak(0);
      setScorePoints(0);
      setCurrentLyric(-1);
      setFeedback("");
      setNewBest(false);
      setCountdown(3);
      setPaused(false);
      if (recUrlRef.current) {
        URL.revokeObjectURL(recUrlRef.current);
        recUrlRef.current = null;
      }
      setRecordingUrl(null);
      setBreakdown({ notes: 0, phrase: 0, golden: 0, rank: "" });
      setCanSubmit(false);
      setNameInput(loadPlayers()[0]?.name || "");
      if (videoRef.current) {
        try {
          videoRef.current.currentTime = 0;
        } catch {
          /* Video noch nicht geladen */
        }
      }

      // Bildschirm wach halten (Tablet/Handy schläft sonst mitten im Song).
      try {
        const nav = navigator as Navigator & {
          wakeLock?: { request(type: "screen"): Promise<{ release(): Promise<void> }> };
        };
        wakeLockRef.current = (await nav.wakeLock?.request("screen")) ?? null;
      } catch {
        /* Wake Lock nicht verfügbar */
      }

      // Countdown 3-2-1; die Wiedergabe startet erst nach dem letzten Tick.
      const timers: number[] = [];
      [2, 1].forEach((n, i) => {
        timers.push(
          window.setTimeout(() => setCountdown(n), COUNTDOWN_STEP_MS * (i + 1))
        );
      });
      timers.push(
        window.setTimeout(() => {
          setCountdown(0);
          lastTimeRef.current = 0;
          const a = audioRef.current;
          if (a) {
            try {
              a.currentTime = 0;
            } catch {
              /* Metadata noch nicht geladen – play() startet dann von vorn */
            }
            void a.play().catch(() => {});
          }
          // Aufnahme starten (Mikro + Musik gemischt)
          try {
            const recDest = recDestRef.current;
            if (typeof MediaRecorder !== "undefined" && recDest) {
              const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
              const mime = candidates.find((m) => MediaRecorder.isTypeSupported(m)) || "";
              recChunksRef.current = [];
              recDiscardRef.current = false;
              recExtRef.current = mime.includes("mp4") ? "m4a" : "webm";
              const rec = new MediaRecorder(
                recDest.stream,
                mime ? { mimeType: mime } : undefined
              );
              rec.ondataavailable = (e) => {
                if (e.data && e.data.size > 0) recChunksRef.current.push(e.data);
              };
              rec.onstop = () => {
                const chunks = recChunksRef.current;
                recChunksRef.current = [];
                if (recDiscardRef.current || chunks.length === 0) return;
                const blob = new Blob(chunks, { type: mime || "audio/webm" });
                if (recUrlRef.current) URL.revokeObjectURL(recUrlRef.current);
                const url = URL.createObjectURL(blob);
                recUrlRef.current = url;
                setRecordingUrl(url);
              };
              rec.start(1000);
              mediaRecorderRef.current = rec;
            }
          } catch {
            /* Aufnahme nicht verfügbar – Wiedergabe bleibt normal */
          }
        }, COUNTDOWN_STEP_MS * 3)
      );
      countdownTimersRef.current = timers;
    } catch {
      setError("Mikrofon-Zugriff fehlgeschlagen. Bitte erlaube den Zugriff und starte erneut.");
    }
  }, [monitor, monitorVolume, song.notes.length, volume, micId, refreshAudioInputs]);

  // Laufende Ressourcen (Mikrofon, rAF, Aufnahme, Wiedergabe) freigeben.
  // Der AudioContext bleibt für einen Neustart bestehen (siehe start()).
  const stop = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    countdownTimersRef.current.forEach((id) => window.clearTimeout(id));
    countdownTimersRef.current = [];
    wakeLockRef.current?.release().catch(() => {});
    wakeLockRef.current = null;
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== "inactive") {
      try {
        rec.stop();
      } catch {
        /* ignore */
      }
    }
    mediaRecorderRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    micSourceRef.current?.disconnect();
    micSourceRef.current = null;
    analyserRef.current = null;
    monitorGainRef.current = null;
    audioRef.current?.pause();
    videoRef.current?.pause();
  }, []);

  // Zeilenbonus genau wie UltraStar Deluxe (UScreenSingController.OnSentenceEnd):
  //   LineBonus      = 1000 / Anzahl Zeilen
  //   MaxLineScore   = 9000 · Line.ScoreValue / Song.ScoreValue
  //   LinePerfection = clamp(LineScore / (MaxLineScore − 2), 0, 1)
  //   ScoreLine     += LineBonus · LinePerfection
  // Popup am Zeilenende: Rating = round(LinePerfection · 8) → POPUP_LABELS.
  const settlePhrases = useCallback(
    (until: number) => {
      let pi = phraseIdxRef.current;
      const lineBonus = MAX_SONG_LINE_BONUS / Math.max(1, phrases.length);
      while (pi < phrases.length && phrases[pi].end <= until) {
        const ph = phrases[pi];
        let lineWeight = 0;
        let lineScore = 0;
        for (const ni of ph.noteIdxs) {
          lineWeight += noteWeights[ni] ?? 0;
          lineScore += (notePoints[ni] ?? 0) * (noteScoreRef.current[ni] ?? 0);
        }
        const maxLineScore = MAX_NOTE_SCORE * (lineWeight / totalNoteWeight);
        const perfection =
          maxLineScore <= 2
            ? 1
            : Math.max(0, Math.min(1, lineScore / (maxLineScore - 2)));
        phraseBonusRef.current += lineBonus * perfection;
        const pop = POPUP_LABELS[Math.max(0, Math.min(8, Math.round(perfection * 8)))];
        setFeedback(pop.label);
        setFeedbackTone(pop.tone);
        window.clearTimeout(popupTimerRef.current);
        popupTimerRef.current = window.setTimeout(() => setFeedback(""), 1400);
        pi++;
      }
      phraseIdxRef.current = pi;
    },
    [phrases, noteWeights, notePoints, totalNoteWeight]
  );

  // Songende: Mikrofon/Monitoring sofort aus, sonst bleibt die Stimme live hörbar.
  const finish = useCallback(() => {
    stop();
    setFeedback("");
    setCountdown(0);
    setPaused(false);
    // Letzte Phrase endet mit dem Song — hier nachziehen.
    settlePhrases(Number.POSITIVE_INFINITY);
    const score = Math.max(
      0,
      Math.min(
        MAX_SONG_SCORE,
        Math.round(scoreRef.current + goldenScoreRef.current + phraseBonusRef.current)
      )
    );
    setBreakdown({
      notes: Math.round(scoreRef.current),
      phrase: Math.round(phraseBonusRef.current),
      golden: Math.round(goldenScoreRef.current),
      rank: rankFor(Math.round(score / 100)),
    });
    if (score > readBest(song.id, difficulty)) {
      writeStorage(bestKey(song.id, difficulty), String(score));
      setBest(score);
      setNewBest(true);
    }
    // Aktuellen Punktestand auch in den State ziehen, damit Anzeige und
    // Bestenliste denselben Wert sehen.
    setScorePoints(score);
    const hs = readHighscores(song.id, difficulty);
    setHighscores(hs);
    setCanSubmit(score > 0 && (hs.length < 10 || score > hs[hs.length - 1].score));
    setPhase((p) => (p === "running" ? "done" : p));
  }, [stop, song, difficulty, settlePhrases]);

  // Ergebnis in die Top-10-Liste eintragen (Name aus dem Eingabefeld).
  const submitHighscore = useCallback(() => {
    const name = nameInput.trim().slice(0, 24) || "Gast";
    const score = Math.min(MAX_SONG_SCORE, Math.round(scorePoints));
    const next = [...readHighscores(song.id, difficulty), { name, score, date: new Date().toISOString() }]
      .sort((a, b) => b.score - a.score)
      .slice(0, 10);
    writeStorage(hsKey(song.id, difficulty), JSON.stringify(next));
    setHighscores(next);
    setCanSubmit(false);
    setNameInput("");
  }, [nameInput, song, difficulty]);

  // Pause/Weiter: hält nur die Wiedergabe an — die Uhr steht, dadurch werden
  // keine Treffer-Zeiten akkumuliert.
  const togglePause = useCallback(() => {
    const a = audioRef.current;
    if (!a) return;
    if (paused) {
      void a.play().catch(() => {});
      setPaused(false);
    } else {
      a.pause();
      setPaused(true);
    }
  }, [paused]);

  const abort = useCallback(() => {
    recDiscardRef.current = true;
    stop();
    setPaused(false);
    setFeedback("");
    setPhase("idle");
    setCurrentTime(0);
    setCurrentPitch(null);
    setHitCount(0);
    setGoldenHit(0);
    setScorePoints(0);
    setCurrentLyric(-1);
  }, [stop]);

  // Neustart aus dem Pause-Menü: alles stoppen und frisch starten.
  const restart = useCallback(() => {
    recDiscardRef.current = true;
    stop();
    setPaused(false);
    setFeedback("");
    setCurrentPitch(null);
    setHitCount(0);
    setGoldenHit(0);
    setScorePoints(0);
    setCurrentLyric(-1);
    setCurrentTime(0);
    window.setTimeout(() => {
      void start();
    }, 120);
  }, [start, stop]);

  // Vollbild für den Player-Bereich (Desktop F, mobil Button in der ZEIT-Leiste).
  const toggleFullscreen = useCallback(() => {
    try {
      if (document.fullscreenElement) {
        void document.exitFullscreen().catch(() => {});
      } else {
        void playerRef.current?.requestFullscreen?.().catch(() => {});
      }
    } catch {
      /* Vollbild nicht verfügbar (z. B. iOS Safari) */
    }
  }, []);

  // Tastatur: Leertaste = Pause/Weiter, F = Vollbild, Esc = abbrechen.
  useEffect(() => {
    if (phase !== "running") return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      if (e.code === "Space") {
        e.preventDefault();
        if (countdown === 0) togglePause();
      } else if (e.key === "Escape") {
        abort();
      } else if (e.key === "f" || e.key === "F") {
        toggleFullscreen();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, countdown, togglePause, abort, toggleFullscreen]);

  const drawCanvas = useCallback(
    (t: number, pitch: number | null, tEval: number) => {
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
      const nowX = padL + plotW * 0.2;
      // Vorausschau: breite Screens zeigen mehr Sekunden, das Handy enger,
      // damit die Noten groß bleiben.
      const lookahead = W > 900 ? 10 : W > 640 ? 9 : 7;
      const pxPerSec = plotW / lookahead;
      const y = (midi: number) => padT + ((midiMax - midi) / (midiMax - midiMin)) * plotH;

      c.clearRect(0, 0, W, H);

      // Tonleiter-Linien (jede Halbtonstufe, C betont) und Taktstriche (Sekunden, 4er betont)
      if (showLines) {
        c.lineWidth = 1;
        for (let m = Math.ceil(midiMin); m <= Math.floor(midiMax); m++) {
          const gy = Math.round(y(m)) + 0.5;
          c.strokeStyle = m % 12 === 0 ? "rgba(30,41,59,0.18)" : "rgba(30,41,59,0.07)";
          c.beginPath();
          c.moveTo(padL, gy);
          c.lineTo(W - padR, gy);
          c.stroke();
        }
        for (let s = Math.floor(t - 1); s <= Math.ceil(t + lookahead); s++) {
          const gx = Math.round(nowX + (s - t) * pxPerSec) + 0.5;
          if (gx < padL || gx > W - padR) continue;
          c.strokeStyle = s % 4 === 0 ? "rgba(30,41,59,0.16)" : "rgba(30,41,59,0.06)";
          c.beginPath();
          c.moveTo(gx, padT);
          c.lineTo(gx, padT + plotH);
          c.stroke();
        }
      }

      song.notes.forEach((note, i) => {
        const x1 = nowX + (note.start - t) * pxPerSec;
        const x2 = nowX + (note.start + note.duration - t) * pxPerSec;
        if (x2 < padL || x1 > W - padR) return;
        // Wie im Original: je schwerer, desto dünner der Balken (Trefferfenster).
        const halfH = DIFFICULTIES[difficulty].halfH;
        const y1 = y(note.midi + halfH);
        const y2 = y(note.midi - halfH);
        const hit = (noteScoreRef.current[i] ?? 0) >= HIT_THRESHOLD;
        const done = tEval > note.start + note.duration;
        if (hit) c.fillStyle = "#22c55e";
        else if (done) c.fillStyle = "#ef4444";
        else if (note.golden) c.fillStyle = "#f59e0b";
        else c.fillStyle = "#3b82f6";
        // Goldene Noten leuchten (pulsierender Glow).
        if (note.golden && !done) {
          c.shadowColor = "rgba(251,191,36,0.95)";
          c.shadowBlur = 10 + 8 * Math.sin(t * 7 + i);
        }
        c.globalAlpha = done && !hit ? 0.5 : 1;
        const r = Math.min(8, (y2 - y1) / 2, (x2 - x1) / 2);
        c.beginPath();
        const rr = Math.max(0, Math.min(r, (x2 - x1) / 2, (y2 - y1) / 2));
        c.moveTo(x1 + rr, y1);
        c.arcTo(x2, y1, x2, y2, rr);
        c.arcTo(x2, y2, x1, y2, rr);
        c.arcTo(x1, y2, x1, y1, rr);
        c.arcTo(x1, y1, x2, y1, rr);
        c.closePath();
        c.fill();
        c.shadowBlur = 0;
        // Fortschritt: Balken füllt sich von links, während man singt.
        const frac = noteScoreRef.current[i] ?? 0;
        if (frac > 0 && frac < 1 && tEval >= note.start) {
          const wFill = Math.max(0, Math.min(x2 - x1 - 2, (x2 - x1) * frac));
          c.fillStyle = "#86efac";
          c.globalAlpha = 0.85;
          c.fillRect(x1 + 1, y1 + 2, wFill, Math.max(0, y2 - y1 - 4));
        }
        c.globalAlpha = 1;
        // Silben-Text + springender Punkt über der aktuellen Silbe (nur mittel + leicht)
        if (difficulty !== "hard" && note.text) {
          c.fillStyle = "#1e293b";
          c.font = "bold 12px sans-serif";
          c.textAlign = "left";
          c.fillText(note.text, x1 + 2, y1 - 5);
          if (tEval >= note.start && tEval <= note.start + note.duration) {
            const tw = c.measureText(note.text).width;
            c.fillStyle = "#dc2626";
            c.beginPath();
            c.arc(x1 + 2 + tw / 2, y1 - 13, 4, 0, Math.PI * 2);
            c.fill();
          }
        }
      });

      c.strokeStyle = "#fbbf24";
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(nowX, padT);
      c.lineTo(nowX, padT + plotH);
      c.stroke();

      // Bei Mikrofon-Versatz sitzt der Punkt um genau diesen Versatz neben der
      // Cursor-Linie — auf den Noten, die gerade bewertet werden.
      const dotX = nowX + (tEval - t) * pxPerSec;
      let activeNote: (typeof song.notes)[number] | null = null;
      for (let i = 0; i < song.notes.length; i++) {
        const n = song.notes[i];
        if (n.start > tEval) break;
        if (tEval <= n.start + n.duration) {
          activeNote = n;
          break;
        }
      }

      let curMidi: number | null = null;
      let curColor = "#1d4ed8";
      const steady = steadyMidiRef.current;
      if (steady !== null) {
        // Median/Oktavfilter steckt im PitchStabilizer; hier nur nachglätten.
        const prevSmooth = smoothMidiRef.current;
        const m = prevSmooth === null ? steady : prevSmooth * 0.5 + steady * 0.5;
        smoothMidiRef.current = m;
        curMidi = m;
        if (activeNote) {
          // USDX: Halbton-gerundet, Oktave automatisch, Treffer = Range.
          const diff = Math.abs(foldTone(Math.round(steady), activeNote.midi) - activeNote.midi);
          const dNow = DIFFICULTIES[difficulty];
          curColor =
            diff <= dNow.range
              ? "#16a34a"
              : diff <= dNow.range + 2
                ? "#eab308"
                : "#dc2626";
        }
        // Verlauf der letzten ~1,6 s sammeln
        const trail = trailRef.current;
        trail.push({ t, midi: m, color: curColor });
        while (trail.length && trail[0].t < t - 1.6) trail.shift();
      } else {
        smoothMidiRef.current = null;
        trailRef.current.length = 0;
      }

      // Verlauf als Linie (ältere Abschnitte blasser) — zeigt, wohin die Stimme lief.
      const trail = trailRef.current;
      if (trail.length > 1) {
        c.lineWidth = 4;
        c.lineCap = "round";
        for (let i = 1; i < trail.length; i++) {
          const a = trail[i - 1];
          const b = trail[i];
          if (Math.abs(b.t - a.t) > 0.4) continue; // Sprünge nicht verbinden
          const age = Math.max(0, (t - b.t) / 1.6);
          c.globalAlpha = 0.9 * (1 - age * 0.8);
          c.strokeStyle = b.color;
          c.beginPath();
          c.moveTo(nowX + (a.t - t) * pxPerSec, y(a.midi));
          c.lineTo(nowX + (b.t - t) * pxPerSec, y(b.midi));
          c.stroke();
        }
        c.globalAlpha = 1;
        c.lineCap = "butt";
      }

      if (curMidi !== null && curMidi >= midiMin && curMidi <= midiMax) {
        const py = y(curMidi);
        // Abstand zur Zielnote: gestrichelte Linie in der Trefferfarbe
        if (activeNote) {
          const ny = y(activeNote.midi);
          if (Math.abs(py - ny) > 1) {
            c.save();
            c.setLineDash([4, 4]);
            c.strokeStyle = curColor;
            c.lineWidth = 2;
            c.beginPath();
            c.moveTo(dotX, ny);
            c.lineTo(dotX, py);
            c.stroke();
            c.restore();
          }
        }
        // Punkt mit weißem Ring
        c.beginPath();
        c.arc(dotX, py, 10, 0, Math.PI * 2);
        c.fillStyle = "rgba(255,255,255,0.9)";
        c.fill();
        c.beginPath();
        c.arc(dotX, py, 7, 0, Math.PI * 2);
        c.fillStyle = curColor;
        c.fill();
        // Notenname als kleines Label mit hellem Hintergrund
        const label = midiToNoteName(curMidi);
        c.font = "bold 11px sans-serif";
        const tw = c.measureText(label).width;
        const lx = Math.min(dotX + 14, W - padR - tw - 10);
        const ly = Math.max(padT + 6, Math.min(py - 8, padT + plotH - 20));
        c.fillStyle = "rgba(255,255,255,0.85)";
        if (typeof c.roundRect === "function") {
          c.beginPath();
          c.roundRect(lx - 3, ly - 2, tw + 8, 16, 4);
          c.fill();
        } else {
          c.fillRect(lx - 3, ly - 2, tw + 8, 16);
        }
        c.fillStyle = "#1f2937";
        c.fillText(label, lx + 1, ly + 10);
      }

      // Funken: kurze Partikelwolken für Perfekt-Noten (golden = mehr Funken).
      const nowMs = performance.now();
      const pdt = Math.min(0.05, Math.max(0.001, (nowMs - lastDrawMsRef.current) / 1000));
      lastDrawMsRef.current = nowMs;
      const parts = particlesRef.current;
      if (burstRef.current.length) {
        for (const b of burstRef.current) {
          const count = b.golden ? 30 : b.perfect ? 16 : 8;
          for (let k = 0; k < count; k++) {
            const ang = Math.random() * Math.PI * 2;
            const sp = 60 + Math.random() * 140;
            parts.push({
              x: nowX,
              y: y(b.midi),
              vx: Math.cos(ang) * sp * 0.7 + 40,
              vy: Math.sin(ang) * sp - 50,
              life: 0.75 + Math.random() * 0.45,
              max: 1.2,
              color: b.golden
                ? Math.random() < 0.5
                  ? "#fbbf24"
                  : "#fef08a"
                : Math.random() < 0.5
                  ? "#86efac"
                  : "#ffffff",
              size: 1.8 + Math.random() * 2.2,
            });
          }
        }
        burstRef.current = [];
      }
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.life -= pdt;
        if (p.life <= 0) {
          parts.splice(i, 1);
          continue;
        }
        p.vy += 240 * pdt;
        p.x += p.vx * pdt;
        p.y += p.vy * pdt;
        c.globalAlpha = Math.max(0, Math.min(1, p.life / p.max));
        c.fillStyle = p.color;
        c.beginPath();
        c.arc(p.x, p.y, p.size * 1.6, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = "#ffffff";
        c.beginPath();
        c.arc(p.x, p.y, Math.max(0.8, p.size * 0.6), 0, Math.PI * 2);
        c.fill();
      }
      c.globalAlpha = 1;
      // Kleiner Haken für Tests: Anzahl aktiver Funken am Canvas.
      if (canvasRef.current) {
        const nParts = String(parts.length);
        if (canvasRef.current.dataset.parts !== nParts) canvasRef.current.dataset.parts = nParts;
      }
    },
    [song, midiMin, midiMax, difficulty, showLines]
  );

  const tick = useCallback(() => {
    const audio = audioRef.current;
    const analyser = analyserRef.current;
    const ctx = audioCtxRef.current;
    if (!audio || !analyser || !ctx) {
      // Refs noch nicht gesetzt (erster Render nach Phase-Wechsel): Schleife
      // weiterplanen statt sterben zu lassen — sonst bleibt der Player für
      // immer stumm, weil tick nie wieder aufgerufen wird.
      rafRef.current = requestAnimationFrame(tick);
      return;
    }
    const t = audio.currentTime;
    const offsetSec = offsetRef.current / 1000;
    // Bewertungszeit: um den Mikrofon-Versatz zurückversetzt (Latenz-Ausgleich).
    const tEval = t - offsetSec;

    // Video an die Songposition koppeln (wie im Original): pausiert mit,
    // und korrigiert den Versatz, sobald er über 0,35 s liegt.
    const vid = videoRef.current;
    if (vid) {
      if (audio.paused) {
        if (!vid.paused) vid.pause();
      } else {
        if (vid.paused) void vid.play().catch(() => {});
        if (Math.abs(vid.currentTime - t) > 0.35) {
          try {
            vid.currentTime = t;
          } catch {
            /* Video noch nicht bereit */
          }
        }
      }
    }

    // Zeit seit dem letzten Frame (für die Treffer-Akkumulation).
    let dt = t - lastTimeRef.current;
    lastTimeRef.current = t;
    if (!(dt > 0) || dt > 0.15) dt = 0; // Sprünge / Tab-Wechsel ignorieren

    // Tonhöhe mit max. ~30 Hz neu berechnen, dazwischen den letzten Wert halten.
    const nowMs = performance.now();
    if (nowMs - lastDetectRef.current >= DETECT_INTERVAL_MS) {
      lastDetectRef.current = nowMs;
      let buf = bufRef.current;
      if (!buf || buf.length !== analyser.fftSize) {
        buf = new Float32Array(analyser.fftSize);
        bufRef.current = buf;
      }
      analyser.getFloatTimeDomainData(buf);
      // Nur die jüngsten 1536 Samples (~35 ms) auswerten statt 2048 (~46 ms):
      // halbiert die Latenz bei Tonwechseln — wichtig für kurze Noten wie in
      // „Hamma!" (Median-Dauer 88 ms). Bei 70 Hz sind 1536 Samples ~2,4 Perioden.
      const win = Math.min(buf.length, 1536);
      const f = detectPitch(buf.subarray(buf.length - win), ctx.sampleRate, 0.008, 0.35);
      lastPitchRef.current = f;
      if (stabilizerRef.current) {
        steadyMidiRef.current = stabilizerRef.current.push(f === null ? null : freqToMidi(f));
      }
    }
    const pitch = lastPitchRef.current;
    const steady = steadyMidiRef.current;
    const rawMidi = pitch !== null ? freqToMidi(pitch) : null;

    // Aktive Note über einen Zeiger finden (Noten sind nach Start sortiert).
    const notes = song.notes;
    let idx = noteIdxRef.current;
    while (idx < notes.length && notes[idx].start + notes[idx].duration < tEval) {
      // Abgelaufene Note: Serie („Perfekt“-Kette) fortschreiben.
      const sEnd = noteScoreRef.current[idx] ?? 0;
      if (sEnd >= HIT_THRESHOLD) {
        if (sEnd >= 0.9) {
          streakRef.current += 1;
          if (streakRef.current > maxStreakRef.current) maxStreakRef.current = streakRef.current;
        }
        // Funken für jede getroffene Note (mehr bei „Perfekt"/golden).
        burstRef.current.push({ midi: notes[idx].midi, golden: !!notes[idx].golden, perfect: sEnd >= 0.9 });
      } else {
        streakRef.current = 0;
      }
      idx++;
    }
    noteIdxRef.current = idx;
    const active =
      idx < notes.length &&
      tEval >= notes[idx].start &&
      tEval <= notes[idx].start + notes[idx].duration
        ? idx
        : -1;

    // USDX-Wertung: erkannte Tonhöhe auf ganze Halbtöne gerundet, automatisch in
    // die Oktave der Note geholt; Treffer wenn |tone − note.midi| ≤ Range
    // (Leicht 2, Mittel 1, Schwer 0 Halbtöne). Jeder getroffene Zeitanteil der
    // Note bringt anteilig ihre Punkte (entspricht Beat-für-Beat bei USDX);
    // goldene Noten zählen doppelt (ScoreFactor 2).
    if (active >= 0 && dt > 0 && (steady !== null || rawMidi !== null)) {
      const note = notes[active];
      const dur = Math.max(note.duration, 0.05);
      const range = DIFFICULTIES[difficulty].range;
      let toneNow: number | null = steady !== null ? foldTone(Math.round(steady), note.midi) : null;
      // Rohmessung zusätzlich werten: der Median-Stabilisator braucht 1–2 neue
      // Messungen, bis er einem Tonwechsel folgt (40–60 ms) — bei 88-ms-Noten
      // wie in „Hamma!" ist die Note dann schon fast vorbei. Trifft die rohe
      // Messung die Zielnote, zählt sie sofort.
      if (rawMidi !== null) {
        const rt = foldTone(Math.round(rawMidi), note.midi);
        if (
          Math.abs(rt - note.midi) <= range &&
          (toneNow === null || Math.abs(rt - note.midi) < Math.abs(toneNow - note.midi))
        ) {
          toneNow = rt;
        }
      }
      if (toneNow !== null && Math.abs(toneNow - note.midi) <= range) {
        const prev = noteScoreRef.current[active];
        if (prev < 1) {
          const add = Math.min(1 - prev, dt / dur);
          const s = prev + add;
          noteScoreRef.current[active] = s;
          const pts = (notePoints[active] ?? 0) * add;
          if (note.golden) goldenScoreRef.current += pts;
          else scoreRef.current += pts;
          if (prev < HIT_THRESHOLD && s >= HIT_THRESHOLD) {
            hitCountRef.current += 1;
            if (note.golden) goldenHitRef.current += 1;
          }
        }
      }
    }

    settlePhrases(tEval);

    let line = -1;
    for (let i = 0; i < song.lyrics.length; i++) {
      if (t >= song.lyrics[i].start) line = i;
    }

    // React-State nur ~10×/s aktualisieren (vorher 6 setStates pro Frame).
    if (nowMs - lastPushRef.current >= PUSH_INTERVAL_MS) {
      lastPushRef.current = nowMs;
      setCurrentTime(t);
      setCurrentPitch(steady !== null ? midiToFreq(steady) : null);
      setCurrentLyric(line);
      setSyllScores(
        line >= 0 && lineNotes[line] ? lineNotes[line].map((ni) => noteScoreRef.current[ni] ?? 0) : []
      );
      setHitCount(hitCountRef.current);
      setGoldenHit(goldenHitRef.current);
      setStreak(streakRef.current);
      setMaxStreak(maxStreakRef.current);
      setScorePoints(
        Math.round(scoreRef.current + goldenScoreRef.current + phraseBonusRef.current)
      );
    }

    drawCanvas(t, pitch, tEval);

    if (duration > 0 && t >= duration) {
      finish();
      return;
    }
    rafRef.current = requestAnimationFrame(tick);
  }, [song, duration, drawCanvas, difficulty, finish, settlePhrases, lineNotes, notePoints]);

  useEffect(() => {
    if (phase === "running") rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [phase, tick]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const w = parent.clientWidth;
      const dpr = window.devicePixelRatio || 1;
      // Flacher auf dem Handy, mittlere Höhe auf Tablets, hoch auf dem Desktop.
      let h = w < 640 ? 300 : w < 900 ? 460 : 620;
      // Im Vollbild UND im Fokus-Modus (Shell fuellt den ganzen Viewport) den
      // Highway über die ganze freie Höhe ziehen: die Zeile .karaoke-highway ist
      // dort flex-1, ihr clientHeight ist die verfügbare Höhe — Padding abziehen.
      const fill =
        !!document.fullscreenElement ||
        !!playerRef.current?.classList.contains("karaoke-shell--fill");
      if (fill) {
        const row = parent.closest(".karaoke-highway") as HTMLElement | null;
        if (row) {
          const cs = window.getComputedStyle(row);
          const avail =
            row.clientHeight -
            parseFloat(cs.paddingTop || "0") -
            parseFloat(cs.paddingBottom || "0");
          if (avail > 200) h = Math.round(avail);
        }
      }
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = "100%";
      canvas.style.height = `${h}px`;
    };
    resize();
    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);
    // Beim Wechsel ins/vom Vollbild erst nach dem Layout neu messen.
    const onFullscreen = () => {
      resize();
      requestAnimationFrame(resize);
    };
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => {
      ro.disconnect();
      document.removeEventListener("fullscreenchange", onFullscreen);
    };
  }, [phase]);

  useEffect(
    () => () => {
      stop();
      audioCtxRef.current?.close().catch(() => {});
      audioCtxRef.current = null;
      elementSourceRef.current = null;
      musicGainRef.current = null;
      recDestRef.current = null;
      if (recUrlRef.current) URL.revokeObjectURL(recUrlRef.current);
      recUrlRef.current = null;
    },
    [stop]
  );

  useEffect(() => {
    if (musicGainRef.current) {
      // Musik läuft über den Gain-Node im Graph (Aufnahme-Pfad).
      musicGainRef.current.gain.value = volume;
      if (audioRef.current) audioRef.current.volume = 1;
    } else if (audioRef.current) {
      audioRef.current.volume = volume;
    }
  }, [volume]);

  useEffect(() => {
    if (monitorGainRef.current) {
      monitorGainRef.current.gain.value = monitor ? monitorVolume : 0;
    }
  }, [monitor, monitorVolume]);

  // Ref spiegeln, damit tick() ohne Re-Creation den aktuellen Versatz liest.
  useEffect(() => {
    offsetRef.current = offsetMs;
  }, [offsetMs]);

  const changeOffset = (v: number) => {
    const clamped = Math.max(-MAX_OFFSET_MS, Math.min(MAX_OFFSET_MS, v));
    setOffsetMs(clamped);
    offsetRef.current = clamped;
    try {
      window.localStorage.setItem(OFFSET_KEY, String(clamped));
    } catch {
      /* ignore */
    }
  };

  const chooseDifficulty = (d: Difficulty) => {
    setDifficulty(d);
    prefSet(PREF_KEYS.difficulty, d);
    setBest(readBest(song.id, d));
    setHighscores(readHighscores(song.id, d));
  };

  if (!hasNotes) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-gray-900 sm:text-3xl">{song.title}</h1>
        <p className="text-gray-500">{song.artist}</p>
        <p className="mt-6 text-gray-600">
          Für diesen Song sind keine Noten hinterlegt — er kann nicht bewertet werden.
        </p>
        <Link
          href="/"
          className="mt-6 inline-block rounded-full border border-gray-200 px-6 py-2.5 font-semibold text-gray-700 transition hover:bg-gray-50"
        >
          ← Zurück
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-3 pb-6 sm:px-4">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 sm:text-3xl">{song.title}</h1>
          <p className="text-gray-500">{song.artist}</p>
        </div>
        <div className="flex items-center gap-4">
          <a href="/settings" className="text-sm text-gray-500 transition hover:text-brand">
            ⚙️ Einstellungen
          </a>
          <Link href="/" className="text-sm text-gray-500 transition hover:text-brand">
            ← Zurück
          </Link>
        </div>
      </div>

      {/* Lautstärke */}
      <div className="mb-4 flex items-center gap-3 rounded-xl border border-gray-100 bg-white p-3 shadow-sm">
        <span className="text-lg">🔊</span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={volume}
          onChange={(e) => setVolume(Number(e.target.value))}
          className="flex-1 accent-brand"
        />
        <span className="w-10 text-right text-sm font-semibold text-gray-600">
          {Math.round(volume * 100)}%
        </span>
      </div>

      <audio
        ref={audioRef}
        src={instrumental && song.instrumentalUrl ? song.instrumentalUrl : song.audio}
        // CORS-Modus erzwingen: nur so ist das Element „CORS-clean“ und darf
        // über MediaElementAudioSourceNode in den AudioContext (sonst bleibt
        // die Musik stumm, während das Mikrofon weiterläuft).
        crossOrigin="anonymous"
        preload="auto"
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        onEnded={finish}
      />

      {phase === "idle" && (
        <div className="flex min-h-[420px] flex-col items-center justify-center rounded-2xl border border-gray-100 p-6 text-center">
          {error && <p className="mb-3 text-red-500">{error}</p>}
          <p className="mb-4 text-gray-600">
            Erlaube den Mikrofon-Zugriff und singe die Noten. Die App erkennt deine Tonhöhe und zählt Punkte.
          </p>

          <div className="mb-5 flex flex-col items-center gap-2">
            <span className="text-sm font-semibold text-gray-500">Schwierigkeit</span>
            <div className="flex gap-2">
              {(Object.keys(DIFFICULTIES) as Difficulty[]).map((d) => (
                <button
                  key={d}
                  onClick={() => chooseDifficulty(d)}
                  className={`rounded-full px-5 py-2.5 text-sm font-semibold transition ${
                    difficulty === d
                      ? "bg-brand text-white shadow"
                      : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                  }`}
                >
                  {DIFFICULTIES[d].label}
                </button>
              ))}
            </div>
          </div>

          {audioInputs.length > 0 && (
            <div className="mb-5 flex flex-col items-center gap-2">
              <label htmlFor="mic-select" className="text-sm font-semibold text-gray-500">
                Mikrofon
              </label>
              <select
                id="mic-select"
                value={micId}
                onChange={(e) => chooseMic(e.target.value)}
                className="max-w-xs rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 shadow-sm"
              >
                <option value="">Standard-Mikrofon</option>
                {audioInputs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {song.instrumentalUrl ? (
            <div className="mb-5 flex flex-col items-center gap-2">
              <span className="text-sm font-semibold text-gray-500">Begleitung</span>
              <div className="flex gap-2">
                <button
                  onClick={() => setInstrumental(false)}
                  className={`rounded-full px-5 py-2.5 text-sm font-semibold transition ${
                    !instrumental
                      ? "bg-brand text-white shadow"
                      : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                  }`}
                >
                  🎤 Mit Stimme
                </button>
                <button
                  onClick={() => setInstrumental(true)}
                  className={`rounded-full px-5 py-2.5 text-sm font-semibold transition ${
                    instrumental
                      ? "bg-brand text-white shadow"
                      : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                  }`}
                >
                  🎵 Instrumental
                </button>
              </div>
            </div>
          ) : (
            <p className="mb-5 text-center text-sm text-gray-400">
              Für diesen Song gibt es keine Instrumental-Version — es läuft die Originalaufnahme.
            </p>
          )}

          <div className="mb-5 flex flex-col items-center gap-2">
            <label className="flex items-center gap-2 text-sm font-semibold text-gray-500">
              <input
                type="checkbox"
                checked={monitor}
                onChange={(e) => setMonitor(e.target.checked)}
                className="h-4 w-4 accent-brand"
              />
              Eigene Stimme wiedergeben (Monitoring)
            </label>
            {monitor && (
              <div className="flex items-center gap-2">
                <span className="text-sm">🎙️</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={monitorVolume}
                  onChange={(e) => setMonitorVolume(Number(e.target.value))}
                  className="w-40 accent-brand"
                />
                <span className="w-9 text-right text-sm text-gray-500">
                  {Math.round(monitorVolume * 100)}%
                </span>
              </div>
            )}
          </div>

          <div className="mb-5 flex flex-col items-center gap-1">
            <span className="text-sm font-semibold text-gray-500">
              Mikrofon-Versatz: {offsetMs > 0 ? "+" : ""}
              {offsetMs} ms
            </span>
            <input
              type="range"
              min={-MAX_OFFSET_MS}
              max={MAX_OFFSET_MS}
              step={10}
              value={offsetMs}
              onChange={(e) => changeOffset(Number(e.target.value))}
              className="w-full max-w-xs accent-brand"
            />
            <span className="max-w-sm text-xs text-gray-400">
              Wie viel später dein Mikrofon ankommt als die Musik (z. B. 60 ms bei
              Bluetooth). Positiv = deine Stimme wird später bewertet.
            </span>
          </div>

          <div className="mb-5 flex flex-col items-center gap-1">
            <p className="max-w-sm text-center text-xs text-gray-400">
              Wie bei UltraStar singt auch die Oktave darunter/darüber mit (Stimmlage egal).
            </p>
            <div className="mt-1 flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
              <label className="flex items-center gap-2 text-sm font-semibold text-gray-500">
                <input
                  type="checkbox"
                  checked={showLines}
                  onChange={(e) => {
                    const v = e.target.checked;
                    setShowLines(v);
                    writeStorage(LINES_KEY, v ? "1" : "0");
                  }}
                  className="h-4 w-4 accent-brand"
                />
                Notenlinien &amp; Taktstriche
              </label>
              <label className="flex items-center gap-2 text-sm font-semibold text-gray-500">
                <input
                  type="checkbox"
                  checked={bigText}
                  onChange={(e) => {
                    const v = e.target.checked;
                    setBigText(v);
                    writeStorage(BIGTEXT_KEY, v ? "1" : "0");
                  }}
                  className="h-4 w-4 accent-brand"
                />
                Großer Liedtext
              </label>
            </div>
            {best > 0 && (
              <span className="text-sm text-gray-500">
                🏆 Bestwert ({DIFFICULTIES[difficulty].label}):{" "}
                <span className="font-mono font-bold text-gray-700">
                  {String(best).padStart(5, "0")}
                </span>
              </span>
            )}
          </div>

          <button
            onClick={start}
            className="w-full max-w-xs rounded-full bg-brand px-6 py-3.5 font-semibold text-white transition hover:bg-brand-dark"
          >
            🎤 Mikrofon freigeben &amp; starten
          </button>
        </div>
      )}

      {(phase === "running" || phase === "done") && (
        <div
          ref={playerRef}
          className={`karaoke-shell relative touch-manipulation select-none overflow-hidden rounded-2xl border border-blue-200 ${phase === "running" ? "karaoke-shell--fill" : ""}`}
          style={{ background: "linear-gradient(180deg, #bfdbfe 0%, #93c5fd 55%, #60a5fa 100%)" }}
        >
          {song.videoUrl ? (
            <video
              ref={videoRef}
              src={song.videoUrl}
              muted
              loop
              playsInline
              preload="auto"
              className="absolute inset-0 h-full w-full object-cover opacity-70"
            />
          ) : song.coverUrl ? (
            // Kein Video: Cover als weichgezeichneter Hintergrund (wie USDX-Backdrop)
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={song.coverUrl}
              alt=""
              className="absolute inset-0 h-full w-full scale-110 object-cover opacity-25 blur-2xl"
            />
          ) : null}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundImage:
                "repeating-linear-gradient(0deg, transparent 0px, transparent 39px, rgba(255,255,255,0.25) 39px, rgba(255,255,255,0.25) 40px)",
            }}
          />
          {countdown > 0 && (
            <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-blue-950/30">
              <span className="text-8xl font-black text-white drop-shadow-lg">
                {countdown}
              </span>
            </div>
          )}
          {paused && phase === "running" && countdown === 0 && (
            <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
              <div className="w-full max-w-xs rounded-2xl bg-white p-6 text-center shadow-2xl">
                <p className="mb-1 text-xl font-bold text-gray-900">Pause</p>
                <p className="mb-5 text-sm text-gray-500">
                  {song.title} · {song.artist}
                </p>
                <div className="flex flex-col gap-2">
                  <button
                    onClick={togglePause}
                    className="w-full rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-dark"
                  >
                    ▶ Weiter
                  </button>
                  <button
                    onClick={restart}
                    className="w-full rounded-full bg-gray-100 px-5 py-2.5 text-sm font-semibold text-gray-700 transition hover:bg-gray-200"
                  >
                    ↻ Neustart
                  </button>
                  <button
                    onClick={abort}
                    className="w-full rounded-full bg-red-50 px-5 py-2.5 text-sm font-semibold text-red-600 transition hover:bg-red-100"
                  >
                    ⏹ Beenden
                  </button>
                </div>
                <p className="mt-4 text-xs text-gray-400">
                  Leertaste = Weiter · Esc = Beenden
                </p>
              </div>
            </div>
          )}
          <div className="karaoke-content relative">
            <div className="karaoke-highway flex flex-col gap-2 px-2 pb-3 pt-3 sm:flex-row sm:items-center sm:gap-3 sm:px-4 sm:pb-4 sm:pt-6">
              {/* Handy hochkant: Anzeige (Name, Punkte, Ton) kompakt über dem Highway,
                  damit der Highway die volle Breite bekommt. Ab sm rechts daneben. */}
              <div className="order-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 sm:order-2 sm:w-28 sm:shrink-0 sm:flex-col sm:flex-nowrap sm:justify-start sm:gap-2">
                <span
                  className="max-w-[55%] truncate rounded px-2 py-0.5 text-[11px] font-black tracking-widest text-white sm:max-w-full"
                  style={{ background: playerColor }}
                  title={playerName}
                >
                  P1 · {playerName}
                </span>
                <div
                  className="w-24 rounded-lg border-2 py-1 text-center shadow-md sm:w-full sm:py-2"
                  style={{ background: playerColor, borderColor: "rgba(0,0,0,0.35)" }}
                >
                  <span className="font-mono text-lg font-bold tracking-wider text-white sm:text-xl">
                    {String(finalScore).padStart(5, "0")}
                  </span>
                </div>
                <span className="text-xs text-blue-900/70">
                  Ton: {currentPitch !== null ? midiToNoteName(freqToMidi(currentPitch)) : "—"}
                </span>
                {streak >= 2 && (
                  <span
                    key={streak}
                    className="animate-[feedback-pop_180ms_ease-out] rounded-full bg-gradient-to-b from-orange-400 to-red-500 px-3 py-1 text-sm font-bold text-white shadow"
                  >
                    🔥 {streak}x
                  </span>
                )}
                {feedback && (
                  <span
                    key={feedback}
                    className={`animate-[feedback-pop_180ms_ease-out] rounded-full px-3 py-1 text-sm font-bold text-white shadow ${
                      feedbackTone === "perfect"
                        ? "bg-gradient-to-b from-green-400 to-green-600"
                        : feedbackTone === "good"
                        ? "bg-gradient-to-b from-blue-400 to-blue-600"
                        : feedbackTone === "ok"
                        ? "bg-gradient-to-b from-amber-400 to-amber-600"
                        : "bg-gradient-to-b from-red-400 to-red-600"
                    }`}
                  >
                    {feedback}
                  </span>
                )}
              </div>
              <div className="karaoke-canvas-col order-2 min-w-0 flex-1 sm:order-1">
                <canvas ref={canvasRef} width={1000} height={380} className="w-full" />
              </div>
            </div>

            <div className="bg-gradient-to-b from-blue-100 to-gray-200 px-3 py-2 text-center sm:px-4 sm:py-3">
              {currentLyric >= 0 &&
                (() => {
                  const idxs = lineNotes[currentLyric] ?? [];
                  const usable =
                    idxs.length > 0 && idxs.every((i) => (song.notes[i].text ?? "").trim().length > 0);
                  // Ohne Silben-Noten: ganzen Zeilentext zeigen (wie bisher).
                  if (!usable) {
                    return (
                      <p
                        className={`lyrics-current ${
                          bigText ? "text-[45px] sm:text-[72px]" : "text-4xl sm:text-[54px]"
                        } font-bold leading-tight text-gray-900`}
                      >
                        {song.lyrics[currentLyric].text}
                      </p>
                    );
                  }
                  // Silben-Highlight: grün = getroffen, aktiv = füllt sich von links,
                  // grau = verpasst, dunkel = noch nicht dran.
                  return (
                    <p
                      className={`lyrics-current ${
                        bigText ? "text-[45px] sm:text-[72px]" : "text-4xl sm:text-[54px]"
                      } font-bold leading-tight`}
                    >
                      {idxs.map((i, k) => {
                        const n = song.notes[i];
                        const s = Math.max(0, Math.min(1, syllScores[k] ?? 0));
                        const started = currentTime >= n.start - 0.05;
                        const ended = currentTime > n.start + n.duration;
                        let style: CSSProperties = { color: "#1f2937" };
                        if (s >= 1 || (ended && s >= HIT_THRESHOLD)) {
                          style = { color: "#16a34a" };
                        } else if (ended) {
                          style = { color: "#9ca3af" };
                        } else if (started) {
                          const pct = Math.round(s * 100);
                          style = {
                            color: "transparent",
                            backgroundImage: `linear-gradient(90deg, #16a34a ${pct}%, #1f2937 ${pct}%)`,
                            WebkitBackgroundClip: "text",
                            backgroundClip: "text",
                          };
                        }
                        return (
                          <span key={i} style={style}>
                            {n.text}
                          </span>
                        );
                      })}
                    </p>
                  );
                })()}
              {[1, 2, 3].map((off) =>
                currentLyric + off < song.lyrics.length ? (
                  <p
                    key={off}
                    className={`lyrics-next ${off > 1 ? "lyrics-next-far " : ""}mt-1 text-2xl leading-tight text-gray-400 sm:text-[27px]`}
                  >
                    {song.lyrics[currentLyric + off].text}
                  </p>
                ) : null
              )}
            </div>

            <div className="flex items-center gap-2 bg-gray-900 px-3 py-2 sm:gap-3 sm:px-4">
              <span className="text-sm font-bold text-white">ZEIT</span>
              <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-gray-700">
                <div
                  className="absolute inset-y-0 left-0 rounded-full bg-white transition-[width] duration-100"
                  style={{ width: `${Math.min(100, (currentTime / duration) * 100)}%` }}
                />
                {duration > 0 &&
                  song.lyrics.map((l, i) => (
                    <span
                      key={i}
                      className="absolute top-0 h-full w-px bg-amber-300/70"
                      style={{
                        left: `${Math.min(100, (l.start / duration) * 100)}%`,
                      }}
                    />
                  ))}
              </div>
              <span className="font-mono text-sm font-bold text-white">
                {formatTime(currentTime)}
              </span>
              {phase === "running" && countdown === 0 && (
                <>
                  <button
                    onClick={togglePause}
                    title={paused ? "Weiter singen (Leertaste)" : "Pause (Leertaste)"}
                    className="zeit-btn min-h-9 rounded-full bg-white/15 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-white/25"
                  >
                    {paused ? "▶ Weiter" : "⏸ Pause"}
                  </button>
                  <button
                    onClick={toggleFullscreen}
                    title="Vollbild (F)"
                    className="zeit-btn hidden min-h-9 rounded-full bg-white/15 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-white/25 sm:inline-block"
                  >
                    ⛶
                  </button>
                  <button
                    onClick={abort}
                    title="Song abbrechen (Esc)"
                    className="zeit-btn min-h-9 rounded-full bg-white/15 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-red-500"
                  >
                    ⏹
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {phase === "done" && (
        <div className="mt-6 rounded-2xl border border-gray-100 bg-white p-8 text-center shadow-sm">
          <h2 className="text-2xl font-bold text-gray-900">Ergebnis</h2>
          <p className="mt-2 text-4xl font-black text-brand">
            {finalScore.toString().padStart(5, "0")}
          </p>
          <p className="mt-1 text-lg text-gray-500">{"★".repeat(stars)}{"☆".repeat(5 - stars)}</p>
          {newBest && (
            <p className="mt-2 font-semibold text-amber-600">🏆 Neuer Bestwert!</p>
          )}
          <p className="mt-2 text-gray-600">
            {hitCount} von {totalNotes} Noten getroffen · {goldenHit} goldene · {percent} %
            {maxStreak >= 2 && <> · 🔥 Serie {maxStreak}</>}
          </p>
          {breakdown.rank && (
            <p className="mt-1 font-bold text-gray-800">Rang: {breakdown.rank}</p>
          )}
          <dl className="mx-auto mt-4 grid max-w-xs grid-cols-2 gap-x-8 gap-y-1 text-sm">
            {(
              [
                ["Noten", breakdown.notes],
                ["Phrasenbonus", breakdown.phrase],
                ["Goldene Noten", breakdown.golden],
              ] as [string, number][]
            ).map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-left text-gray-500">{k}</dt>
                <dd className="text-right font-mono font-semibold text-gray-800">{v}</dd>
              </div>
            ))}
            <div className="contents">
              <dt className="text-left font-semibold text-gray-800">Gesamt</dt>
              <dd className="text-right font-mono font-bold text-brand">{finalScore}</dd>
            </div>
          </dl>
          {canSubmit && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <input
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                maxLength={24}
                placeholder="Dein Name für die Bestenliste"
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
              <button
                onClick={submitHighscore}
                className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-dark"
              >
                Eintragen
              </button>
            </div>
          )}
          {highscores.length > 0 && (
            <div className="mx-auto mt-5 max-w-sm text-left">
              <h3 className="mb-2 text-center text-sm font-bold text-gray-700">
                🏆 Top 10 ({DIFFICULTIES[difficulty].label})
              </h3>
              <ol className="space-y-0.5 text-sm">
                {highscores.map((h, i) => (
                  <li
                    key={`${h.name}-${h.score}-${i}`}
                    className="flex items-center justify-between rounded px-2 py-0.5 odd:bg-gray-50"
                  >
                    <span className="min-w-0 truncate">
                      <span className="mr-2 inline-block w-5 text-gray-400">{i + 1}.</span>
                      {h.name}
                    </span>
                    <span className="ml-2 font-mono font-semibold text-gray-800">
                      {String(h.score).padStart(5, "0")}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          )}
          {recordingUrl && (
            <div className="mt-5">
              <p className="mb-2 text-sm font-semibold text-gray-500">🎧 Deine Aufnahme</p>
              <audio controls src={recordingUrl} className="mx-auto w-full max-w-md" />
              <a
                href={recordingUrl}
                download={`karaoke-${song.title.replace(/[^\w\-]+/g, "_")}.${recExtRef.current}`}
                className="mt-2 inline-block text-sm font-semibold text-brand hover:underline"
              >
                ⬇ Aufnahme herunterladen
              </a>
            </div>
          )}
          <button
            onClick={() => {
              stop();
              setPhase("idle");
              setHitCount(0);
              setGoldenHit(0);
              setScorePoints(0);
              setCurrentPitch(null);
            }}
            className="mt-4 rounded-full bg-brand px-6 py-2.5 font-semibold text-white transition hover:bg-brand-dark"
          >
            Nochmal
          </button>
        </div>
      )}
    </div>
  );
}

function formatTime(s: number): string {
  if (!isFinite(s) || s < 0) return "0:00";
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, "0")}`;
}
