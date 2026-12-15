import { NextResponse } from "next/server";
import { getSong } from "@/lib/songs";

// GET /api/songs/:id -> full song (notes + lyrics) for the karaoke player
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const song = getSong(id);

  if (!song) {
    return NextResponse.json({ error: "Song not found" }, { status: 404 });
  }

  return NextResponse.json(song);
}
