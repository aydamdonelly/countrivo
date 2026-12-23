import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import type { SizeUpShape } from "@/lib/data/size-up";

/**
 * The outlines a board needs. The play page renders the first board with its ten outlines as a
 * prop, so the first HTML is the whole board; a later board ("New board") fetches only its own
 * ten files from public/size-up. Nothing else loads outline data.
 */
interface ShapesValue {
  shape(iso3: string): SizeUpShape | undefined;
  want(iso3s: readonly string[]): void;
}

const ShapesContext = createContext<ShapesValue>({ shape: () => undefined, want: () => {} });

function isShape(value: unknown): value is SizeUpShape {
  if (!value || typeof value !== "object") return false;
  const record: Record<string, unknown> = { ...value };
  return typeof record.u === "number" && typeof record.w === "number" && typeof record.h === "number" && typeof record.d === "string" && /^[Mlz\d\s-]+$/.test(record.d);
}

export function ShapesProvider({ initial, children }: { initial?: Readonly<Record<string, SizeUpShape>>; children: ReactNode }) {
  const [shapes, setShapes] = useState<Readonly<Record<string, SizeUpShape>>>(() => initial ?? {});
  const asked = useRef(new Set<string>());
  const want = useCallback((iso3s: readonly string[]) => {
    for (const iso3 of iso3s) {
      if (shapes[iso3] || asked.current.has(iso3) || !/^[A-Z]{3}$/.test(iso3)) continue;
      asked.current.add(iso3);
      void fetch(`/size-up/${iso3}.json`)
        .then((response) => (response.ok ? response.json() : null))
        .then((value: unknown) => {
          if (isShape(value)) setShapes((prev) => ({ ...prev, [iso3]: value }));
          else asked.current.delete(iso3);
        })
        .catch(() => asked.current.delete(iso3));
    }
  }, [shapes]);
  const value = useMemo<ShapesValue>(() => ({ shape: (iso3) => shapes[iso3], want }), [shapes, want]);
  return <ShapesContext.Provider value={value}>{children}</ShapesContext.Provider>;
}

export function useShapes(): ShapesValue {
  return useContext(ShapesContext);
}
