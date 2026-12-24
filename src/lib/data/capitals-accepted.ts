import capitalsAcceptedData from "@/data/capitals-accepted.json";

/** Every city that counts as a country's capital. A module of its own, so a drill in the browser brings nothing else along. */
export const capitalsAccepted: Readonly<Record<string, readonly string[]>> = capitalsAcceptedData;
