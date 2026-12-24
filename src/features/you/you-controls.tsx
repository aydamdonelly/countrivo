"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createTransferCode, redeemTransferCode } from "@/app/actions/device-transfer";
import { removeMyName } from "@/app/actions/you";
import { useJuice } from "@/hooks/use-juice";
import { useLocale, useLocalePath, useText } from "@/i18n/context";
import { groupTransferCode, readTransferCode } from "@/lib/transfer-code";
import { ReminderOptin } from "@/ui/reminder-optin";
import { YOU_WORDS } from "./words";
import "./you-ask.css";

/** The sound of the games: off until it is turned on here. */
export function SoundSetting() {
  const t = useText(YOU_WORDS), juice = useJuice(), on = !juice.muted, id = useId();
  return <div className="you-set">
    <p id={id}><b>{t.sound}</b><small>{t.soundLine}</small></p>
    <button type="button" role="switch" aria-checked={on} aria-labelledby={id} className="you-switch" onClick={() => { const next = !on; juice.setMuted(!next); if (next) juice.select(); }}>
      <span aria-hidden="true" /><b>{on ? t.on : t.off}</b>
    </button>
  </div>;
}

/** The daily reminder is a notification of the iPhone app: the switch stands there, a browser only learns that it exists (ui.css hides that line in the app). */
export function ReminderSetting() {
  const t = useText(YOU_WORDS);
  return <>
    <ReminderOptin className="you-remind" />
    <div className="you-set you-remind-web">
      <p><b>{t.reminder}</b><small>{t.reminderWeb}</small></p>
    </div>
  </>;
}

/** "Remove my name": asks once, then turns every result of this device into a guest's. */
export function RemoveName() {
  const t = useText(YOU_WORDS), router = useRouter();
  const [ask, setAsk] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(false);
  if (!ask) return <button type="button" className="btn btn-tertiary" onClick={() => setAsk(true)}>{t.remove}</button>;
  return <div className="you-ask" role="group">
    <p>{t.removeAsk}</p>
    <div>
      <button type="button" className="btn btn-secondary" disabled={busy} aria-busy={busy || undefined} onClick={async () => {
        setBusy(true); setError(false);
        const reply = await removeMyName().catch(() => ({ success: false }));
        if (reply.success) {
          // The name the result screens remembered in this browser goes with it.
          try { for (const key of Object.keys(localStorage)) if (/^countrivo_.*(name|flag|place)/i.test(key)) localStorage.removeItem(key); } catch { /* storage is closed */ }
          setAsk(false); setBusy(false); router.refresh();
        } else { setError(true); setBusy(false); }
      }}>{busy ? t.removing : t.removeYes}</button>
      <button type="button" className="btn btn-tertiary" disabled={busy} onClick={() => setAsk(false)}>{t.cancel}</button>
    </div>
    {error ? <p role="alert" className="you-error">{t.failed}</p> : null}
  </div>;
}

const clock = (ms: number): string => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

interface TransferProps {
  /** Whether this device has anything to take along. */
  canShow: boolean;
  /** Finished results of this device: the number the sentence before a takeover names. */
  results: number;
}

/**
 * Taking the identity to another device. "Show my code" asks the server for a one-time code and shows it with
 * the time it has left. "I have a code" says what happens to this device's own results, takes the code and
 * then loads the page anew, as the other device's player.
 */
export function Transfer({ canShow, results }: TransferProps) {
  const t = useText(YOU_WORDS), locale = useLocale(), path = useLocalePath();
  const [mode, setMode] = useState<"idle" | "show" | "enter">("idle");
  const [code, setCode] = useState<{ code: string; expiresAt: number } | null>(null);
  const [left, setLeft] = useState(0);
  const [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const inputId = useId(), warnId = useId();

  useEffect(() => {
    if (!code) return;
    const tick = () => setLeft(code.expiresAt - Date.now());
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [code]);
  useEffect(() => { if (mode === "enter") field.current?.focus({ preventScroll: true }); }, [mode]);

  async function show() {
    setMode("show"); setBusy(true); setError(null); setCode(null);
    const reply = await createTransferCode(locale).catch(() => null);
    setBusy(false);
    if (reply?.success) { setLeft(reply.ttlMs); setCode({ code: reply.code, expiresAt: Date.now() + reply.ttlMs }); }
    else setError(reply?.error ?? t.failed);
  }

  async function take() {
    if (busy) return;
    setBusy(true); setError(null);
    const reply = await redeemTransferCode(typed, locale).catch(() => null);
    if (reply?.success) {
      // What this browser remembered about the old identity must not be shown for the new one. The sound setting stays.
      try { for (const store of [localStorage, sessionStorage]) for (const key of Object.keys(store)) if ((key.startsWith("countrivo_") || key.startsWith("cv_")) && key !== "countrivo_sound_muted") store.removeItem(key); } catch { /* storage is closed */ }
      window.location.assign(path("/you"));
      return;
    }
    setBusy(false);
    setError(reply?.error ?? t.failed);
  }

  const over = code !== null && left <= 0;
  return <div className="you-move">
    {mode === "idle" ? <div className="you-move-buttons">
      {canShow ? <button type="button" className="btn btn-secondary" onClick={() => void show()}>{t.show}</button> : null}
      <button type="button" className="btn btn-secondary" onClick={() => { setMode("enter"); setError(null); }}>{t.have}</button>
    </div> : null}
    {mode === "show" ? <div className="you-code" aria-live="polite">
      {busy ? <p className="you-code-wait">{t.making}</p> : null}
      {code ? <>
        <p className="you-code-label">{t.codeFor}</p>
        <p className="you-code-value num" data-over={over || undefined} translate="no">{groupTransferCode(code.code)}</p>
        <p className="you-code-left num" suppressHydrationWarning>{over ? t.codeOver : t.codeLeft(clock(left))}</p>
        {over ? null : <p className="you-code-how">{t.codeHow}</p>}
      </> : null}
      {error ? <p role="alert" className="you-error">{error}</p> : null}
      <div className="you-move-buttons">
        {over || error ? <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void show()}>{t.newCode}</button> : null}
        <button type="button" className="btn btn-tertiary" onClick={() => { setMode("idle"); setCode(null); setError(null); }}>{t.close}</button>
      </div>
    </div> : null}
    {mode === "enter" ? <form className="you-enter" onSubmit={event => { event.preventDefault(); void take(); }}>
      <label htmlFor={inputId}>{t.enter}</label>
      <input ref={field} id={inputId} className="you-code-field num" value={typed} onChange={event => { setTyped(event.target.value.toUpperCase().slice(0, 20)); setError(null); }}
        placeholder="XXXX XXXX XXXX" aria-label={t.enterLabel} aria-describedby={warnId} autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false} inputMode="text" enterKeyHint="go" />
      <p id={warnId} className="you-warn">{t.enterWarn(results)}</p>
      {error ? <p role="alert" className="you-error">{error}</p> : null}
      <div className="you-move-buttons">
        <button type="submit" className="btn btn-primary" disabled={busy || !readTransferCode(typed)} aria-busy={busy || undefined}>{busy ? t.taking : t.take}</button>
        <button type="button" className="btn btn-tertiary" disabled={busy} onClick={() => { setMode("idle"); setError(null); }}>{t.cancel}</button>
      </div>
    </form> : null}
  </div>;
}
