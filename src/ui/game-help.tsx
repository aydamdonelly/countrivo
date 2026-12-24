'use client';

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { gamePresentation, helpSteps, stepPicture } from '@/content/table';
import { useLocale, useText } from '@/i18n/context';
import type { Localized } from '@/i18n/locale';
import { Clay, gameClayFrame } from '@/ui/clay';
import { CloseIcon } from '@/ui/icons/close';
import '@/features/play/board.css';

const TEXT: Localized<{ open: (title: string) => string; close: string; kicker: string }> = {
  en: { open: title => `How to play ${title}`, close: 'Close help', kicker: 'How to play' },
  de: { open: title => `So geht ${title}`, close: 'Hilfe schließen', kicker: 'So geht’s' },
};

/**
 * A board that runs in a game's frame and is not that game names its own help here (`helpSteps` and
 * `stepPicture` in src/content/table.ts know the topic): the ten-flag quiz of a continent under Flag Quiz.
 */
export const GameHelpTopic = createContext<string | null>(null);

/**
 * "How to play": three steps, each a picture of the real board beside its sentence, all on one phone screen.
 * `children` stand under the steps, quieter: what a game wants to explain beyond them (its bonuses, its scoring).
 * The pictures are asked for when the sheet opens the first time; their boxes have their size before that, so
 * nothing moves when they arrive.
 */
export function GameHelp({slug, title, children}: {slug: string; title: string; children?: ReactNode}) {
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(false);
  const [fallback, setFallback] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const fallbackOpen = fallback && open;
  useEffect(() => {
    if (!fallbackOpen) return;
    const overflow = document.body.style.overflow;
    const previous = trigger.current;
    document.body.style.overflow = 'hidden';
    const frame = requestAnimationFrame(() => close.current?.focus({preventScroll: true}));
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
      } else if (event.key === 'Tab') {
        event.preventDefault();
        close.current?.focus({preventScroll: true});
      }
    }
    document.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      previous?.focus({preventScroll: true});
    };
  }, [fallbackOpen]);
  const locale = useLocale(), t = useText(TEXT);
  const topic = useContext(GameHelpTopic) ?? slug;
  const game = gamePresentation(slug, locale), steps = helpSteps(topic, locale);
  if (!game || !steps) return null;
  const id = `game-help-${slug}`;
  const frame = gameClayFrame(game.clay, game.done);
  return <>
    <button ref={trigger} type="button" className="game-help-trigger" popoverTarget={fallback ? undefined : id} aria-expanded={open} aria-controls={id} aria-label={t.open(title)} onClick={(event) => {
      if (typeof HTMLElement.prototype.showPopover === 'function') return;
      event.preventDefault();
      setFallback(true);
      setSeen(true);
      setOpen(true);
    }}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M9.5 9a2.5 2.5 0 0 1 5 0c0 2-2.5 2-2.5 4m0 3v1" /></svg></button>
    {fallbackOpen ? <div className="game-help-scrim" role="presentation" onClick={() => setOpen(false)} /> : null}
    <div id={id} popover={fallback ? undefined : 'auto'} className={`game-help-panel${fallbackOpen ? ' fallback-open' : ''}`} role="dialog" aria-modal={fallbackOpen || undefined} aria-labelledby={`${id}-title`} data-game-help-open={open || undefined}
      onBeforeToggle={(event) => { if (event.newState === 'open') setSeen(true); }}
      onToggle={(event) => {
        if (fallback) return;
        setOpen(event.newState === 'open');
        if (event.newState === 'open') close.current?.focus({preventScroll: true});
        if (event.newState === 'closed' && (document.activeElement === document.body || event.currentTarget.contains(document.activeElement))) trigger.current?.focus({preventScroll: true});
      }}>
      <button ref={close} type="button" className="game-help-close" popoverTarget={fallback ? undefined : id} popoverTargetAction="hide" aria-label={t.close} onClick={() => { if (fallback) setOpen(false); }}><CloseIcon size={22} /></button>
      <div className="game-help-head">
        <Clay object={game.clay} state={frame.state} tone={frame.tone} sizes="44px" />
        <div><p className="game-help-kicker">{t.kicker}</p><h2 id={`${id}-title`}>{title}</h2></div>
      </div>
      <ol className="game-help-steps">{steps.map((step, index) => {
        const picture = stepPicture(topic, index, locale);
        return <li key={step}>
          {picture ? <span className="step-pic">
            {/* eslint-disable-next-line @next/next/no-img-element -- a small pre-sized picture, asked for when the sheet opens */}
            {seen ? <img src={picture} width={600} height={450} alt="" decoding="async" /> : null}
          </span> : null}
          <span className="step-line"><span className="step-n" aria-hidden="true">{index + 1}</span><span>{step}</span></span>
        </li>;
      })}</ol>
      {children ? <div className="game-help-more">{children}</div> : null}
    </div>
  </>;
}
