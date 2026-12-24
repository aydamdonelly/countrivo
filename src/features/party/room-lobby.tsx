"use client";

/* The room while it waits: the code large, one button to send the link, the game that will be played. */
import { useEffect, useState } from "react";
import { useLocalePath, useText } from "@/i18n/context";
import type { PartyKind } from "@/lib/party/games";
import { trackUsage } from "@/lib/usage-events";
import { Button } from "@/ui/button";
import { PartyClay } from "./game-picker";
import { PARTY_TEXT } from "./text";

/** The address of a room as somebody else opens it. Built in the browser: only it knows the host it is on. */
function roomLink(path: string): string {
  return typeof window === "undefined" ? path : new URL(path, window.location.origin).toString();
}

/** Native share where the browser has it, else the link goes to the clipboard and the button says so. */
export function ShareRoom({ code, game, variant = "secondary" }: { code: string; game: PartyKind; variant?: "secondary" | "tertiary" }) {
  const t = useText(PARTY_TEXT);
  const path = useLocalePath();
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState<string | null>(null);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2400);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function share() {
    const url = roomLink(path(`/party/${code}`));
    const text = t.shareText(t.games[game].name, code);
    trackUsage("share_intent", { action: "show_code", target: "party" });
    if (typeof navigator.share === "function") {
      try { await navigator.share({ text, url }); return; }
      catch (error) { if (error instanceof DOMException && error.name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(url); setCopied(true); }
    catch { setManual(url); }
  }

  return <>
    <Button variant={variant} icon="share" onClick={() => void share()} className="party-share" aria-live="polite">{copied ? t.copied : t.share}</Button>
    {/* Neither sharing nor the clipboard: the link stands there to be copied by hand. */}
    {manual ? <input className="party-field party-share-link" readOnly value={manual} aria-label={t.share} onFocus={event => event.target.select()} /> : null}
  </>;
}

interface RoomLobbyProps {
  code: string;
  game: PartyKind;
  host: boolean;
  /** This browser may not publish names and plays as a guest: said once, here. */
  guest: boolean;
  onChange(): void;
}

export function RoomLobby({ code, game, host, guest, onChange }: RoomLobbyProps) {
  const t = useText(PARTY_TEXT);
  const words = t.games[game];
  return <div className="party-stage pl">
    <p className="pl-kicker">{t.roomCode}</p>
    <p className="pl-code" aria-label={code.split("").join(" ")}>{code.split("").map((letter, index) => <b key={index} aria-hidden="true">{letter}</b>)}</p>
    <ShareRoom code={code} game={game} />
    <div className="pl-game">
      <PartyClay kind={game} size={48} />
      <p><b>{words.name}</b><span>{words.line}</span></p>
      {host ? <button type="button" className="btn btn-tertiary" onClick={onChange}>{t.change}</button> : null}
    </div>
    {guest ? <p className="pl-note">{t.guestOnly}</p> : null}
  </div>;
}
