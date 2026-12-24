import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo/page-metadata";
import { CATEGORIES_HUB } from "@/content/hubs";
import { CategoriesHub } from "@/features/seo/categories-hub";

export const metadata: Metadata = buildPageMetadata({ path: "/categories", title: CATEGORIES_HUB.title, description: CATEGORIES_HUB.description, image: "site" });

export default function Page() {
  return <CategoriesHub />;
}
