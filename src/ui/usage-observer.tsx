'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { deferUsage, resumeUsage, trackNavigation, trackUsage } from '@/lib/usage-events';
import { controlEvent, isUsageAction, usageRoute, type UsageAction, type UsageSource } from '@/lib/usage';
import { readShareSource, withoutShareSource } from '@/lib/share-source';
import { isRecordedGameSlug } from '@/ui/types';

function sourceFor(element: Element): UsageSource {
  if (element.closest('.play[data-phase="done"],.site-feedback-result')) return 'result';
  if (element.closest('.site-header,.play-bar')) return 'header';
  if (element.closest('footer')) return 'footer';
  if (element.closest('.table-home')) return 'home';
  if (element.closest('.leaderboard,.today')) return 'leaderboard';
  return onBoard() ? 'game' : 'other';
}

/** A game is on this page: the play address, or a landing page that carries its board. */
function onBoard(): boolean {
  return /\/games\/[^/]+\/play/.test(location.pathname) || document.querySelector('[data-board]') !== null;
}

export function UsageObserver() {
  const pathname = usePathname();
  const lastPage = useRef<string | null>(null);
  useEffect(() => {
    if (pathname?.startsWith('/admin') || lastPage.current === pathname) return;
    lastPage.current = pathname;
    const route = usageRoute(location.href, location.origin);
    trackUsage('page_view', route);
    // Arrival from a shared link (`?via=share|day|challenge|streak|week`): count it once with the
    // landing game, then drop the parameter so a reload, bookmark or re-share stays clean.
    const via = readShareSource(location.search);
    if (via) {
      const pageGame = document.querySelector<HTMLElement>('[data-share-game]')?.dataset.shareGame;
      const game = route.game ?? (pageGame && isRecordedGameSlug(pageGame) ? pageGame : undefined);
      trackUsage('share_arrival', { ...route, ...(game ? { game } : {}), action: via });
      const clean = withoutShareSource(location.href);
      if (clean) window.history.replaceState(null, '', clean);
    }
  }, [pathname]);

  useEffect(() => {
    resumeUsage();
    function click(event: MouseEvent) {
      if (!(event.target instanceof Element) || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const element = event.target.closest<HTMLElement>('a,button,summary');
      if (!element || element.getAttribute('aria-disabled') === 'true' || element.matches(':disabled') || location.pathname.startsWith('/admin')) return;
      const source = sourceFor(element);
      if (element instanceof HTMLAnchorElement) {
        if (element.download || element.target && element.target !== '_self') return;
        const url = new URL(element.href, location.href);
        if (url.origin !== location.origin || url.pathname === location.pathname && url.search === location.search) return;
        trackNavigation(url.href, source);
        return;
      }
      if (element.closest('.site-feedback-dialog,.site-feedback')) return;
      if (element.matches('.join-flag')) {
        trackUsage('disclosure', { source, action: 'country_flag', outcome: 'opened' });
        return;
      }
      // A control names itself with an allowlisted action (`data-usage="next"`), so the words on it can be in any language.
      const named = element.dataset.usage;
      if (named !== undefined) {
        if (!isUsageAction(named)) return;
        const event = controlEvent(named);
        trackUsage(event, { source, action: named, ...(element.tagName === 'SUMMARY' ? { outcome: element.parentElement?.hasAttribute('open') ? 'closed' : 'opened' } : {}) });
        return;
      }
      // Older controls are still matched by their English words; no DOM text or player-entered value is sent.
      const label = (element.textContent ?? '').trim();
      const entries: Record<string, UsageAction> = { 'Save': 'save_name', 'Save name': 'save_name', 'Change': 'change_name', 'Change name': 'change_name', 'Remove name': 'restore_guest', 'Keep it': 'cancel' };
      if (entries[label] && element.closest('.leaderboard-entry,.result-followup')) {
        trackUsage('entry_action', { source, action: entries[label] }); return;
      }
      const controls: Record<string, UsageAction> = { 'One more': 'replay', 'One more draft': 'replay', 'Next': 'next', 'Try again': 'retry', 'Skip animation': 'next', 'Outline · −1 guess': 'hint', 'Check': 'bonus' };
      if (controls[label] && onBoard()) {
        trackUsage('game_control', { source, action: controls[label] }); return;
      }
      if (element.tagName === 'SUMMARY') {
        const details: Record<string, UsageAction> = { 'Score breakdown': 'score_details', 'Your picks explained': 'run_details', 'Your countries': 'run_details', 'Your week': 'week', 'Yesterday’s answers': 'yesterday', 'Your world today': 'world', 'Distance & direction': 'hint', 'Add a country flag (optional)': 'country_flag' };
        const action = details[label] ?? (element.closest('.gw-history') ? 'history' : undefined);
        if (action) trackUsage('disclosure', { source, action, outcome: element.parentElement?.hasAttribute('open') ? 'closed' : 'opened' });
      }
    }
    document.addEventListener('click', click, true);
    document.addEventListener('pointerdown', deferUsage, true);
    document.addEventListener('keydown', deferUsage, true);
    window.addEventListener('online', resumeUsage);
    window.addEventListener('pageshow', resumeUsage);
    return () => {
      document.removeEventListener('click', click, true);
      document.removeEventListener('pointerdown', deferUsage, true);
      document.removeEventListener('keydown', deferUsage, true);
      window.removeEventListener('online', resumeUsage);
      window.removeEventListener('pageshow', resumeUsage);
    };
  }, []);
  return null;
}
