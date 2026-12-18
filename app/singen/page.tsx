"use client";

import { useEffect, useState } from "react";
import { fetchSongs, type BackendSong } from "@/lib/backend";

// Songauswahl im Vocaluxe-Stil: gleicher Farbverlauf wie der Hero, Songs als
// glaeserne Karten. Erreichbar ueber "Singen" auf der Startseite.
export default function SingPage() {
  const [query, setQuery] = useState("");
  const [songs, setSongs] = useState<BackendSong[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const t = setTimeout(() => {
      fetchSongs(query || undefined, { karaoke: true }).then((s) => {
        if (!cancelled) {
          setSongs(s);
          setLoading(false);
        }
      });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [query]);

  return (
    <div className="hero-bg relative min-h-[100svh] overflow-hidden pb-16 pt-24">
      {/* Dezente Bewegung im Hintergrund wie auf der Startseite */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="hero-blob left-[-14%] top-[-10%] h-[48vh] w-[48vh] bg-fuchsia-400/40" />
        <div
          className="hero-blob right-[-12%] bottom-[-12%] h-[44vh] w-[44vh] bg-cyan-300/40"
          style={{ animationDelay: "-8s", animationDuration: "22s" }}
        />
      </div>

      <div className="relative z-10 mx-auto max-w-5xl px-4">
        <div className="page-head mb-6 text-center">
          <p className="page-sub text-xs font-semibold uppercase tracking-[0.25em] text-white/70">
            Singfest
          </p>
          <h1 className="page-title mt-1 text-5xl font-black tracking-tight text-white drop-shadow-[0_6px_30px_rgba(30,0,80,0.45)] sm:text-6xl">
            Singen
          </h1>
          <p className="page-sub mt-2 text-sm text-white/85 sm:text-base">
            Song auswählen und loslegen
            {!loading && ` — ${songs.length} ${songs.length === 1 ? "Song" : "Songs"} in der Auswahl`}
          </p>
        </div>

        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Suchen (Titel, Künstler, Album)…"
          className="mx-auto mb-8 block w-full max-w-xl rounded-full border border-white/40 bg-white/15 px-5 py-3 text-base text-white shadow-lg backdrop-blur placeholder:text-white/65 focus:border-white focus:outline-none"
        />

        {loading ? (
          <p className="py-12 text-center text-white/80">Lädt Songs…</p>
        ) : songs.length === 0 ? (
          <p className="py-12 text-center text-white/80">
            Keine Songs gefunden{query ? ` für „${query}"` : ""}.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {songs.map((s) => (
              <a
                key={s.id}
                href={`/karaoke/${s.id}`}
                className="group flex items-center gap-3 rounded-2xl border border-white/25 bg-white/12 p-3 text-white shadow-lg backdrop-blur transition hover:-translate-y-0.5 hover:bg-white/25"
              >
                {s.coverUrl ? (
                  <img
                    src={s.coverUrl}
                    alt={s.title}
                    className="h-14 w-14 shrink-0 rounded-xl object-cover shadow"
                  />
                ) : (
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-white/20 text-xl">
                    ♪
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate font-semibold">{s.title}</p>
                  <p className="truncate text-sm text-white/75">{s.artist}</p>
                </div>
                <span className="ml-auto pr-1 text-white/60 transition group-hover:translate-x-0.5 group-hover:text-white">
                  ▶
                </span>
              </a>
            ))}
          </div>
        )}

        <div className="mt-10 text-center">
          <a href="/" className="hero-btn">
            Zurück zum Menü
          </a>
        </div>
      </div>
    </div>
  );
}
