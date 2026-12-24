'use client';

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { loadFeedbackBoard, voteFeedback } from '@/app/actions/site-feedback';
import type { FeedbackBoardReply, FeedbackVote, PublicFeedback } from '@/lib/feedback-board';
import { getGameBySlug } from '@/lib/data/games';
import { ArrowUpIcon } from '@/ui/icons/arrow-up';
import { ArrowDownIcon } from '@/ui/icons/arrow-down';
import { Button } from '@/ui/button';
import { FeedbackModeration } from './feedback-moderation';
import { unblockLeaderboardPublishers } from '@/app/actions/anonymous-games';
import { useLocale, useText } from '@/i18n/context';
import { DATE_TAG } from '@/i18n/locale';
import { FEEDBACK_WORDS } from './words';
import './feedback-board.css';

const PAGE_SIZE = 20;

interface FeedbackFeedProps {
  initial?: FeedbackBoardReply;
  refreshKey?: number;
  inDialog?: boolean;
  paused?: boolean;
  /** The page's own way to write: it takes the place beside the heading. */
  action?: ReactNode;
}

export function FeedbackFeed({ initial, refreshKey = 0, inDialog = false, paused = false, action }: FeedbackFeedProps) {
  const id = useId();
  const t = useText(FEEDBACK_WORDS), locale = useLocale();
  // English prints the server's own sentence; German has its own by the reply's code.
  const voteError = (reply: { code: 'invalid' | 'rate_limited' | 'unavailable'; error: string }) => locale === 'en' ? reply.error : reply.code === 'rate_limited' ? t.voteOften : t.voteFailed;
  const [data, setData] = useState(initial?.success ? initial : null);
  const [error, setError] = useState(initial && !initial.success ? initial.error : '');
  const [busy, setBusy] = useState(false);
  const [pendingVote, setPendingVote] = useState<number | null>(null);
  const [moderating, setModerating] = useState(false);
  const [cursor, setCursor] = useState<number | undefined>();
  const [notice, setNotice] = useState('');
  const request = useRef(false);
  const writing = useRef(false);
  const generation = useRef(0);
  const lastInteraction = useRef(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const section = useRef<HTMLElement>(null);
  const initialized = useRef(initial !== undefined);
  const previousRefresh = useRef(refreshKey);
  const Heading = inDialog ? 'h2' : 'h1';

  const refresh = useCallback(async (beforeId?: number, manual = false) => {
    if (writing.current || request.current && !manual) return;
    request.current = true;
    const current = ++generation.current;
    if (manual) { setBusy(true); setError(''); }
    try {
      const reply = await loadFeedbackBoard({ beforeId, limit: PAGE_SIZE });
      if (current !== generation.current) return;
      if (reply.success) {
        setData(reply); setError(''); setCursor(beforeId);
        if (manual) setNotice(t.upToDate);
      } else setError(locale === 'en' ? reply.error : t.refreshFailed);
    } catch { if (current === generation.current) setError(t.refreshFailed); }
    finally { if (current === generation.current) { request.current = false; setBusy(false); } }
  }, [t, locale]);

  useEffect(() => {
    if (initialized.current && previousRefresh.current === refreshKey) return;
    initialized.current = true;
    previousRefresh.current = refreshKey;
    void refresh(undefined, true);
  }, [refresh, refreshKey]);

  useEffect(() => {
    function interact() { lastInteraction.current = Date.now(); }
    function tick() {
      const dialog = document.querySelector('[role="dialog"]');
      if (paused || document.visibilityState !== 'visible' || !navigator.onLine || Date.now() - lastInteraction.current < 1500 || dialog && !dialog.contains(section.current) || document.activeElement?.matches('input,textarea,select')) return;
      void refresh(cursor);
    }
    const timer = setInterval(tick, 15000);
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('online', tick);
    document.addEventListener('pointerdown', interact, true);
    document.addEventListener('keydown', interact, true);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener('online', tick);
      document.removeEventListener('pointerdown', interact, true);
      document.removeEventListener('keydown', interact, true);
    };
  }, [cursor, paused, refresh]);

  async function vote(item: PublicFeedback, direction: FeedbackVote) {
    if (writing.current || paused) return;
    writing.current = true;
    generation.current++;
    const value = item.vote === direction ? 0 : direction;
    setPendingVote(item.id); setError(''); setNotice('');
    const optimistic = { ...item, vote: value,
      upvotes: item.upvotes - Number(item.vote === 1) + Number(value === 1),
      downvotes: item.downvotes - Number(item.vote === -1) + Number(value === -1) };
    function replace(next: PublicFeedback) { setData(current => current ? { ...current, items: current.items.map(row => row.id === item.id ? next : row) } : current); }
    replace({ ...optimistic, score: optimistic.upvotes - optimistic.downvotes });
    try {
      const reply = await voteFeedback({ feedbackId: item.id, value, requestId: crypto.randomUUID() });
      if (reply.success) { replace({ ...reply.item, own: item.own }); setNotice(value === 0 ? t.voteRemoved : t.voteSaved); }
      else { replace(item); setError(voteError(reply)); }
    } catch { replace(item); setError(t.voteFailed); }
    finally { request.current = false; writing.current = false; setPendingVote(null); }
  }

  async function page(beforeId?: number) {
    await refresh(beforeId, true);
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: 'start' });
  }

  return <section ref={section} aria-labelledby={`${id}-title`} className={`feedback-feed${inDialog ? ' feedback-feed-dialog' : ''}`}>
      <header className="feedback-feed-heading">
        <div><Heading id={`${id}-title`} className="t-h2" ref={heading} tabIndex={-1}>{t.title}</Heading><p className="t-meta">{t.line}</p></div>
        {action ?? <Button variant="tertiary" disabled={paused || busy || moderating || pendingVote !== null} onClick={() => void refresh(cursor, true)}>{t.refresh}</Button>}
      </header>
      {error ? <div className="feedback-board-error" role="alert"><p>{error}</p><Button variant="tertiary" disabled={paused || busy || pendingVote !== null} onClick={() => void refresh(cursor, true)}>{t.retry}</Button></div> : null}
      {!data && !error ? <p className="feedback-board-opening t-meta" role="status">{t.opening}</p> : null}
      {data && !data.items.length ? <div className="feedback-empty"><h2 className="t-h3">{t.emptyTitle}</h2><p>{t.emptyLine}</p></div> : null}
      {data?.items.length ? <ol className="feedback-posts" aria-label={t.posts}>{data.items.map(item => <li key={item.id} className="feedback-post" id={`${id}-feedback-${item.id}`} data-feedback-id={item.id} aria-busy={pendingVote === item.id || undefined}>
        <header><b>{item.source === 'reviewed' ? t.reviewed : t.anonymous}{item.gameSlug ? ` · ${getGameBySlug(item.gameSlug)?.title ?? t.game}` : ` · ${t.site}`}</b><time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleDateString(DATE_TAG[locale], { day: 'numeric', month: 'short', timeZone: 'Europe/Berlin' })}</time></header>
        <p className="feedback-post-message" id={`${id}-feedback-${item.id}-message`}>{item.message}</p>
        <div className="feedback-votes" role="group" aria-label={t.voteGroup} aria-describedby={`${id}-feedback-${item.id}-message`}>
          <button type="button" aria-label={t.up(item.upvotes)} aria-pressed={item.vote === 1} disabled={paused || busy || moderating || pendingVote !== null} onClick={() => void vote(item, 1)}><ArrowUpIcon size={20}/><span>{item.upvotes}</span></button>
          <button type="button" aria-label={t.down(item.downvotes)} aria-pressed={item.vote === -1} disabled={paused || busy || moderating || pendingVote !== null} onClick={() => void vote(item, -1)}><ArrowDownIcon size={20}/><span>{item.downvotes}</span></button>
          {item.vote !== 0 ? <span className="feedback-your-vote">{t.yourVote}</span> : null}
        </div>
        {!item.own ? <FeedbackModeration id={item.id} disabled={paused || busy || moderating || pendingVote !== null}
          begin={() => { if (writing.current || paused) return false; writing.current = true; generation.current++; setModerating(true); return true; }}
          end={() => { writing.current = false; request.current = false; setModerating(false); }}
          blocked={board => {
            generation.current++; setCursor(undefined); setData(board.success ? board : null);
            setError(board.success ? '' : t.blockedRest);
            setNotice(t.blocked); heading.current?.focus({ preventScroll: true });
          }} /> : <p className="feedback-board-note feedback-own t-meta">{t.yours}</p>}
      </li>)}</ol> : null}
      <p className="sr-only" role="status">{notice}</p>
      <nav className="feedback-pagination" aria-label={t.pages}>
        {cursor ? <Button variant="tertiary" disabled={paused || busy || moderating || pendingVote !== null} onClick={() => void page()}>{t.newest}</Button> : null}
        {data?.nextBeforeId ? <Button variant="secondary" disabled={paused || busy || moderating || pendingVote !== null} onClick={() => void page(data.nextBeforeId ?? undefined)}>{t.older}</Button> : null}
      </nav>
      <p className="feedback-board-note t-meta">{t.note} <a href="mailto:countrivo@gmail.com">countrivo@gmail.com</a>.</p>
      <div className="feedback-foot">
      {action ? <Button variant="tertiary" disabled={paused || busy || moderating || pendingVote !== null} onClick={() => void refresh(cursor, true)}>{t.refresh}</Button> : null}
      <Button variant="tertiary" disabled={paused || busy || moderating || pendingVote !== null} onClick={async () => {
        if (writing.current) return;
        writing.current = true; generation.current++; setModerating(true); setError('');
        try {
          const result = await unblockLeaderboardPublishers(locale);
          if (!result.success) setError(result.error ?? t.unblockFailed);
          else { writing.current = false; await refresh(undefined, true); setNotice(t.unblocked); }
        } catch { setError(t.unblockFailed); }
        finally { writing.current = false; request.current = false; setModerating(false); }
      }}>{t.unblock}</Button>
      </div>
  </section>;
}
