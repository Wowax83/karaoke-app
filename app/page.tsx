import { SONGS, songDuration } from "@/lib/songs";

export default function Home() {
  return (
    <div>
      {/* Hero */}
      <section className="mx-auto max-w-5xl px-4 pt-16 pb-12 text-center">
        <h1 className="text-4xl font-bold tracking-tight text-gray-900 sm:text-5xl">
          Karaoke im Browser
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-lg text-gray-500">
          Singe mit Tonhöhen-Erkennung, triff die Noten und sammle Punkte — ganz
          ohne Download, direkt im Browser.
        </p>
        <div className="mt-8 flex items-center justify-center gap-3">
          <a
            href="#songs"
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

      {/* Song list */}
      <section id="songs" className="mx-auto max-w-5xl px-4 pb-16">
        <h2 className="mb-6 text-xl font-semibold text-gray-800">Songs</h2>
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
                t: "Mikrofon & Tonhöhe",
                d: "Die App hört deinen Gesang und erkennt die Tonhöhe in Echtzeit.",
              },
              {
                t: "Noten treffen",
                d: "Die Zielnoten werden als Balken angezeigt — triff sie, um zu punkten.",
              },
              {
                t: "Punktewertung",
                d: "Je genauer du singst, desto höher deine Punktzahl am Ende.",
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
