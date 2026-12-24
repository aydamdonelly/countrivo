import type { Metadata } from "next";
import { PracticePage, practiceMetadata } from "@/features/home/practice-page";

export const metadata: Metadata = practiceMetadata("de");

export default function Page() {
  return <PracticePage locale="de" />;
}
