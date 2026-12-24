"use client";

import { useState } from "react";
import { forgetThisDevice } from "@/app/actions/anonymous-games";
import { YOU_WORDS } from "@/features/you/words";
import { useLocalePath, useText } from "@/i18n/context";
import { forgetUsage } from "@/lib/usage-events";
import "@/features/you/you-ask.css";

/** "Delete my name and results": asks once, deletes everything of this device on the server and in this browser, and opens the home page anew. */
export function ForgetDevice() {
  const t = useText(YOU_WORDS), path = useLocalePath();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  async function forget() {
    forgetUsage();
    setBusy(true); setError(false);
    try {
      await forgetThisDevice();
      for (const store of [localStorage, sessionStorage]) for (const key of Object.keys(store)) if (key.startsWith("countrivo_") || key.startsWith("cv_")) store.removeItem(key);
      // A whole new document: nothing of the forgotten player survives in a cached page.
      window.location.assign(path("/"));
    } catch { setError(true); setBusy(false); }
  }
  if (!confirm) return <button type="button" className="btn btn-tertiary you-forget" onClick={() => setConfirm(true)}>{t.forget}</button>;
  return <div className="you-ask" role="group">
    <p>{t.forgetAsk}</p>
    <div>
      <button type="button" className="btn btn-secondary" onClick={() => void forget()} disabled={busy} aria-busy={busy || undefined}>{busy ? t.forgetting : t.forgetYes}</button>
      <button type="button" className="btn btn-tertiary" onClick={() => setConfirm(false)} disabled={busy}>{t.cancel}</button>
    </div>
    {error ? <p role="alert" className="you-error">{t.forgetFailed}</p> : null}
  </div>;
}
