import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo/page-metadata";
import { IMPRINT } from "@/content/hubs";
import { ImprintPage } from "@/features/seo/static-pages";

export const metadata: Metadata = buildPageMetadata({ path: "/imprint", locale: "de", title: IMPRINT.de.title, description: IMPRINT.de.description, image: "site" });

export default function Page() {
  return <ImprintPage locale="de" />;
}
