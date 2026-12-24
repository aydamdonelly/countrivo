"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { blockLeaderboardPublisher, reportLeaderboardName, unblockLeaderboardPublishers } from "@/app/actions/anonymous-games";
import { useLocale, useText } from "@/i18n/context";
import type { Localized } from "@/i18n/locale";
import { MoreIcon } from "@/ui/icons/more";
import "./report-name.css";

interface ReportWords {
  label: (name: string) => string;
  /** The question before a block, around the name. */
  hide: readonly [string, string];
  title: readonly [string, string];
  reason: string;
  /** What the reader sees; the value that is sent and stored stays the English one. */
  reasons: Record<"Inappropriate name" | "Impersonation" | "Advertising", string>;
  send: string; sending: string; received: string; reportFailed: string; lostReport: string;
  block: string; confirm: string; blocking: string; blocked: string; blockFailed: string; lostBlock: string; cancel: string;
  hiddenNote: string; unblock: string; updating: string; unblockFailed: string; lost: string; retry: string; opening: string;
}

const TEXT: Localized<ReportWords> = {
  en: {
    label: name => `Report or block ${name}`, hide: ["Hide ", "’s feedback and leaderboard entries on this device?"],
    title: ["Report or block ", ""], reason: "Reason for reporting", reasons: { "Inappropriate name": "Inappropriate name", Impersonation: "Impersonation", Advertising: "Advertising" },
    send: "Send report", sending: "Sending…", received: "Report received. You can also block this player.", reportFailed: "Could not send report. Try again.", lostReport: "Connection lost. Try sending your report again.",
    block: "Block player", confirm: "Confirm block player", blocking: "Blocking…", blocked: "Player blocked on this browser.", blockFailed: "Could not block player. Try again.", lostBlock: "Connection lost. Try blocking this player again.", cancel: "Cancel",
    hiddenNote: "Blocked players are hidden. Ranks include every published score.", unblock: "Unblock all players", updating: "Updating…", unblockFailed: "Could not update blocked players. Try again.", lost: "Connection lost. Try again.",
    retry: "Try again", opening: "Opening board…",
  },
  de: {
    label: name => `${name} melden oder ausblenden`, hide: ["Beiträge und Einträge von ", " auf diesem Gerät ausblenden?"],
    title: ["", " melden oder ausblenden"], reason: "Grund der Meldung", reasons: { "Inappropriate name": "Unpassender Name", Impersonation: "Gibt sich als jemand anderes aus", Advertising: "Werbung" },
    send: "Meldung senden", sending: "Wird gesendet…", received: "Meldung ist angekommen. Du kannst die Person auch ausblenden.", reportFailed: "Die Meldung ging nicht raus. Versuch es noch einmal.", lostReport: "Verbindung weg. Schick die Meldung noch einmal.",
    block: "Ausblenden", confirm: "Ja, ausblenden", blocking: "Wird ausgeblendet…", blocked: "In diesem Browser ausgeblendet.", blockFailed: "Das Ausblenden hat nicht geklappt. Versuch es noch einmal.", lostBlock: "Verbindung weg. Versuch das Ausblenden noch einmal.", cancel: "Abbrechen",
    hiddenNote: "Ausgeblendete Namen siehst du nicht. Die Plätze zählen trotzdem alle Ergebnisse.", unblock: "Alle wieder einblenden", updating: "Wird geändert…", unblockFailed: "Das hat nicht geklappt. Versuch es noch einmal.", lost: "Verbindung weg. Versuch es noch einmal.",
    retry: "Noch einmal versuchen", opening: "Liste wird geöffnet…",
  },
};
const REASONS = ["Inappropriate name", "Impersonation", "Advertising"] as const;

