import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo/page-metadata";
import { PRIVACY } from "@/content/hubs";
import { LegalPage } from "@/features/seo/legal-page";

const copy = PRIVACY.en;

export const metadata: Metadata = buildPageMetadata({ path: "/privacy", locale: "en", title: copy.title, description: copy.description, image: "site" });

export default function Page() {
  return <LegalPage copy={copy} forget />;
}
