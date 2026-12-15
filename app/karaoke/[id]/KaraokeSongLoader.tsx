"use client";

import { useEffect, useState } from "react";
import { fetchSong, fetchLyrics } from "@/lib/backend";
import { parseLrc } from "@/lib/lrc";
import KaraokeSongPlayer, {
  type KaraokeSongData,
} from "@/components/KaraokeSongPlayer";

export default function KaraokeSongLoader({ id }: { id: string }) {
  const [song, setSong] = useState<KaraokeSongData | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    (async () => {
      const s = await fetchSong(id);
      if (!s || !s.karaoke || !s.notes || s.notes.length === 0) {
        setError(true);
        return;
      }
      // Lyrics: aus der UltraStar .txt (song.lyrics), sonst Fallback LRCLIB
      let lyrics = s.lyrics || [];
      if (!lyrics.length) {
        const lr = await fetchLyrics(id);
        lyrics = lr.lyrics
          ? parseLrc(lr.lyrics).map((l) => ({ start: l.time, text: l.text }))
          : [];
      }
      setSong({
        id: s.id,
        title: s.title,
        artist: s.artist,
        notes: s.notes,
        lyrics,
        audio: s.audio,
        coverUrl: s.coverUrl,
        videoUrl: s.videoUrl,
        instrumentalUrl: s.instrumentalUrl,
      });
    })();
  }, [id]);

  if (error)
    return <p className="text-red-500">Kein Karaoke-Song mit Noten gefunden.</p>;
  if (!song) return <p className="text-gray-500">Lädt…</p>;
  return <KaraokeSongPlayer song={song} />;
}
