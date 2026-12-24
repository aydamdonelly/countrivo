"use client";

/*
 * A party room from inside. One frame for its four states: waiting (the code, who is here), counting down,
 * racing (lanes above the board on a phone, beside it on a wide screen), and the podium. The band carries
 * the colour and the clay of the game that is played, as every game of the site does.
 */
import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { useText } from "@/i18n/context";
import { PARTY_KINDS, PARTY_RULES, type PartyKind } from "@/lib/party/games";
import type { PartyError, PartyPlayerView, PartyView } from "@/lib/party/types";
import { Button } from "@/ui/button";
import { ChevronLeftIcon } from "@/ui/icons/chevron-left";
import { ChevronRightIcon } from "@/ui/icons/chevron-right";
import { NavigationLink } from "@/ui/navigation-link";
import { Sheet } from "@/ui/sheet";
import { PartyClay } from "./game-picker";
import { RoomLobby, ShareRoom } from "./room-lobby";
import { RoomPeople, playerLabel } from "./room-people";
import { RoomPodium } from "./room-podium";
import { RoomRace } from "./room-race";
import { PARTY_TEXT } from "./text";
import { useParty } from "./use-party";
import "./party.css";

/** A room that is closed to this browser: what happened, and the way on. */
export function PartyClosed({ error, code }: { error: PartyError; code?: string }) {
  const t = useText(PARTY_TEXT);
  const router = useRouter();
  const words = t.errors[error];
  return <section className="party-closed">
    <h1 className="t-h2">{words.title}</h1>
    {words.line ? <p>{words.line}</p> : null}
    {error === "left" || error === "offline" ? <Button block onClick={() => router.refresh()}>{error === "left" ? t.comeIn : t.retry}</Button> : <Button block href="/party">{t.open}</Button>}
    {code ? <p className="party-closed-code">{t.roomCode} <b>{code}</b></p> : null}
    <NavigationLink href="/" className="party-today"><span><b>{t.today}</b><small>{t.todayLine}</small></span><ChevronRightIcon size={20} /></NavigationLink>
  </section>;
}

export function PartyRoom({ initial }: { initial: PartyView }) {
  const t = useText(PARTY_TEXT);
  const room = useParty(initial);
  const { view, me, phase, hostName, busy } = room;
  const title = useId();
  const [sheet, setSheet] = useState<"leave" | "game" | "another" | null>(null);
  const [removing, setRemoving] = useState<PartyPlayerView | null>(null);
  const rules = PARTY_RULES[view.game];
  const words = t.games[view.game];
  const host = !!me?.host;
  const live = phase === "countdown" || phase === "race" || phase === "closing";

  if (room.gone) return <PartyClosed error={room.gone} code={view.code} />;

  const pick = (kind: PartyKind) => {
    setSheet(null);
    if (sheet === "another") room.start(kind); else room.choose(kind);
  };

  return <div className="party-room" data-phase={phase} data-live={live || undefined} data-game={rules.game}>
    <div className="party-table">
      <header className="party-bar">
        <button type="button" className="party-back" aria-label={t.leave} onClick={() => setSheet("leave")}><ChevronLeftIcon size={24} /></button>
        <PartyClay kind={view.game} size={44} className="party-bar-clay" />
        <h1 className="party-title">{words.name}<small>{t.room} {view.code}{view.round > 0 ? ` · ${t.round(view.round)}` : ""}</small></h1>
        {live && me?.playing ? <p className="party-score num" aria-label={words.unit(me.correct)}><b key={me.correct}>{me.correct}</b></p> : null}
      </header>
      {room.offline ? <p className="party-offline" role="status">{t.reconnecting}</p> : null}

      {phase === "lobby" ? <RoomLobby code={view.code} game={view.game} host={host} guest={me !== null && me.name === null} onChange={() => setSheet("game")} /> : null}
      {live ? <RoomRace room={room} /> : null}
      {phase === "podium" ? <RoomPodium room={room} /> : null}

      {phase === "lobby" || phase === "podium" ? <div className="party-dock">
        {host
          ? <>
            <Button block pending={busy === "start"} pendingLabel={t.starting} disabled={busy !== null} onClick={() => room.start(view.game)}>{phase === "lobby" ? t.start(view.players.length) : t.again}</Button>
            {phase === "lobby"
              ? view.players.length < 2 ? <p className="party-dock-note">{t.startHint}</p> : null
              : <button type="button" className="btn btn-tertiary party-dock-link" disabled={busy !== null} onClick={() => setSheet("another")}>{t.another}</button>}
          </>
          : <p className="party-hint">{phase === "lobby" ? t.waitForHost(hostName) : t.waitForNext(hostName)}</p>}
      </div> : null}
    </div>

    <RoomPeople room={room} onRemove={setRemoving} />

    {phase === "podium" ? <div className="party-after">
      <ShareRoom code={view.code} game={view.game} variant="tertiary" />
      <NavigationLink href="/" className="party-today"><span><b>{t.today}</b><small>{t.todayLine}</small></span><ChevronRightIcon size={20} /></NavigationLink>
    </div> : null}

    <Sheet open={sheet === "leave"} onClose={() => setSheet(null)} labelledBy={`${title}-leave`}>
      <h2 id={`${title}-leave`} className="t-h3">{t.leaveTitle}</h2>
      <p className="party-sheet-line">{t.leaveLine}</p>
      <div className="party-sheet-actions">
        <Button variant="secondary" onClick={() => setSheet(null)} data-autofocus>{t.leaveNo}</Button>
        <Button pending={busy === "leave"} pendingLabel={t.leaveYes} onClick={() => room.leave()}>{t.leaveYes}</Button>
      </div>
    </Sheet>

    <Sheet open={sheet === "game" || sheet === "another"} onClose={() => setSheet(null)} labelledBy={`${title}-game`}>
      <h2 id={`${title}-game`} className="t-h3">{t.chooseGame}</h2>
      <div className="party-games">
        {PARTY_KINDS.map(kind => <button key={kind} type="button" className="party-game-row" data-game={PARTY_RULES[kind].game} aria-pressed={sheet === "game" ? kind === view.game : undefined} onClick={() => pick(kind)}>
          <PartyClay kind={kind} size={48} />
          <span><b>{sheet === "another" ? t.play(t.games[kind].name) : t.games[kind].name}</b><small>{t.games[kind].line}</small></span>
        </button>)}
      </div>
    </Sheet>

    <Sheet open={removing !== null} onClose={() => setRemoving(null)} labelledBy={`${title}-remove`}>
      <h2 id={`${title}-remove`} className="t-h3">{removing ? t.removeTitle(playerLabel(removing, t)) : ""}</h2>
      <p className="party-sheet-line">{t.removeLine}</p>
      <div className="party-sheet-actions">
        <Button variant="secondary" onClick={() => setRemoving(null)} data-autofocus>{t.removeNo}</Button>
        <Button onClick={() => { if (removing) room.remove(removing.id); setRemoving(null); }}>{t.removeYes}</Button>
      </div>
    </Sheet>
  </div>;
}
