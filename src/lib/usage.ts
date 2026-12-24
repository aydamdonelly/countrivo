import { isRecordedGameSlug, type GameSlug } from '@/ui/types';
import { splitLocale } from '@/i18n/locale';
import { isDailyGame } from '@/lib/game-href';

export const USAGE_EVENTS = ['page_view', 'navigation', 'game_switch', 'leaderboard_open', 'entry_manage', 'entry_action', 'disclosure', 'game_control', 'share_intent', 'share_result', 'feedback_open', 'feedback_submit', 'feedback_result', 'feedback_close', 'share_arrival'] as const;
export type UsageEventName = typeof USAGE_EVENTS[number];
export const USAGE_SOURCES = ['header', 'game', 'result', 'home', 'footer', 'leaderboard', 'other'] as const;
export type UsageSource = typeof USAGE_SOURCES[number];
export const USAGE_TARGETS = ['home', 'play', 'game', 'leaderboard', 'practice', 'archive', 'world', 'countries', 'stats', 'lists', 'support', 'about', 'legal', 'feedback', 'other', 'week', 'party', 'you', 'quiz'] as const;
export type UsageTarget = typeof USAGE_TARGETS[number];
export const USAGE_OUTCOMES = ['native', 'clipboard', 'cancelled', 'manual', 'saved', 'invalid', 'rate_limited', 'unavailable', 'closed', 'opened'] as const;
export type UsageOutcome = typeof USAGE_OUTCOMES[number];
export const USAGE_ACTIONS = ['day', 'result', 'challenge', 'game', 'site', 'save_name', 'change_name', 'restore_guest', 'cancel', 'country_flag', 'score_details', 'run_details', 'history', 'week', 'yesterday', 'world', 'hint', 'bonus', 'replay', 'next', 'retry', 'statistics', 'share', 'streak', 'language', 'sound', 'story', 'zoom', 'remind', 'remind_later', 'place_guess', 'room_open', 'room_join', 'room_start', 'room_again', 'show_code', 'use_code', 'forget'] as const;
export type UsageAction = typeof USAGE_ACTIONS[number];

export interface UsageProperties {
  game?: GameSlug;
  mode?: 'daily' | 'practice';
  source?: UsageSource;
  target?: UsageTarget;
  targetGame?: GameSlug;
  outcome?: UsageOutcome;
  action?: UsageAction;
}
export interface UsageEvent extends UsageProperties {
  id: string;
  event: UsageEventName;
}

/**
 * Values added by supabase/migrations/20261201090000_countrivo_share_attribution.sql. The server
 * action records them in a batch of their own, so a database that has not applied that migration
 * yet drops only these events instead of rejecting (and endlessly retrying) the whole queue.
 */
export function needsShareAttributionSchema(event: UsageEvent): boolean {
  return event.event === 'share_arrival' || event.action === 'share' || event.action === 'streak';
}

/**
 * Slugs whose database checks arrive with supabase/migrations/20261222110000_countrivo_nine_dailies_slugs.sql.
 * The server action records an event that names one of them in a batch of its own, so a database
 * without that migration drops only those events. Remove the split once the migration is confirmed live.
 */
const LATE_SLUGS: readonly string[] = ["size-up", "flag-mixer"];
export function namesLateSlug(event: UsageEvent): boolean {
  return (event.game !== undefined && LATE_SLUGS.includes(event.game)) || (event.targetGame !== undefined && LATE_SLUGS.includes(event.targetGame));
}

/**
 * Targets and actions whose database checks arrive with supabase/migrations/20261224070000_countrivo_rebuild_usage.sql:
 * the pages You, This week's place, Party and Quiz, and what is done on them. They travel in a batch of their own for
 * the same reason. Remove the split once that migration is confirmed live.
 */
const REBUILD_VALUES: readonly string[] = ['week', 'party', 'you', 'quiz', 'language', 'sound', 'story', 'zoom', 'remind', 'remind_later', 'place_guess', 'room_open', 'room_join', 'room_start', 'room_again', 'show_code', 'use_code', 'forget'];
export function needsRebuildSchema(event: UsageEvent): boolean {
  // `week` is an old action (a shared week) and a new target.
  return (event.target !== undefined && REBUILD_VALUES.includes(event.target)) || (event.action !== undefined && event.action !== 'week' && REBUILD_VALUES.includes(event.action));
}

