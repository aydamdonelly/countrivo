"use client";

/* The end of a round: who won and by how much, everybody's points and best moment, the reader's row in ember. */
import { useText } from "@/i18n/context";
import { rankPlayers } from "@/lib/party/standing";
import { Clay } from "@/ui/clay";
import { PlayerFlag, playerLabel } from "./room-people";
import { PARTY_TEXT } from "./text";
import type { PartyRoomState } from "./use-party";

const PLACE_CLAY = ["cl-20", "cl-21", "cl-22"] as const;

export function RoomPodium({ room }: { room: PartyRoomState }) {
  const t = useText(PARTY_TEXT);
  const { view, me } = room;
  const ranked = rankPlayers(view.players.filter(player => player.playing));
  // The winner as the database decided it; if they have left since, the best who is still here leads the list.
  const winner = ranked.find(player => player.id === view.winnerId) ?? (ranked[0] && ranked[0].correct > 0 ? ranked[0] : null);
  const mine = ranked.findIndex(player => player.id === view.meId);
  const second = ranked[1];
  const unit = t.games[view.game].unit;

  const headline = !winner ? t.nobody : winner.id === view.meId ? t.youWin(unit(winner.correct)) : t.wins(playerLabel(winner, t), unit(winner.correct));
  let line = "";
  if (!me?.playing) line = t.watched;
  else if (!winner) line = "";
  else if (mine === 0) line = second ? t.lead1(winner.correct - second.correct, playerLabel(second, t)) : t.alone;
  else if (mine > 0) {
    const ahead = ranked[mine - 1];
    line = t.place(mine + 1, ahead.correct - ranked[mine].correct, playerLabel(ahead, t));
  }
  // Level at the top and the reader is neither of the two: say why one of them stands first.
  if (winner && second && second.correct === winner.correct && mine > 1) line = `${t.tie(winner.correct, playerLabel(winner, t))} ${line}`;

  return <div className="party-stage pp">
    <div className="pp-head">
      <Clay object="cl-25" sizes="96px" loading="eager" />
      <div><h2>{headline}</h2>{line ? <p>{line}</p> : null}</div>
    </div>
    <ol className="pp-rows">
      {ranked.map((player, index) => <li key={player.id} className="pp-row" data-me={player.id === view.meId || undefined}>
        <span className="pp-place num">{index + 1}</span>
        {index < 3 && player.correct > 0 ? <Clay object={PLACE_CLAY[index]} sizes="28px" loading="eager" className="pp-mark" /> : <span className="pp-mark" aria-hidden="true" />}
        <PlayerFlag player={player} />
        <span className="pp-who">
          <span className="pp-name">{player.id === view.meId ? `${playerLabel(player, t)} (${t.you})` : playerLabel(player, t)}</span>
          {player.moment ? <small>{t.moment(player.moment)}</small> : null}
        </span>
        <b className="num">{player.correct}</b>
      </li>)}
    </ol>
  </div>;
}
