import sizeUpData from "@/data/size-up.json";

/** One playable Size Up country: its official area and the box of its outline, both from scripts/build-size-up.mjs. */
export interface SizeUpEntry {
  iso3: string;
  /** Official area in km² (stats.json area-km2, REST Countries 2023). */
  area: number;
  /** Width and height of the outline in km at its official area. */
  w: number;
  h: number;
}

/**
 * One outline (public/size-up/{ISO3}.json, src/data/size-up-shapes.json): an SVG path in integer
 * units of `u` km around the centre of its `w` x `h` box. Every outline shares one scale once
 * multiplied by `u`, and covers exactly its official area.
 */
export interface SizeUpShape {
  u: number;
  w: number;
  h: number;
  d: string;
}

/** The index the engine deals from: small, client-safe, no outlines. */
export const sizeUpEntries: readonly SizeUpEntry[] = sizeUpData.countries;
export const SIZE_UP_SOURCE = { outlines: sizeUpData.source, areas: sizeUpData.areaSource } as const;
