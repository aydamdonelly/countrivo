import type { Metadata } from "next";
import { weeklyMetadata, WeeklyPage } from "@/features/weekly/weekly-page";

/** The clues this device holds and its guess stand on the page, so it is made per request. */
export const dynamic = "force-dynamic";
export const metadata: Metadata = weeklyMetadata("de");

export default function Weekly() {
  return <WeeklyPage locale="de" />;
}
