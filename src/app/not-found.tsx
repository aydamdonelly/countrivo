import type { Metadata, Viewport } from "next";
// The document first: it brings the global stylesheet, and that sheet has to be the first one in
// the page because it declares the order of the cascade layers. With the page's own import above
// it, the header's sheet came first and this page lost its layout (seen on every unmatched address).
import { SiteDocument } from "@/features/shell/site-document";
import { NotFoundPage } from "@/features/shell/not-found-page";
import { siteMetadata, siteViewport } from "@/features/shell/site-metadata";

/** Addresses no route matches: the root layout passes through, so this page brings its own document. */
export const metadata: Metadata = siteMetadata("en");
export const viewport: Viewport = siteViewport;

export default function UnmatchedAddress() {
  return <SiteDocument locale="en"><NotFoundPage locale="en" /></SiteDocument>;
}
