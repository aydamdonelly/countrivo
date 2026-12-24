import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo/page-metadata";
import { TERMS } from "@/content/hubs";
import { LegalPage } from "@/features/seo/legal-page";

const copy = TERMS.en;

export const metadata: Metadata = buildPageMetadata({ path: "/terms", locale: "en", title: copy.title, description: copy.description, image: "site" });

export default function Page() {
  return <LegalPage copy={copy} />;
}
