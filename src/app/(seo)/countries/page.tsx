import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo/page-metadata";
import { COUNTRIES_HUB } from "@/content/hubs";
import { CountriesHub } from "@/features/seo/countries-hub";

export const metadata: Metadata = buildPageMetadata({ path: "/countries", title: COUNTRIES_HUB.title, description: COUNTRIES_HUB.description, image: "site" });

export default function CountriesPage() {
  return <CountriesHub />;
}
