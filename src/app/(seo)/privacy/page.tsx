import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo/page-metadata";
import { PRIVACY } from "@/content/hubs";
import { LegalPage } from "@/features/seo/legal-page";

export const metadata: Metadata = buildPageMetadata({ path: "/privacy", title: PRIVACY.title, description: PRIVACY.description, image: "site" });

export default function Page() {
  return <LegalPage copy={PRIVACY} />;
}
