import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo/page-metadata";
import { SUPPORT } from "@/content/hubs";
import { SupportPage } from "@/features/seo/legal-page";

const copy = SUPPORT.en;

export const metadata: Metadata = buildPageMetadata({ path: "/support", locale: "en", title: copy.title, description: copy.description, image: "site" });

export default function Page() {
  return <SupportPage copy={copy} />;
}
