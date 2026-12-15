"use client";

import { useEffect, useState } from "react";
import { SONGS, songDuration } from "@/lib/songs";
import { fetchSongs, type BackendSong } from "@/lib/backend";

export default function Home() {
  const [query, setQuery] = useState("");
  const [songs, setSongs] = useState<BackendSong[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const t = setTimeout(() => {
      fetchSongs(query || undefined).then((s) => {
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
    <div>
      {/* Hero */}
      <section className="mx-auto max-w-5xl px-4 pt-16 pb-12 text-center">
        <h1 className="text-4xl font-bold tracking-tight text-gray-900 sm:text-5xl">
          Karaoke im Browser
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-lg text-gray-500">
          Singe deine eigene Musik mit, reduziere die Stimme und sammle bei den
          Übungs-Songs Punkte — ganz ohne Download, direkt im Browser.
        </p>
        <div className="mt-8 flex items-center justify-center gap-3">
          <a
            href="#music"
            className="rounded-full bg-brand px-6 py-3 font-semibold text-white shadow-sm transition hover:bg-brand-dark"
          >
            Jetzt singen
          </a>
          <a
            href="#about"
            className="rounded-full border border-gray-200 px-6 py-3 font-semibold text-gray-700 transition hover:bg-gray-50"
          >
            Mehr erfahren
          </a>
        </div>
      </section>

      {/* Deine Musik (vom Server) */}
      <section id="music" className="mx-auto max-w-5xl px-4 pb-10">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-xl font-semibold text-gray-800">Deine Musik</h2>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Suchen (Titel, Künstler, Album)…"
            className="w-full rounded-full border border-gray-200 px-4 py-2 text-sm focus:border-brand focus:outline-none sm:w-80"
          />
        </div>

        {loading ? (
          <p className="py-8 text-center text-gray-400">Lädt Songs…</p>
        ) : songs.length === 0 ? (
          <p className="py-8 text-center text-gray-400">
            Keine Songs gefunden{query ? ` für „${query}"` : ""}.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {songs.filter((s) => !s.karaoke).slice(0, 90).map((s) => (
              <a
                key={s.id}
                href={`/song/${s.id}`}
                className="group flex items-center gap-3 rounded-xl border border-gray-100 bg-white p-3 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
              >
                {s.coverUrl ? (
                  <img
                    src={s.coverUrl}
                    alt={s.title}
                    className="h-12 w-12 shrink-0 rounded-md object-cover"
                  />
                ) : (
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-brand/10 text-brand">
                    ♪
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate font-semibold text-gray-800">{s.title}</p>
                  <p className="truncate text-sm text-gray-500">{s.artist}</p>
                </div>
              </a>
            ))}
          </div>
        )}
      </section>

      {/* Karaoke (eigene Lieder mit Noten) */}
      {songs.filter((s) => s.karaoke).length > 0 && (
        <section className="mx-auto max-w-5xl px-4 pb-10">
          <h2 className="mb-4 text-xl font-semibold text-gray-800">
            Karaoke — eigene Lieder (mit Tonleiter + Punktewertung)
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {songs.filter((s) => s.karaoke).map((s) => (
              <a
                key={s.id}
                href={`/karaoke/${s.id}`}
                className="group flex items-center gap-3 rounded-xl border border-brand/20 bg-white p-3 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
              >
                {s.coverUrl ? (
                  <img
                    src={s.coverUrl}
                    alt={s.title}
                    className="h-12 w-12 shrink-0 rounded-md object-cover"
                  />
                ) : (
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-brand/10 text-brand">
                    ♪
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-gray-800">{s.title}</p>
                  <p className="truncate text-sm text-gray-500">{s.artist}</p>
                </div>
                <span className="shrink-0 rounded-full bg-brand px-2 py-1 text-xs font-bold text-white">
                  🎤 Karaoke
                </span>
              </a>
            ))}
          </div>
        </section>
      )}

      {/* Übungs-Songs (Demo mit Noten + Scoring) */}
      <section className="mx-auto max-w-5xl px-4 pb-16">
        <h2 className="mb-4 text-xl font-semibold text-gray-800">
          Übungs-Songs (mit Punktewertung)
        </h2>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {SONGS.map((song) => (
            <a
              key={song.id}
              href={`/sing/${song.id}`}
              className="group overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg"
            >
              <div
                className="flex h-28 items-end p-4"
                style={{ background: song.color }}
              >
                <span className="text-2xl font-bold text-white drop-shadow">
                  {song.title}
                </span>
              </div>
              <div className="flex items-center justify-between p-4">
                <div>
                  <p className="font-semibold text-gray-800">{song.title}</p>
                  <p className="text-sm text-gray-500">{song.artist}</p>
                </div>
                <div className="text-right text-xs text-gray-400">
                  <p>{song.notes.length} Noten</p>
                  <p>{songDuration(song).toFixed(0)} s</p>
                </div>
              </div>
            </a>
          ))}
        </div>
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
                d: "Bei den Übungs-Songs erkennt die App deine Tonhöhe und zählt Punkte.",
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
