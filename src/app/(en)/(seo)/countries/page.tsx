import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo/page-metadata";
import { COUNTRIES_HUB } from "@/content/hubs";
import { getAllCountries } from "@/lib/data/countries";
import { listedIso3 } from "@/lib/data/loader";
import { CountriesHub } from "@/features/seo/countries-hub";

// The same two counts the page prints under its heading: the listed countries, and every other place of the index.
const LISTED = listedIso3.length;
const OTHER = getAllCountries().length - LISTED;

export const metadata: Metadata = buildPageMetadata({ path: "/countries", title: COUNTRIES_HUB.title(LISTED, OTHER), description: COUNTRIES_HUB.description(LISTED, OTHER), image: "site" });

export default function CountriesPage() {
  return <CountriesHub />;
}
