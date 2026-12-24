import type { ReactNode } from "react";
import { DeviceFrame } from "@/features/shell/site-frame";

export default function GermanAppLayout({ children }: { children: ReactNode }) {
  return <DeviceFrame locale="de">{children}</DeviceFrame>;
}
