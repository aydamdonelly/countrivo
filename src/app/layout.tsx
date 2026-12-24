import type { ReactNode } from "react";
import type { Metadata } from "next";
import { SITE_URL } from "@/lib/seo/site";

/** The share picture beside this file is resolved here, before a language's layout names the address of the site. */
export const metadata: Metadata = { metadataBase: new URL(SITE_URL) };

/*
 * Passes through on purpose (23 December 2026): each language renders its own document, so that
 * `<html lang>` is right in the first byte and static pages stay static. English sits in the route
 * group `(en)` with the addresses it always had, German under `/de`; both render
 * `src/features/shell/site-document.tsx`. A link from one language to the other is a plain anchor.
 */
export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return children;
}
