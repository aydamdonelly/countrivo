import type { Metadata } from "next";
import { RunPage } from "@/features/social/run-page";
import { runMetadata } from "@/features/social/shared-meta";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ slug: string; runId: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, runId } = await params;
  return runMetadata(slug, runId, "en");
}

export default async function Run({ params }: Props) {
  const { slug, runId } = await params;
  return <RunPage slug={slug} runId={runId} locale="en" />;
}
