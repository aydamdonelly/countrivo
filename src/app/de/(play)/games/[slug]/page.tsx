import type { Metadata } from "next";
import { GamePage } from "@/features/play/game-page";
import { buildGameMetadata } from "@/lib/seo/game-metadata";

/** Today's board of this device stands on the page, so it is made per request. The texts below it come from cached readers. */
export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ challenge?: string | string[] }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return buildGameMetadata((await params).slug, "de");
}

export default async function Page({ params, searchParams }: Props) {
  const [{ slug }, { challenge }] = await Promise.all([params, searchParams]);
  return <GamePage slug={slug} locale="de" challenge={challenge} />;
}
