"use client";

import Link, { useLinkStatus } from "next/link";
import { useEffect, useId, useState, type ComponentProps, type ReactNode } from "react";
import { useLocale, useText } from "@/i18n/context";
import { leavesLanguage, localePath, type Localized } from "@/i18n/locale";
import { sayNavigation } from "./navigation-announcer";

const OPENING: Localized<string> = { en: "Opening…", de: "Wird geöffnet…" };

interface NavigationLinkProps extends ComponentProps<typeof Link> {
  pendingLabel?: ReactNode;
  documentPending?: boolean;
  /** Asked at intent time; false skips the prefetch and chunk warm-up (native map games load as a document). */
  shouldWarm?: () => boolean;
}

/**
 * Show a click's progress while Next keeps the current page usable. The page behind the link is fetched when a
 * pointer, a finger or the keyboard reaches for it, not when the link merely comes into view: every page with a
 * board is rendered per request, and a view of the home used to ask the server for twelve of them. A link that
 * should be warm before that (the next game) passes `prefetch`.
 */
export function NavigationLink({ children, pendingLabel: givenLabel, documentPending, shouldWarm, className, href: givenHref, ...rest }: NavigationLinkProps) {
  const [intentHref, setIntentHref] = useState<string | null>(null);
  const locale = useLocale();
  const opening = useText(OPENING);
  const pendingLabel = givenLabel ?? opening;
  const props = { ...rest, href: typeof givenHref === "string" ? localePath(locale, givenHref) : givenHref };
  const disabled = props["aria-disabled"] === true || props["aria-disabled"] === "true";
  const warm = () => {
    if (disabled || shouldWarm?.() === false || typeof props.href !== "string" || intentHref === props.href || leavesLanguage(locale, props.href)) return;
    const target = new URL(props.href, window.location.href);
    if (target.origin !== window.location.origin || target.pathname + target.search === window.location.pathname + window.location.search) return;
    setIntentHref(props.href);
    const game = target.pathname.match(/^(?:\/de)?\/games\/([^/]+)(?:\/play)?$/)?.[1];
    if (game) void import("@/features/play/preload-game-host").then(module => module.preloadGameHost(game)).catch(() => undefined);
  };
  // The other language has its own document, so a link into it is a plain page load.
  if (typeof props.href === "string" && leavesLanguage(locale, props.href)) {
    const { prefetch: _prefetch, onNavigate: _onNavigate, replace: _replace, scroll: _scroll, ...anchor } = props;
    void _prefetch; void _onNavigate; void _replace; void _scroll;
    return <a {...anchor} href={props.href} hrefLang={locale === "de" ? "en" : "de"} className={[className, "navigation-link"].filter(Boolean).join(" ")}>{children}</a>;
  }
  const onNavigate: ComponentProps<typeof Link>["onNavigate"] = event => {
    if (disabled) event.preventDefault();
    else props.onNavigate?.(event);
  };
  return <Link {...props} prefetch={intentHref === props.href ? true : props.prefetch ?? false} className={[className, "navigation-link"].filter(Boolean).join(" ")} onNavigate={onNavigate}
    onMouseEnter={event => { props.onMouseEnter?.(event); warm(); }}
    onFocus={event => { props.onFocus?.(event); warm(); }}
    onPointerDown={event => { props.onPointerDown?.(event); if (event.isPrimary && event.button === 0) warm(); }}>
    {children}<NavigationStatus pendingLabel={pendingLabel} documentPending={documentPending} />
  </Link>;
}

/*
 * What a click shows while the next page is on its way: the frame around the link, its mark and, where a
 * tile has room, the word. It stands in the link only for that moment and only for the eye; the word is
 * spoken by the one status region of the page (`NavigationAnnouncer`), so a link carries no empty status.
 */
function NavigationStatus({ pendingLabel, documentPending }: { pendingLabel: ReactNode; documentPending?: boolean }) {
  const { pending: linkPending } = useLinkStatus();
  const pending = documentPending || linkPending;
  const id = useId();
  useEffect(() => pending ? sayNavigation(id, pendingLabel) : undefined, [pending, id, pendingLabel]);
  if (!pending) return null;
  return <span className="navigation-status" data-pending aria-hidden="true">
    <span className="navigation-status-label">{pendingLabel}</span>
    <svg className="navigation-status-mark" viewBox="0 0 32 16" width="32" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m3 3 5 5-5 5m10-10 5 5-5 5m10-10 5 5-5 5" /></svg>
  </span>;
}
