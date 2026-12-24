import cabinetMapData from "@/data/cabinet-map.json";

/** The small world under a finished Country Draft: a file with one shape per country (scripts/build-map-files.mjs), never part of a script. */
export const cabinetMap: { viewBox: string; file: string } = cabinetMapData;
