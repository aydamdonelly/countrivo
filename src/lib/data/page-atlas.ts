import pageAtlasData from "@/data/page-world-atlas.json";

/**
 * The world map as the pages draw it (scripts/build-page-atlas.mjs): the outlines thinned and
 * written for the wire, and for every place the three things a link on the map needs:
 * `[slug, name, continent]`. The games keep their own, finer atlas.
 */
export const pageAtlas: {
  viewBox: string;
  shapes: Record<string, string>;
  points: Record<string, number[]>;
  places: Record<string, string[]>;
} = pageAtlasData;
