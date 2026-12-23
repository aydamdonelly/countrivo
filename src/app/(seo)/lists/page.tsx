import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo/page-metadata";
import { LISTS_HUB } from "@/content/hubs";
import { ListsHub } from "@/features/seo/lists-hub";

export const metadata: Metadata = buildPageMetadata({ path: "/lists", title: LISTS_HUB.title, description: LISTS_HUB.description, image: "site" });

export default function Page() {
  return <ListsHub />;
}
