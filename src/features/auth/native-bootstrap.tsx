"use client";

import { useEffect, useState } from "react";
import { useText } from "@/i18n/context";

/**
 * Runs the one-time native (Capacitor) initialisation. No-op on the website. Mounted
 * in the root layout. Native capabilities never restore or create an account.
 */
export function NativeBootstrap() {
  const [offline, setOffline] = useState(false);
  const line = useText({ en: "You’re offline. Your next move needs a connection.", de: "Du bist offline. Für den nächsten Zug brauchst du eine Verbindung." });
  useEffect(() => {
    // The native shell injects its bridge before the remote page loads.
    const capacitor: unknown = Reflect.get(window, "Capacitor");
    if (!capacitor || typeof capacitor !== "object" || !("isNativePlatform" in capacitor) || typeof capacitor.isNativePlatform !== "function" || !capacitor.isNativePlatform()) return;
    // Inside the app, website-only chrome such as the App Store link hides itself (ui.css).
    document.documentElement.dataset.native = "true";
    void import("@/lib/native/bootstrap").then(({ bootstrapNative }) => bootstrapNative(setOffline)).catch(() => {});
  }, []);
  return offline ? <p className="native-offline t-meta" role="status">{line}</p> : null;
}
