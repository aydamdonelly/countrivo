import mapBaseData from "@/data/map-base.json";

/**
 * Where the base map lives (scripts/build-map-files.mjs): the coast and the borders as files of their own
 * under /maps/, named by their content and cached for ever, the outlines of all countries as a third file,
 * and the coarse coast the first HTML carries until the fine one is drawn. The addresses of the two pictures
 * end in the id of their path, ready for `<use href>`.
 */
export const mapBase: { viewBox: string; land: string; borders: string; outlines: string; coarse: string } = mapBaseData;
