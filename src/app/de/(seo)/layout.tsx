import type { ReactNode } from "react";
import { StaticFrame } from "@/features/shell/site-frame";

export default function GermanSeoLayout({ children }: { children: ReactNode }) {
  return <StaticFrame locale="de">{children}</StaticFrame>;
}
