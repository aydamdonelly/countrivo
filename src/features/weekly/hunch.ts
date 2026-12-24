/*
 * The private pin of a week: where this device thinks the place is, before the guess. It lives in the browser's own
 * storage and nowhere else. Nothing is sent, and it is dropped when the week is over.
 */
import { useSyncExternalStore } from "react";
import { isPin, type LatLon } from "@/lib/weekly/distance";

const KEY = "cv_week_pin";
const listeners = new Set<() => void>();
let raw: string | null | undefined;
let parsed: { week: string; pin: LatLon } | null = null;

function read(): { week: string; pin: LatLon } | null {
  let stored: string | null = null;
  try { stored = localStorage.getItem(KEY); } catch { /* Storage is optional: the pin then lasts as long as the page. */ return parsed; }
  if (stored === raw) return parsed;
  raw = stored;
  parsed = null;
  try {
    const value: unknown = stored ? JSON.parse(stored) : null;
    if (value && typeof value === "object" && "w" in value && typeof value.w === "string" && "lat" in value && "lon" in value && typeof value.lat === "number" && typeof value.lon === "number" && isPin(value.lat, value.lon)) {
      parsed = { week: value.w, pin: { lat: value.lat, lon: value.lon } };
    }
  } catch { /* A broken entry is no pin. */ }
  return parsed;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => { listeners.delete(listener); window.removeEventListener("storage", listener); };
}

export function saveHunch(week: string, pin: LatLon): void {
  const text = JSON.stringify({ w: week, lat: pin.lat, lon: pin.lon });
  try { localStorage.setItem(KEY, text); } catch { raw = text; parsed = { week, pin }; }
  for (const listener of listeners) listener();
}

/** The pin this device left for a week, or null. Null on the server and in the first client render. */
export function useHunch(week: string): LatLon | null {
  const stored = useSyncExternalStore(subscribe, read, () => null);
  return stored?.week === week ? stored.pin : null;
}
