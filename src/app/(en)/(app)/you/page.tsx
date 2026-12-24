import type { Metadata } from "next";
import { YouPage } from "@/features/you/you-page";
import { languageAlternates } from "@/lib/seo/page-metadata";

/** One device's own page: made per request, never indexed. */
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "You", description: "Your streak, your days and your best results on Countrivo. No account.", robots: { index: false, follow: false }, alternates: languageAlternates("/you", "en") };

export default function Page() {
  return <YouPage locale="en" />;
}
