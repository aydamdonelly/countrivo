import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo/page-metadata";
import { ABOUT_META, AboutPage } from "@/features/seo/static-pages";

export const metadata: Metadata = buildPageMetadata({ path: "/about", locale: "en", title: ABOUT_META.en.title, description: ABOUT_META.en.description, image: "site" });

export default function Page() {
  return <AboutPage locale="en" />;
}
