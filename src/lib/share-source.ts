/**
 * Share attribution (growth roadmap C). Every link the app hands out for sharing carries one
 * short query parameter, `via`, naming what was shared:
 *
 *   https://countrivo.com/games/pinpoint?via=share     a single game result
 *   https://countrivo.com/?via=day                     the "share your day" summary
 *   https://countrivo.com/challenge/<token>?via=challenge
 *   https://countrivo.com/?via=streak                  a streak milestone
 *   https://countrivo.com/?via=week                    the weekly card
 *
 * The parameter is read once on arrival, counted as a `share_arrival` usage event and then
 * removed from the address bar, so bookmarks and re-shares stay clean. Canonical URLs never
 * carry it: page metadata sets canonicals from the path alone.
 */
export const SHARE_PARAM = 'via';
export const SHARE_SOURCES = ['share', 'day', 'challenge', 'streak', 'week'] as const;
export type ShareSource = typeof SHARE_SOURCES[number];

export function isShareSource(value: unknown): value is ShareSource {
  return typeof value === 'string' && SHARE_SOURCES.some(source => source === value);
}

/** Appends `via=<source>` to an absolute or bare (`countrivo.com/...`) link, keeping its other parameters. */
export function withShareSource(link: string, source: ShareSource): string {
  const hash = link.indexOf('#');
  const base = hash < 0 ? link : link.slice(0, hash);
  const fragment = hash < 0 ? '' : link.slice(hash);
  const cleaned = base.replace(new RegExp(`([?&])${SHARE_PARAM}=[^&]*&?`), '$1').replace(/[?&]$/, '');
  const path = /^(?:https?:\/\/)?[^/?]+$/.test(cleaned) ? `${cleaned}/` : cleaned;
  return `${path}${path.includes('?') ? '&' : '?'}${SHARE_PARAM}=${source}${fragment}`;
}

/** The share source of an arrival, or null when the address carries none (or an unknown one). */
export function readShareSource(search: string): ShareSource | null {
  try {
    const value = new URLSearchParams(search).get(SHARE_PARAM);
    return isShareSource(value) ? value : null;
  } catch { return null; }
}

/** The same address without the attribution parameter, for history.replaceState after counting. */
export function withoutShareSource(href: string): string | null {
  try {
    const url = new URL(href);
    if (!url.searchParams.has(SHARE_PARAM)) return null;
    url.searchParams.delete(SHARE_PARAM);
    return `${url.pathname}${url.search}${url.hash}`;
  } catch { return null; }
}
