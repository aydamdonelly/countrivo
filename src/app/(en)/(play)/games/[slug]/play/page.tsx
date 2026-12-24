import type { Metadata } from "next";
import { PlayPage, playPageMetadata, type PlaySearch } from "@/features/play/game-page";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ slug: string }>;
  searchParams: Promise<PlaySearch>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return playPageMetadata((await params).slug, "en");
}

export default async function Page({ params, searchParams }: Props) {
  const [{ slug }, search] = await Promise.all([params, searchParams]);
  return <PlayPage slug={slug} locale="en" search={search} />;
}
