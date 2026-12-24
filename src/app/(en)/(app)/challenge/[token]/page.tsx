import type { Metadata } from "next";
import { ChallengePage } from "@/features/social/challenge-page";
import { challengeMetadata } from "@/features/social/shared-meta";

interface Props { params: Promise<{ token: string }> }
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return challengeMetadata((await params).token, "en");
}

export default async function Page({ params }: Props) {
  return <ChallengePage token={(await params).token} locale="en" />;
}
