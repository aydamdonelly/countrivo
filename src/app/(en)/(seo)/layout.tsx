import type { ReactNode } from "react";
import { StaticFrame } from "@/features/shell/site-frame";

export default function SeoLayout({ children }: { children: ReactNode }) {
  return <StaticFrame locale="en">{children}</StaticFrame>;
}
