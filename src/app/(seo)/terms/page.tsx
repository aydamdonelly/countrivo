import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo/page-metadata";
import { TERMS } from "@/content/hubs";
import { LegalPage } from "@/features/seo/legal-page";

export const metadata: Metadata = buildPageMetadata({ path: "/terms", title: TERMS.title, description: TERMS.description, image: "site" });

export default function Page() {
  return <LegalPage copy={TERMS} />;
}
