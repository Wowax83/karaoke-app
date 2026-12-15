import { notFound } from "next/navigation";
import { getSong, SONGS } from "@/lib/songs";
import KaraokePlayer from "@/components/KaraokePlayer";

export function generateStaticParams() {
  return SONGS.map((s) => ({ id: s.id }));
}

export default async function SingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const song = getSong(id);
  if (!song) notFound();

  return <KaraokePlayer song={song} />;
}
