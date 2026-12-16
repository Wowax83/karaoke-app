"use client";

import { useEffect, useState } from "react";
import PlayerSetup from "@/components/PlayerSetup";
import { PREF_KEYS, prefGet, prefSet } from "@/lib/prefs";

const DIFFS: { id: "easy" | "medium" | "hard"; label: string }[] = [
  { id: "easy", label: "Leicht" },
  { id: "medium", label: "Mittel" },
  { id: "hard", label: "Schwer" },
];

// Einstellungen wie im UltraStar-Menü: Spieler, Spiel, Anzeige — alles im Browser
// gespeichert und vom Player direkt gelesen.
export default function SettingsPage() {
  const [ready, setReady] = useState(false);
  const [difficulty, setDifficulty] = useState("medium");
  const [octave, setOctave] = useState(false);
  const [noteLines, setNoteLines] = useState(true);
  const [bigText, setBigText] = useState(false);
  const [offset, setOffset] = useState(0);

  useEffect(() => {
    const d = prefGet(PREF_KEYS.difficulty);
    setDifficulty(d === "easy" || d === "hard" ? d : "medium");
    setOctave(prefGet(PREF_KEYS.octave) === "1");
    setNoteLines(prefGet(PREF_KEYS.noteLines) !== "0");
    setBigText(prefGet(PREF_KEYS.bigText) === "1");
    const o = Number(prefGet(PREF_KEYS.offset) || 0);
    setOffset(Number.isFinite(o) ? Math.max(-300, Math.min(300, o)) : 0);
    setReady(true);
  }, []);

  if (!ready) {
    return <p className="mx-auto max-w-3xl px-4 py-16 text-center text-gray-400">Lädt…</p>;
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <div className="mb-8 flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-gray-900">Einstellungen</h1>
        <a
          href="/"
          className="rounded-full border border-gray-200 px-4 py-1.5 text-sm font-semibold text-gray-600 transition hover:bg-gray-50"
        >
          ← Zur Songs-Auswahl
        </a>
      </div>

      <section className="mb-10">
        <h2 className="mb-1 text-lg font-semibold text-gray-800">Spieler</h2>
        <p className="mb-3 text-sm text-gray-500">
          Name und Farbe wie im UltraStar-Startbildschirm (bis zu 6 Spieler). Der erste
          Spieler ist der Sänger — sein Name landet in der Bestenliste.
        </p>
        <PlayerSetup />
      </section>

      <section className="mb-10">
        <h2 className="mb-1 text-lg font-semibold text-gray-800">Spiel</h2>
        <p className="mb-3 text-sm text-gray-500">Vorausgewählte Schwierigkeit für alle Songs.</p>
        <div className="flex flex-wrap gap-2">
          {DIFFS.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => {
                setDifficulty(d.id);
                prefSet(PREF_KEYS.difficulty, d.id);
              }}
              className={`rounded-full px-5 py-2 text-sm font-semibold transition ${
                difficulty === d.id
                  ? "bg-brand text-white shadow"
                  : "bg-gray-100 text-gray-600 hover:bg-gray-200"
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>
        <label className="mt-4 flex items-center gap-2 text-sm font-semibold text-gray-600">
          <input
            type="checkbox"
            checked={octave}
            onChange={(e) => {
              setOctave(e.target.checked);
              prefSet(PREF_KEYS.octave, e.target.checked ? "1" : "0");
            }}
            className="h-4 w-4 accent-brand"
          />
          Oktav-Toleranz (eine Oktave tiefer zählt auch)
        </label>
      </section>

      <section className="mb-10">
        <h2 className="mb-1 text-lg font-semibold text-gray-800">Mikrofon</h2>
        <p className="mb-3 text-sm text-gray-500">
          Versatz des Mikrofons gegenüber der Musik (wenn du zu spät oder zu früh dran bist).
        </p>
        <label className="block text-sm font-semibold text-gray-600">
          Versatz: {offset > 0 ? `+${offset}` : offset} ms
        </label>
        <input
          type="range"
          min={-300}
          max={300}
          step={10}
          value={offset}
          onChange={(e) => {
            const v = Number(e.target.value);
            setOffset(v);
            prefSet(PREF_KEYS.offset, String(v));
          }}
          className="mt-2 w-full max-w-sm accent-brand"
        />
      </section>

      <section className="mb-10">
        <h2 className="mb-3 text-lg font-semibold text-gray-800">Anzeige</h2>
        <label className="flex items-center gap-2 text-sm font-semibold text-gray-600">
          <input
            type="checkbox"
            checked={noteLines}
            onChange={(e) => {
              setNoteLines(e.target.checked);
              prefSet(PREF_KEYS.noteLines, e.target.checked ? "1" : "0");
            }}
            className="h-4 w-4 accent-brand"
          />
          Notenlinien &amp; Taktstriche anzeigen
        </label>
        <label className="mt-3 flex items-center gap-2 text-sm font-semibold text-gray-600">
          <input
            type="checkbox"
            checked={bigText}
            onChange={(e) => {
              setBigText(e.target.checked);
              prefSet(PREF_KEYS.bigText, e.target.checked ? "1" : "0");
            }}
            className="h-4 w-4 accent-brand"
          />
          Großer Liedtext
        </label>
      </section>

      <a
        href="/"
        className="inline-block rounded-full bg-brand px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-dark"
      >
        Fertig — zurück zu den Songs
      </a>
    </div>
  );
}
