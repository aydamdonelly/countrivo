import type { Metadata } from "next";
import { PartyPage, partyPageMetadata } from "@/features/party/party-page";

/** The name field is filled for this browser, so the page is made per request. */
export const dynamic = "force-dynamic";

export const metadata: Metadata = partyPageMetadata("de");

export default function Page() {
  return <PartyPage locale="de" />;
}
