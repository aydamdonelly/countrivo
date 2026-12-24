import centroidsData from "@/data/centroids.json";

/** `[lat, lng]` of every place that has one. A module of its own, so a map in the browser brings nothing else along. */
export const centroids: Record<string, number[]> = centroidsData;
