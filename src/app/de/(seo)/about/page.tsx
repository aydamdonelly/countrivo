import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo/page-metadata";
import { ABOUT_META, AboutPage } from "@/features/seo/static-pages";

export const metadata: Metadata = buildPageMetadata({ path: "/about", locale: "de", title: ABOUT_META.de.title, description: ABOUT_META.de.description, image: "site" });

export default function Page() {
  return <AboutPage locale="de" />;
}
