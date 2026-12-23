'use server';

import { namesLateSlug, needsShareAttributionSchema, validateUsageBatch, type UsageEvent } from '@/lib/usage';
import { ensureDeviceId, gameDatabase } from '@/server/anonymous-identity';

export async function recordUsageBatch(input: unknown): Promise<boolean> {
  const events = validateUsageBatch(input);
  if (!events) return false;
  try {
    const device = await ensureDeviceId();
    const record = async (batch: UsageEvent[]) => {
      const { error } = await gameDatabase().rpc('countrivo_record_usage', { p_device: device, p_events: batch })
        .abortSignal(AbortSignal.timeout(2000));
      return !error;
    };
    const late = events.filter(namesLateSlug);
    const attribution = events.filter(event => !namesLateSlug(event) && needsShareAttributionSchema(event));
    const rest = events.filter(event => !namesLateSlug(event) && !needsShareAttributionSchema(event));
    const saved = rest.length ? await record(rest) : true;
    // Share attribution is optional: if its batch fails (for example before the migration is
    // applied) it is dropped, never retried in front of the other events.
    if (attribution.length) await record(attribution).catch(() => false);
    // Events that name Size Up or Flag Mixer need the nine-dailies migration; without it only they are dropped.
    // Two calls, because a share event of either game needs the share-attribution migration as well and the
    // database takes or refuses a batch as a whole: neither kind may take the other down with it.
    const lateShare = late.filter(needsShareAttributionSchema);
    const latePlain = late.filter(event => !needsShareAttributionSchema(event));
    if (latePlain.length) await record(latePlain).catch(() => false);
    if (lateShare.length) await record(lateShare).catch(() => false);
    return saved;
  } catch { return false; }
}
