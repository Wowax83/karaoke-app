"use client";

import { useEffect, useState } from "react";
import SongPlayer from "@/components/SongPlayer";
import { fetchSong, type BackendSong } from "@/lib/backend";

export default function SongLoader({ id }: { id: string }) {
  const [song, setSong] = useState<BackendSong | null>(null);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    fetchSong(id).then((s) => {
      if (s) setSong(s);
      else setNotFound(true);
    });
  }, [id]);

  if (notFound) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center text-gray-500">
        Song nicht gefunden.
      </div>
    );
  }
  if (!song) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center text-gray-500">
        Lädt…
      </div>
    );
  }
  return <SongPlayer song={song} />;
}
