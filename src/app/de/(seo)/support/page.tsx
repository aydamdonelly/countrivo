import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo/page-metadata";
import { SUPPORT } from "@/content/hubs";
import { SupportPage } from "@/features/seo/legal-page";

const copy = SUPPORT.de;

export const metadata: Metadata = buildPageMetadata({ path: "/support", locale: "de", title: copy.title, description: copy.description, image: "site" });

export default function Page() {
  return <SupportPage copy={copy} />;
}