function member<T extends string>(value: unknown, values: readonly T[]): value is T {
  return typeof value === 'string' && values.some(item => item === value);
}

export function isUsageAction(value: string): value is UsageAction {
  return member(value, USAGE_ACTIONS);
}

const ENTRY: readonly UsageAction[] = ['save_name', 'change_name', 'restore_guest', 'cancel'];
const OPENED: readonly UsageAction[] = ['score_details', 'run_details', 'history', 'week', 'yesterday', 'world', 'country_flag', 'story', 'show_code'];

/** The event a named control belongs to: name entry, something that opens, or a control of the running game. */
export function controlEvent(action: UsageAction): UsageEventName {
  return ENTRY.includes(action) ? 'entry_action' : OPENED.includes(action) ? 'disclosure' : 'game_control';
}

/** Only allowlisted categorical values cross the analytics boundary. */
export function validateUsageBatch(input: unknown): UsageEvent[] | null {
  if (!Array.isArray(input) || input.length < 1 || input.length > 32) return null;
  const valid: UsageEvent[] = [];
  for (const item of input) {
    if (!item || typeof item !== 'object' || !('id' in item) || typeof item.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(item.id) || !('event' in item) || !member(item.event, USAGE_EVENTS)) return null;
    const event: UsageEvent = { id: item.id, event: item.event };
    if ('game' in item && item.game !== undefined) { if (typeof item.game !== 'string' || !isRecordedGameSlug(item.game)) return null; event.game = item.game; }
    if ('targetGame' in item && item.targetGame !== undefined) { if (typeof item.targetGame !== 'string' || !isRecordedGameSlug(item.targetGame)) return null; event.targetGame = item.targetGame; }
    if ('mode' in item && item.mode !== undefined) { if (item.mode !== 'daily' && item.mode !== 'practice') return null; event.mode = item.mode; }
    if ('source' in item && item.source !== undefined) { if (!member(item.source, USAGE_SOURCES)) return null; event.source = item.source; }
    if ('target' in item && item.target !== undefined) { if (!member(item.target, USAGE_TARGETS)) return null; event.target = item.target; }
    if ('outcome' in item && item.outcome !== undefined) { if (!member(item.outcome, USAGE_OUTCOMES)) return null; event.outcome = item.outcome; }
    if ('action' in item && item.action !== undefined) { if (!member(item.action, USAGE_ACTIONS)) return null; event.action = item.action; }
    valid.push(event);
  }
  return valid;
}

export function usageRoute(href: string, base = 'https://countrivo.com'): UsageProperties {
  try {
    const url = new URL(href, base);
    if (url.origin !== new URL(base).origin) return { target: 'other' };
    const parts = splitLocale(url.pathname).path.split('/').filter(Boolean);
    const game = parts[0] === 'games' && isRecordedGameSlug(parts[1] ?? '') ? parts[1] : undefined;
    const target: UsageTarget = !parts.length ? 'home' : parts[0] === 'games' ? parts[2] === 'play' || game !== undefined && parts.length === 2 ? 'play' : parts[2] === 'leaderboard' ? 'leaderboard' : 'game'
      : parts[0] === 'leaderboard' ? 'leaderboard' : parts[0] === 'practice' ? 'practice' : parts[0] === 'archive' ? 'archive'
      : parts[0] === 'world' ? 'world' : parts[0] === 'countries' ? 'countries' : parts[0] === 'categories' ? 'stats'
      : parts[0] === 'lists' ? 'lists' : parts[0] === 'support' ? 'support' : parts[0] === 'about' ? 'about' : parts[0] === 'feedback' ? 'feedback'
      : parts[0] === 'weekly' ? 'week' : parts[0] === 'party' ? 'party' : parts[0] === 'you' ? 'you' : parts[0] === 'quiz' || parts[0] === 'world-map-quiz' ? 'quiz'
      : ['privacy', 'terms', 'imprint', 'sources', 'credits'].includes(parts[0]) ? 'legal' : 'other';
    return { target, ...(game && isRecordedGameSlug(game) ? { game } : {}), ...(target === 'play' ? { mode: url.searchParams.get('mode') === 'practice' || !isDailyGame(parts[1]) ? 'practice' as const : 'daily' as const } : {}), ...(parts[0] === 'challenge' || url.searchParams.has('challenge') ? { action: 'challenge' as const } : {}) };
  } catch { return { target: 'other' }; }
}
