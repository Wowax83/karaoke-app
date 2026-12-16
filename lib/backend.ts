export const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || "";
export const BACKEND_KEY = process.env.NEXT_PUBLIC_BACKEND_KEY || "";

export interface Note {
  start: number;
  duration: number;
  midi: number;
  golden?: boolean;
  text?: string;
}

export interface BackendSong {
  id: string;
  title: string;
  artist: string;
  album: string;
  ext: string;
  karaoke: boolean;
  notes: Note[] | null;
  lyrics: { start: number; text: string }[] | null;
  audio: string;
  coverUrl: string | null;
  videoUrl: string | null;
  instrumental: boolean;
  instrumentalUrl: string | null;
}

function toFullUrl<
  T extends {
    audio: string;
    coverUrl: string | null;
    videoUrl: string | null;
    instrumentalUrl: string | null;
  }
>(s: T): T {
  const tok = encodeURIComponent(BACKEND_KEY);
  return {
    ...s,
    audio: `${BACKEND_URL}${s.audio}?token=${tok}`,
    coverUrl: s.coverUrl ? `${BACKEND_URL}${s.coverUrl}?token=${tok}` : null,
    videoUrl: s.videoUrl ? `${BACKEND_URL}${s.videoUrl}?token=${tok}` : null,
    instrumentalUrl: s.instrumentalUrl
      ? `${BACKEND_URL}${s.instrumentalUrl}?token=${tok}`
      : null,
  };
}

export async function fetchSongs(
  q?: string,
  opts?: { karaoke?: boolean }
): Promise<BackendSong[]> {
  if (!BACKEND_URL) return [];
  try {
    const url = new URL(`${BACKEND_URL}/api/songs`);
    if (q) url.searchParams.set("q", q);
    if (opts?.karaoke) url.searchParams.set("karaoke", "1");
    const res = await fetch(url.toString(), {
      headers: { "X-Api-Key": BACKEND_KEY },
      cache: "no-store",
    });
    if (!res.ok) return [];
    const songs = await res.json();
    return songs.map(toFullUrl);
  } catch {
    return [];
  }
}

export async function fetchSong(id: string): Promise<BackendSong | null> {
  if (!BACKEND_URL) return null;
  try {
    const res = await fetch(`${BACKEND_URL}/api/songs/${id}`, {
      headers: { "X-Api-Key": BACKEND_KEY },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const s: BackendSong = await res.json();
    return toFullUrl(s);
  } catch {
    return null;
  }
}

export interface LyricsResult {
  lyrics: string | null;
  synced: boolean;
}

export async function fetchLyrics(id: string): Promise<LyricsResult> {
  if (!BACKEND_URL) return { lyrics: null, synced: false };
  try {
    const res = await fetch(`${BACKEND_URL}/api/lyrics/${id}`, {
      headers: { "X-Api-Key": BACKEND_KEY },
      cache: "no-store",
    });
    if (!res.ok) return { lyrics: null, synced: false };
    return await res.json();
  } catch {
    return { lyrics: null, synced: false };
  }
}
