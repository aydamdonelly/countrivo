import type { ReactNode } from "react";
import { DeviceFrame } from "@/features/shell/site-frame";

export default function AppLayout({ children }: { children: ReactNode }) {
  return <DeviceFrame locale="en">{children}</DeviceFrame>;
}
