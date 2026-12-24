import sovereignData from "@/data/sovereign.json";

/** The states of the game pool. A module of its own, so code in the browser brings nothing else along. */
export const sovereignIso3: readonly string[] = sovereignData;
