'use server';

import { needsShareAttributionSchema, validateUsageBatch, type UsageEvent } from '@/lib/usage';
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
    const attribution = events.filter(needsShareAttributionSchema);
    const rest = events.filter(event => !needsShareAttributionSchema(event));
    const saved = rest.length ? await record(rest) : true;
    // Share attribution is optional: if its batch fails (for example before the migration is
    // applied) it is dropped, never retried in front of the other events.
    if (attribution.length) await record(attribution).catch(() => false);
    return saved;
  } catch { return false; }
}
