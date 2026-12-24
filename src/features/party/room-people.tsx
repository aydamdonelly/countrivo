"use client";

/*
 * Who is in the room, in the three shapes the room has: a list while it waits, lanes while it races
 * (one line per player: name, progress, points; the reader's own in ember, sorted as the race stands),
 * and the wins so far once more than one round has been played.
 */
import { useText } from "@/i18n/context";
import { PARTY_SEATS } from "@/lib/party/games";
import { lanesFor, rankPlayers } from "@/lib/party/standing";
import type { PartyPlayerView } from "@/lib/party/types";
import { Crest } from "@/ui/crest";
import { Flag } from "@/ui/flag";
import { CloseIcon } from "@/ui/icons/close";
import { PARTY_TEXT, type PartyWords } from "./text";
import type { PartyRoomState } from "./use-party";

/** Lanes a phone shows above the board; a wide screen shows every player beside it. */
const PHONE_LANES = 4;

export function playerLabel(player: Pick<PartyPlayerView, "name"> | null | undefined, t: PartyWords): string {
  return player?.name ?? t.guest;
}

/** The flag a player chose for their name; without one the seed crest every person of the site wears. */
export function PlayerFlag({ player }: { player: Pick<PartyPlayerView, "iso2"> }) {
  return player.iso2 ? <Flag iso2={player.iso2} size="xs" alt="" eager /> : <span className="party-noflag" aria-hidden="true"><Crest path={null} size={18} /></span>;
}

function Lanes({ room }: { room: PartyRoomState }) {
  const t = useText(PARTY_TEXT);
  const { view } = room;
  const racing = view.players.filter(player => player.playing);
  const all = rankPlayers(racing);
  const near = new Set(lanesFor(racing, view.meId, PHONE_LANES).lanes.map(lane => lane.player.id));
  const far = Math.max(0, ...racing.map(player => player.position));
  // The scale grows in steps of ten, so a bar moves forward and is not pushed back by every answer of the leader.
  const scale = Math.max(10, Math.ceil((far + 1) / 10) * 10);
  const watching = view.players.filter(player => !player.playing);
  return <section className="party-people" data-face="lanes" aria-label={t.lanes}>
    <h2 className="party-people-head">{t.lanes}<small>{t.round(view.round)}</small></h2>
    <ol className="lanes">
      {all.map((player, index) => <li key={player.id} className="lane" data-me={player.id === view.meId || undefined} data-far={near.has(player.id) ? undefined : true} data-away={player.away || undefined}>
        <span className="lane-place num">{index + 1}</span>
        <span className="lane-name">{player.id === view.meId ? t.youLane : playerLabel(player, t)}</span>
        {/* How far along the questions (pale) and how many of them were right (full). */}
        <span className="lane-track" aria-hidden="true"><i className="lane-seen" style={{ transform: `scaleX(${Math.min(1, player.position / scale)})` }} /><i style={{ transform: `scaleX(${Math.min(1, player.correct / scale)})` }} /></span>
        <b className="lane-points num" key={player.correct}>{player.correct}</b>
      </li>)}
    </ol>
    {all.length > near.size ? <p className="lanes-more">{t.more(all.length - near.size)}</p> : null}
    {watching.length ? <p className="lanes-watching">{watching.map(player => playerLabel(player, t)).join(", ")}: {t.nextRound}</p> : null}
  </section>;
}

/** The room as a list. From the second round on it is sorted by round wins and shows them. */
function List({ room, onRemove }: { room: PartyRoomState; onRemove(player: PartyPlayerView): void }) {
  const t = useText(PARTY_TEXT);
  const { view, me } = room;
  const waiting = view.status !== "lobby";
  const scores = view.status === "finished";
  const rows = scores ? [...view.players].sort((a, b) => b.wins - a.wins || b.points - a.points || a.id - b.id) : view.players;
  return <section className="party-people" data-face="list" aria-label={scores ? t.sofar : t.inRoom}>
    <h2 className="party-people-head">{scores ? t.sofar : t.inRoom}<small className="num">{scores ? t.roundWins : t.seats(view.players.length, PARTY_SEATS)}</small></h2>
    <ol className="party-list">
      {rows.map(player => {
        const mine = player.id === view.meId;
        const tags = [mine ? t.you : null, player.host ? t.host : null, player.away ? t.away : null, waiting && !player.playing ? t.nextRound : null].filter(Boolean).join(" · ");
        return <li key={player.id} className="party-person" data-me={mine || undefined} data-away={player.away || undefined}>
          <PlayerFlag player={player} />
          <span className="party-person-name">{playerLabel(player, t)}</span>
          {tags ? <small>{tags}</small> : null}
          {scores ? <b className="party-person-wins num">{player.wins}</b> : null}
          {me?.host && !mine ? <button type="button" className="party-person-remove" aria-label={t.remove(playerLabel(player, t))} onClick={() => onRemove(player)}><CloseIcon size={18} /></button> : null}
        </li>;
      })}
    </ol>
  </section>;
}

export function RoomPeople({ room, onRemove }: { room: PartyRoomState; onRemove(player: PartyPlayerView): void }) {
  if (room.phase === "countdown" || room.phase === "race" || room.phase === "closing") return <Lanes room={room} />;
  return <List room={room} onRemove={onRemove} />;
}
