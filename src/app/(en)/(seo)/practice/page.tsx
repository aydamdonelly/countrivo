import type { Metadata } from "next";
import { PracticePage, practiceMetadata } from "@/features/home/practice-page";

export const metadata: Metadata = practiceMetadata("en");

export default function Page() {
  return <PracticePage locale="en" />;
}
