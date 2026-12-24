import "server-only";

import { isGuestName } from "@/lib/guest-flag";
import { gameDatabase } from "./anonymous-identity";
import { dailyNetworkHash } from "./abuse-identity";
import type { AnonymousRunRow } from "./anonymous-runs";

interface PublishedRow { display_name: string | null; place_country_code: string | null; moderation_hidden: boolean }

/**
 * A player who once put a name on a board keeps it (Adam, 2 December 2026): every later daily
 * result of the same browser is published under the last name and flag it chose. Removing the
 * name from a result turns it back into a guest row, which also ends the habit until a new name
 * is saved. Hidden names, blocked publishers and throttles leave the result as a guest.
 *
 * Only a name from a daily result is remembered. Practice results once had a name field too and
 * no longer show one, so a name typed there long ago must not appear on a public board by itself:
 * the player would never have seen it coming.
 */
export async function publishRememberedName(row: AnonymousRunRow): Promise<AnonymousRunRow> {
  if (row.mode !== "daily" || row.status !== "complete" || row.archived || !isGuestName(row.display_name)) return row;
  try {
    const db = gameDatabase();
    const { data: last } = await db.from("countrivo_runs").select("display_name,place_country_code,moderation_hidden")
      .eq("device_id", row.device_id).eq("mode", "daily").not("published_at", "is", null).neq("id", row.id)
      .order("published_at", { ascending: false }).limit(1).abortSignal(AbortSignal.timeout(2500)).maybeSingle<PublishedRow>();
    if (!last || last.moderation_hidden || isGuestName(last.display_name) || !last.display_name) return row;
    const { data, error } = await db.rpc("countrivo_publish_name", { p_run_id: row.id, p_device: row.device_id, p_ip: await dailyNetworkHash(),
      p_day: row.date_key, p_edition: row.edition, p_name: last.display_name, p_place: last.place_country_code }).abortSignal(AbortSignal.timeout(4000)).returns<AnonymousRunRow[]>();
    const published = Array.isArray(data) ? data[0] : undefined;
    return error || !published ? row : published;
  } catch {
    return row;
  }
}
