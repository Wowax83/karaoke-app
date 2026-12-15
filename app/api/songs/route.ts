import { NextResponse } from "next/server";
import { SONGS } from "@/lib/songs";

// GET /api/songs -> list of songs (without heavy note data)
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") || "").toLowerCase().trim();

  let songs = SONGS;
  if (q) {
    songs = songs.filter(
      (s) =>
        s.title.toLowerCase().includes(q) || s.artist.toLowerCase().includes(q)
    );
  }

  const result = songs.map((s) => ({
    id: s.id,
    title: s.title,
    artist: s.artist,
    color: s.color,
    noteCount: s.notes.length,
  }));

  return NextResponse.json(result);
}
