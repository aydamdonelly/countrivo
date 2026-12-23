'use client';

import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { isTextEntry, nextDockState, NEXT_DOCK_DELAY_MS, type NextDockState } from '@/features/play/daily-progress';
import { isGameHelpOpen } from '@/features/play/keys';
import { trackUsage } from '@/lib/usage-events';
import type { GameSlug } from '@/ui/types';
import { GamePlayLink } from '@/ui/game-play-link';

interface NextDockProps {
  slug: GameSlug;
  href: string;
  /** The link's accessible name, the same as the inline card's. */
  label: string;
  /** The card body, the same elements the inline card renders. */
  children: ReactNode;
}

/**
 * A sheet, a modal dialog or a help panel is open. Country Draft's help is a details element in
 * its header; it is named by its class, so the other details on a result never count.
 */
function overlayOpen(): boolean {
  return !!document.querySelector('.sheet-scrim, [aria-modal="true"], dialog[open], .dr-help-details[open]') || isGameHelpOpen();
}

/**
 * The sticky "Up next" bar under a finished daily, below 1024 px. It repeats the inline
 * next-game card that sits right before it in the DOM and shows only while less than half
 * of that card is on screen. The first HTML holds it hidden; nothing moves when it arrives.
 */
export function NextDock({ slug, href, label, children }: NextDockProps) {
  const dock = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<NextDockState>('hidden');
  useEffect(() => {
    const node = dock.current;
    const inline = node?.previousElementSibling;
    if (!node || !(inline instanceof HTMLElement) || !inline.classList.contains('next-card') || typeof IntersectionObserver === 'undefined') return;
    const root = document.documentElement;
    let live = true, armed = false, inlineOnScreen = true;
    let settle: number | undefined;
    const apply = () => {
      if (!live) return;
      const next = nextDockState({ armed, inlineOnScreen, typing: isTextEntry(document.activeElement), overlayOpen: overlayOpen() });
      // Keyboard focus follows the bar to the card that has just come into view.
      if (next !== 'shown' && node.contains(document.activeElement)) inline.focus({ preventScroll: true });
      setState(next);
    };
    // Browsers without :has() reserve the room under the page through this attribute.
    root.setAttribute('data-next-dock', '');
    const arm = window.setTimeout(() => { armed = true; apply(); }, NEXT_DOCK_DELAY_MS);
    // The card counts as on screen while at least half of it shows above the strip the bar covers.
    const seen = new IntersectionObserver((entries) => { inlineOnScreen = (entries[entries.length - 1]?.intersectionRatio ?? 1) >= 0.5; apply(); }, { rootMargin: `0px 0px -${node.offsetHeight}px 0px`, threshold: 0.5 });
    seen.observe(inline);
    // Sheets are portalled into body, a help panel flips an attribute (Country Draft's: open), a focused field can be removed.
    const changed = new MutationObserver(apply);
    changed.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-game-help-open', 'aria-modal', 'open'] });
    // Focus has settled on its next element one task after focusout.
    const later = () => { window.clearTimeout(settle); settle = window.setTimeout(apply, 0); };
    document.addEventListener('focusin', apply);
    document.addEventListener('focusout', later);
    return () => {
      live = false;
      window.clearTimeout(arm);
      window.clearTimeout(settle);
      seen.disconnect();
      changed.disconnect();
      document.removeEventListener('focusin', apply);
      document.removeEventListener('focusout', later);
      root.removeAttribute('data-next-dock');
    };
  }, []);
  function tapped(event: MouseEvent<HTMLDivElement>) {
    // The same plain primary click the usage observer counts as a navigation.
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (!(event.target instanceof Element) || !event.target.closest('a')) return;
    trackUsage('game_control', { source: 'result', action: 'next', targetGame: slug });
  }
  return <div ref={dock} className="next-dock" data-shown={state === 'shown' || undefined} data-cut={state === 'cut' || undefined} onClick={tapped}>
    <GamePlayLink slug={slug} className="next-card next-game-link" href={href} prefetch ariaLabel={label} pendingLabel="Opening">{children}</GamePlayLink>
  </div>;
}
