import type { Metadata } from "next";
import { YouPage } from "@/features/you/you-page";
import { languageAlternates } from "@/lib/seo/page-metadata";

/** One device's own page: made per request, never indexed. */
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Du", description: "Deine Serie, deine Tage und deine besten Ergebnisse bei Countrivo. Ohne Konto.", robots: { index: false, follow: false }, alternates: languageAlternates("/you", "de") };

export default function Page() {
  return <YouPage locale="de" />;
}
