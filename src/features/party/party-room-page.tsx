/*
 * /party/CODE: the room. Somebody who is in it gets the room as it stands right now in the first HTML
 * (lobby, running race or podium); somebody who is not gets the door with one field; a code that leads
 * nowhere gets a calm page with the way on. Never indexed: a code is a private address.
 */
import type { Metadata } from "next";
import type { ReactNode } from "react";
import type { Locale } from "@/i18n/locale";
import { readPartyCode } from "@/lib/party/code";
import { PARTY_RULES, PARTY_SEATS } from "@/lib/party/games";
import { buildPageMetadata } from "@/lib/seo/page-metadata";
import { lookAtParty, rememberedPartyName } from "@/server/party";
import { PageMain } from "@/ui/page-main";
import { PartyClay } from "./game-picker";
import { PartyJoin } from "./party-join";
import { PartyCodeEntry } from "./party-open";
import { PartyClosed, PartyRoom } from "./party-room";
import { partyText } from "./text";
import "./party.css";

export function partyRoomMetadata(locale: Locale): Metadata {
  const t = partyText(locale);
  return { ...buildPageMetadata({ path: "/party", locale, title: t.title, description: t.lead, image: "site", noindex: true }), alternates: undefined };
}

export async function PartyRoomPage({ locale, code: given }: { locale: Locale; code: string }): Promise<ReactNode> {
  const t = partyText(locale);
  const code = readPartyCode(given);
  const look = code ? await lookAtParty(code, locale) : { kind: "error" as const, error: "not_found" as const };

  if (look.kind === "room") return <PageMain className="party-page"><PartyRoom key={look.view.code} initial={look.view} /></PageMain>;

  if (look.kind === "error") {
    return <PageMain className="party-page">
      <PartyClosed error={look.error} code={code ?? undefined} />
      {look.error === "not_found" ? <div className="party-closed-entry"><PartyCodeEntry /></div> : null}
    </PageMain>;
  }

  const { door } = look;
  if (door.count >= PARTY_SEATS) return <PageMain className="party-page"><PartyClosed error="full" code={door.code} /></PageMain>;
  const known = await rememberedPartyName();
  const words = t.games[door.game];
  return <PageMain className="party-page">
    <section className="party-door" data-game={PARTY_RULES[door.game].game}>
      <div className="party-door-band">
        <PartyClay kind={door.game} size={40} />
        <b>{words.name}</b>
        <p className="party-door-code" aria-label={`${t.roomCode} ${door.code.split("").join(" ")}`}>{door.code.split("").map((letter, index) => <b key={index} aria-hidden="true">{letter}</b>)}</p>
      </div>
      <div className="party-door-body">
        <h1 className="t-h2">{t.doorTitle(door.host)}</h1>
        <p>{door.status === "running" ? t.doorRunning : t.doorLine(words.line, door.count)}</p>
        <PartyJoin code={door.code} name={known.name} place={known.place} />
      </div>
    </section>
  </PageMain>;
}
