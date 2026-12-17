"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { fetchSongs } from "@/lib/backend";
import PlayerSetup from "@/components/PlayerSetup";

// Schwebende Noten im Hero (Position/Größe/Tempo leicht unterschiedlich).
const NOTES = [
  { glyph: "♪", left: "7%", size: 30, delay: "0s", dur: "17s" },
  { glyph: "♫", left: "21%", size: 22, delay: "4s", dur: "21s" },
  { glyph: "♪", left: "37%", size: 26, delay: "9s", dur: "19s" },
  { glyph: "♫", left: "55%", size: 34, delay: "2s", dur: "23s" },
  { glyph: "♪", left: "71%", size: 24, delay: "6s", dur: "18s" },
  { glyph: "♫", left: "87%", size: 28, delay: "11s", dur: "22s" },
];

export default function Home() {
  const router = useRouter();
  const [partyOpen, setPartyOpen] = useState(false);
  const [picking, setPicking] = useState(false);

  // "Zufälliger Song": Songliste erst bei Bedarf holen (die Auswahl lebt auf /singen).
  const randomSong = async () => {
    if (picking) return;
    setPicking(true);
    try {
      const list = await fetchSongs(undefined, { karaoke: true });
      if (!list.length) return;
      const s = list[Math.floor(Math.random() * list.length)];
      setPartyOpen(false);
      router.push(`/karaoke/${s.id}`);
    } finally {
      setPicking(false);
    }
  };

  return (
    <div>
      {/* Hero im Vocaluxe-Stil: Vollbild, Farbverlauf, grosser Name, Menue unten */}
      <section className="hero-bg relative flex min-h-[100svh] flex-col overflow-hidden px-4 pb-10 pt-24 text-center sm:pb-14">
        {/* Weiche Farbflaechen + schwebende Noten (leichte Bewegung im Hintergrund) */}
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="hero-blob left-[-12%] top-[-8%] h-[52vh] w-[52vh] bg-fuchsia-400/50" />
          <div
            className="hero-blob right-[-10%] top-[16%] h-[46vh] w-[46vh] bg-cyan-300/45"
            style={{ animationDelay: "-6s", animationDuration: "20s" }}
          />
          <div
            className="hero-blob bottom-[-18%] left-[22%] h-[48vh] w-[48vh] bg-indigo-500/45"
            style={{ animationDelay: "-11s", animationDuration: "24s" }}
          />
          {NOTES.map((n, i) => (
            <span
              key={i}
              className="hero-note"
              style={{
                left: n.left,
                fontSize: n.size,
                animationDelay: n.delay,
                animationDuration: n.dur,
              }}
            >
              {n.glyph}
            </span>
          ))}
        </div>

        <div className="relative z-10 flex flex-1 flex-col items-center justify-center">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden
            className="h-16 w-16 drop-shadow-[0_4px_18px_rgba(30,0,80,0.5)] sm:h-24 sm:w-24"
          >
            <rect x="9" y="2" width="6" height="11" rx="3" fill="#ffffff" />
            <line x1="10" y1="4" x2="10" y2="11" stroke="rgba(255,255,255,0.6)" strokeWidth="0.6" />
            <line x1="12" y1="4" x2="12" y2="11" stroke="rgba(255,255,255,0.6)" strokeWidth="0.6" />
            <line x1="14" y1="4" x2="14" y2="11" stroke="rgba(255,255,255,0.6)" strokeWidth="0.6" />
            <rect x="9" y="2" width="6" height="2.6" rx="1.3" fill="#fbbf24" />
            <path d="M6 11a6 6 0 0 0 12 0" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" />
            <rect x="11.1" y="17" width="1.8" height="3.6" fill="#ffffff" />
            <rect x="8" y="20.2" width="8" height="1.9" rx="0.95" fill="#ffffff" />
          </svg>
          <h1 className="mt-5 text-6xl font-black tracking-tight text-white drop-shadow-[0_6px_30px_rgba(30,0,80,0.45)] sm:text-8xl lg:text-9xl">
            UltraSing
          </h1>
          <p className="mt-5 max-w-xl text-base font-medium text-white/90 sm:text-xl">
            Karaoke im Browser — sing deine Songs, triff die Töne, sammle Punkte.
          </p>
        </div>

        <nav
          aria-label="Hauptmenü"
          className="relative z-10 mx-auto flex flex-wrap items-center justify-center gap-3 sm:gap-5"
        >
          <a href="/singen" className="hero-btn">
            Singen
          </a>
          <button type="button" onClick={() => setPartyOpen(true)} className="hero-btn">
            Party
          </button>
          <a href="/einstellungen" className="hero-btn">
            Optionen
          </a>
          <a href="#spieler" className="hero-btn">
            Profile
          </a>
        </nav>
      </section>

      {/* Party-Dialog: Party-Modus ist noch nicht eingebaut */}
      {partyOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Party"
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 px-4 backdrop-blur-sm"
          onClick={() => setPartyOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-white p-6 text-left shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-2xl font-bold text-gray-900">🎉 Party</h2>
            <p className="mt-2 text-sm leading-relaxed text-gray-600">
              Der Party-Modus mit Warteschlange, Jukebox und Medley ist noch nicht eingebaut — der
              kommt als Nächstes. Bis dahin: einfach nacheinander singen.
            </p>
            <div className="mt-5 flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={randomSong}
                disabled={picking}
                className="flex-1 rounded-full bg-brand px-4 py-3 font-semibold text-white transition hover:bg-brand-dark disabled:opacity-60"
              >
                {picking ? "Lädt…" : "🎲 Zufälliger Song"}
              </button>
              <button
                type="button"
                onClick={() => setPartyOpen(false)}
                className="rounded-full border border-gray-200 px-4 py-3 font-semibold text-gray-700 transition hover:bg-gray-50"
              >
                Schließen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Spieler (wie im UltraStar-Startbildschirm) */}
      <section id="spieler" className="mx-auto max-w-5xl px-4 pt-12 pb-12">
        <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-xl font-semibold text-gray-800">Spieler</h2>
            <p className="text-sm text-gray-500">
              Wer singt? Name und Farbe einstellen — der erste Spieler ist der Sänger.
            </p>
          </div>
          <a
            href="/einstellungen"
            className="self-start text-sm font-semibold text-brand transition hover:text-brand-dark sm:self-auto"
          >
            ⚙️ Alle Einstellungen
          </a>
        </div>
        <PlayerSetup />
      </section>

      {/* About */}
      <section id="about" className="border-t border-gray-100 bg-gray-50">
        <div className="mx-auto max-w-5xl px-4 py-14">
          <h2 className="mb-4 text-xl font-semibold text-gray-800">
            Wie es funktioniert
          </h2>
          <div className="grid gap-6 sm:grid-cols-3">
            {[
              {
                t: "Stimme reduzieren",
                d: "Entferne per Filter den Gesang aus deinen Songs und sing selbst mit.",
              },
              {
                t: "Eigene Musik",
                d: "Spiele deine Songs vom Server ab, mit Album-Cover als Hintergrund.",
              },
              {
                t: "Punktewertung",
                d: "Bei jedem Song erkennt die App deine Tonhöhe und zählt Punkte.",
              },
            ].map((f) => (
              <div key={f.t} className="rounded-2xl border border-gray-100 bg-white p-5">
                <p className="font-semibold text-gray-800">{f.t}</p>
                <p className="mt-2 text-sm text-gray-500">{f.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="mx-auto max-w-5xl px-4 py-8 text-center text-sm text-gray-400">
        UltraSing — Karaoke im Browser. Inspiriert von UltraStar Deluxe.
      </footer>
    </div>
  );
}
