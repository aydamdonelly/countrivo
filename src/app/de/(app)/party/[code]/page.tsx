import type { Metadata } from "next";
import { PartyRoomPage, partyRoomMetadata } from "@/features/party/party-room-page";

/** A room is different for everybody in it and changes every second. */
export const dynamic = "force-dynamic";

export const metadata: Metadata = partyRoomMetadata("de");

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  return <PartyRoomPage locale="de" code={(await params).code} />;
}