export function ReportName({ runId, name, onBlocked }: { runId: number; name: string; onBlocked?: () => void }) {
  const router = useRouter();
  const t = useText(TEXT), locale = useLocale();
  const [open, setOpen] = useState(false);
  const [reported, setReported] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<"report" | "block" | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const confirmButton = useRef<HTMLButtonElement>(null);
  const blockButton = useRef<HTMLButtonElement>(null);
  const panelId = `player-options-${runId}`;
  useEffect(() => {
    if (!open) return;
    (confirm ? confirmButton.current : reported ? blockButton.current : form.current)?.focus({ preventScroll: true });
    // The form opens in the flow under its row. Bring all of it into view, clear of the fold and of a bar fixed to the bottom edge.
    form.current?.scrollIntoView({ block: "nearest" });
  }, [open, confirm, reported]);
  function close() {
    setOpen(false);
    setConfirm(false);
    setError(null);
    trigger.current?.focus({ preventScroll: true });
  }
  return <><button ref={trigger} type="button" className="lb-report" disabled={!!pending} aria-label={t.label(name)} aria-expanded={open} aria-controls={panelId} onClick={() => open ? close() : setOpen(true)}><MoreIcon size={20} /></button>
  {open ? <form ref={form} id={panelId} className="lb-report-form" data-confirm={confirm || undefined} tabIndex={-1} aria-label={t.label(name)} aria-busy={!!pending || undefined} onKeyDown={event => { if (event.key === "Escape" && !pending) { event.preventDefault(); event.stopPropagation(); close(); } }} onSubmit={async event => {
    event.preventDefault();
    if (pending || reported || confirm) return;
    const reason = new FormData(event.currentTarget).get("reason");
    setPending("report"); setError(null);
    try {
      const result = await reportLeaderboardName(runId, typeof reason === "string" ? reason : "Inappropriate name", locale);
      if (result.success) { setReported(true); setMessage(t.received); }
      else setError(result.error ?? t.reportFailed);
    } catch { setError(t.lostReport); }
    finally { setPending(null); }
  }}>
    {confirm ? <p className="lb-report-name">{t.hide[0]}<b>{name}</b>{t.hide[1]}</p> : <p className="lb-report-name">{t.title[0]}<b>{name}</b>{t.title[1]}</p>}
    {!confirm && !reported ? <><label htmlFor={`report-${runId}`}>{t.reason}</label>
      <select name="reason" id={`report-${runId}`} disabled={!!pending}>{REASONS.map(reason => <option key={reason} value={reason}>{t.reasons[reason]}</option>)}</select>
      <button className="lb-report-primary" type="submit" disabled={!!pending}>{pending === "report" ? t.sending : t.send}</button></> : null}
    {confirm ? <button ref={confirmButton} className="lb-report-primary" type="button" disabled={!!pending} onClick={async () => {
      if (pending) return;
      setPending("block"); setError(null);
      try {
        const result = await blockLeaderboardPublisher(runId, locale);
        if (result.success) {
          const row = trigger.current?.closest(".lb-row, .standing-row");
          const nextControl = row?.nextElementSibling?.querySelector<HTMLElement>("button, a[href]")
            ?? row?.previousElementSibling?.querySelector<HTMLElement>("button, a[href]")
            ?? document.querySelector<HTMLElement>(".lbp-picker a[aria-current], main a[href]");
          setMessage(t.blocked); close(); onBlocked?.(); nextControl?.focus({ preventScroll: true }); router.refresh();
        }
        else setError(result.error ?? t.blockFailed);
      } catch { setError(t.lostBlock); }
      finally { setPending(null); }
    }}>{pending === "block" ? t.blocking : t.confirm}</button> : <button ref={blockButton} type="button" disabled={!!pending} onClick={() => { setError(null); setConfirm(true); }}>{t.block}</button>}
    <button className="lb-report-cancel" type="button" disabled={!!pending} onClick={close}>{t.cancel}</button>
    {message && !confirm ? <span className="lb-report-message" role="status">{message}</span> : null}
    {error ? <span className="lb-report-message text-ember" role="alert">{error}</span> : null}
  </form> : null}</>;
}

export function BlockedPlayersSettings() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const t = useText(TEXT), locale = useLocale();
  return <div className="lb-block-settings"><span className="t-meta text-mute">{t.hiddenNote}</span>
    <button type="button" className="btn btn-secondary lb-unblock" disabled={pending} aria-busy={pending || undefined} onClick={async () => {
      setPending(true); setError(null);
      try {
        const result = await unblockLeaderboardPublishers(locale);
        if (result.success) router.refresh();
        else setError(result.error ?? t.unblockFailed);
      } catch { setError(t.lost); }
      finally { setPending(false); }
    }}>{pending ? t.updating : t.unblock}</button>
    {error ? <p role="alert" className="t-meta text-ember">{error}</p> : null}
  </div>;
}

export function LeaderboardRetry({ label }: { label?: string }) {
  const router = useRouter();
  const t = useText(TEXT);
  const [pending, startTransition] = useTransition();
  return <button type="button" className="btn btn-primary" aria-busy={pending || undefined} disabled={pending} onClick={() => startTransition(() => router.refresh())}>{pending ? t.opening : label ?? t.retry}</button>;
}
