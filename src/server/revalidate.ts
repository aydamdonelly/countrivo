import "server-only";

import { revalidatePath } from "next/cache";
import { hasGerman, localePath } from "@/i18n/locale";

/** A page exists once per language, and both copies go stale at the same moment. */
export function revalidatePage(path: string): void {
  revalidatePath(path);
  if (hasGerman(path)) revalidatePath(localePath("de", path));
}
