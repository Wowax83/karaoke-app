import KaraokeSongLoader from "./KaraokeSongLoader";

export const instant = false;

export default async function KaraokeSongPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <KaraokeSongLoader id={id} />;
}
