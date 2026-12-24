import type { ReactNode } from "react";
import { SiteDocument } from "@/features/shell/site-document";
import { siteMetadata, siteViewport } from "@/features/shell/site-metadata";

export const metadata = siteMetadata("en");
export const viewport = siteViewport;

export default function EnglishLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <SiteDocument locale="en">{children}</SiteDocument>;
}
