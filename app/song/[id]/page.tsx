import SongLoader from "./SongLoader";

export const instant = false;

export default async function SongPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <SongLoader id={id} />;
}
