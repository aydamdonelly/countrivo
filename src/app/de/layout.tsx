import type { ReactNode } from "react";
import { SiteDocument } from "@/features/shell/site-document";
import { siteMetadata, siteViewport } from "@/features/shell/site-metadata";

export const metadata = siteMetadata("de");
export const viewport = siteViewport;

export default function GermanLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <SiteDocument locale="de">{children}</SiteDocument>;
}
