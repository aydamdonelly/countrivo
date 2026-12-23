import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo/page-metadata";
import { SUPPORT } from "@/content/hubs";
import { SupportPage } from "@/features/seo/legal-page";

export const metadata: Metadata = buildPageMetadata({ path: "/support", title: SUPPORT.title, description: SUPPORT.description, image: "site" });

export default function Page() {
  return <SupportPage copy={SUPPORT} />;
}
