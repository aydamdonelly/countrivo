/*
 * /party: the way into a room and, below it, what a room is, for somebody who searched for a geography
 * game to play with friends. The form stands complete in the first HTML.
 */
import type { Metadata } from "next";
import type { ReactNode } from "react";
import type { Locale, Localized } from "@/i18n/locale";
import { buildPageMetadata } from "@/lib/seo/page-metadata";
import { rememberedPartyName } from "@/server/party";
import { Clay } from "@/ui/clay";
import { ChevronRightIcon } from "@/ui/icons/chevron-right";
import { NavigationLink } from "@/ui/navigation-link";
import { PageMain } from "@/ui/page-main";
import { SiteFoot } from "@/ui/site-foot";
import { PartyCodeEntry, PartyOpen } from "./party-open";
import { partyText } from "./text";
import "./party.css";

interface Article {
  seoTitle: string;
  seoDescription: string;
  what: { title: string; body: string };
  how: { title: string; steps: readonly string[] };
  games: { title: string };
  gameBody: Readonly<Record<"flags" | "higher" | "capitals", string>>;
  know: { title: string; items: readonly (readonly [string, string])[] };
}

const ARTICLE: Localized<Article> = {
  en: {
    seoTitle: "Geography Game with Friends: Free Party Rooms",
    seoDescription: "Open a room, send a four-letter code and race your friends through flags, capitals or Higher or Lower. Up to 12 players at the same time. Free, no account.",
    what: {
      title: "A geography game to play with friends",
      body: "A party room turns a quick geography quiz into a race. One of you opens a room and gets a code of four letters. The others open the link or type the code, pick a name and are in. Nothing to install, and nobody needs an account.",
    },
    how: {
      title: "How a round works",
      steps: [
        "Open a room, choose one of three games and send the link or read out the code.",
        "Start when everybody is in. After a short countdown every screen shows the same question at the same moment.",
        "Answer as many as you can before the clock runs out. The lanes show who is ahead while you play.",
        "See the podium, then play again in the same room with new questions, or switch the game.",
      ],
    },
    games: { title: "Three games for a room" },
    gameBody: {
      flags: "Sixty seconds, a flag and four names. The best one to start with: a picture needs no explaining, so children and grandparents play on level terms.",
      higher: "Seventy-five seconds on one number, such as population or area. Is the next country higher or lower than the one before? A wrong call costs four seconds, so a blind guess is slower than thinking.",
      capitals: "Ninety seconds. A country is named and you pick its capital from four cities.",
    },
    know: {
      title: "Good to know",
      items: [
        ["How many can play?", "Up to twelve in one room, on any mix of phones, tablets and computers."],
        ["Do we have to be in the same place?", "No. Everybody gets the same questions at the same time, so it works on one sofa, in a classroom or on a video call."],
        ["What if somebody is late?", "They can come in at any time, watch the running round and play from the next one."],
        ["Does a room count for the daily leaderboards?", "No. A room has its own questions and its own scores. The nine daily games and your streak stay as they are."],
        ["How long does a room stay open?", "Two hours. After that you open a new one."],
        ["What does it cost?", "Nothing. No ads, no account."],
      ],
    },
  },
  de: {
    seoTitle: "Geografie-Quiz mit Freunden: kostenlose Party-Räume",
    seoDescription: "Raum aufmachen, Code verschicken und mit Freunden um Flaggen, Hauptstädte oder Higher or Lower spielen. Bis zu 12 Leute. Kostenlos, ohne Konto.",
    what: {
      title: "Ein Geografie-Quiz für Freunde",
      body: "Ein Party-Raum macht aus einem kurzen Geografie-Quiz ein Rennen. Eine Person macht den Raum auf und bekommt einen Code aus vier Buchstaben. Die anderen öffnen den Link oder tippen den Code ein, wählen einen Namen und sind drin. Nichts zu installieren, und niemand braucht ein Konto.",
    },
    how: {
      title: "So läuft eine Runde",
      steps: [
        "Mach einen Raum auf, such eins von drei Spielen aus und schick den Link oder sag den Code an.",
        "Starte, wenn alle da sind. Nach einem kurzen Countdown zeigen alle Bildschirme im selben Moment dieselbe Frage.",
        "Beantworte so viele, wie du schaffst, bevor die Uhr abläuft. Die Bahnen zeigen beim Spielen, wer vorn liegt.",
        "Schaut aufs Podium und spielt im selben Raum noch einmal mit neuen Fragen, oder wechselt das Spiel.",
      ],
    },
    games: { title: "Drei Spiele für einen Raum" },
    gameBody: {
      flags: "Sechzig Sekunden, eine Flagge und vier Namen. Das beste Spiel für den Anfang: Ein Bild muss niemand erklären, also spielen Kinder und Großeltern auf Augenhöhe.",
      higher: "Fünfundsiebzig Sekunden zu einer Zahl, etwa Bevölkerung oder Fläche. Liegt das nächste Land höher oder niedriger als das davor? Ein Fehler kostet vier Sekunden, also ist blindes Raten langsamer als Nachdenken.",
      capitals: "Neunzig Sekunden. Ein Land wird genannt, und du findest seine Hauptstadt unter vier Städten.",
    },
    know: {
      title: "Gut zu wissen",
      items: [
        ["Wie viele können mitspielen?", "Bis zu zwölf in einem Raum, egal ob am Handy, Tablet oder Rechner."],
        ["Müssen wir am selben Ort sein?", "Nein. Alle bekommen zur selben Zeit dieselben Fragen. Das geht auf einem Sofa, im Klassenzimmer oder im Videoanruf."],
        ["Und wenn jemand zu spät kommt?", "Reinkommen geht jederzeit: bei der laufenden Runde zuschauen und ab der nächsten mitspielen."],
        ["Zählt ein Raum für die täglichen Bestenlisten?", "Nein. Ein Raum hat eigene Fragen und eigene Punkte. Die neun Spiele des Tages und deine Serie bleiben, wie sie sind."],
        ["Wie lange bleibt ein Raum offen?", "Zwei Stunden. Danach macht ihr einen neuen auf."],
        ["Was kostet das?", "Nichts. Keine Werbung, kein Konto."],
      ],
    },
  },
};

export function partyPageMetadata(locale: Locale): Metadata {
  const article = ARTICLE[locale];
  return buildPageMetadata({ path: "/party", locale, title: article.seoTitle, description: article.seoDescription, image: "site" });
}

export async function PartyPage({ locale }: { locale: Locale }): Promise<ReactNode> {
  const t = partyText(locale);
  const article = ARTICLE[locale];
  const known = await rememberedPartyName();
  const jsonLd = { "@context": "https://schema.org", "@type": "FAQPage", inLanguage: locale,
    mainEntity: article.know.items.map(([question, answer]) => ({ "@type": "Question", name: question, acceptedAnswer: { "@type": "Answer", text: answer } })) };
  return <>
    <PageMain className="party-page">
      <section className="party-hero">
        <div className="party-hero-copy">
          <Clay object="cl-25" sizes="(min-width: 1024px) 200px, 88px" loading="eager" className="party-hero-clay" />
          <h1 className="t-h1">{t.title}</h1>
          <p className="party-lead">{t.lead}</p>
          <p className="party-note">{t.note}</p>
        </div>
        <div className="party-entry">
          <PartyOpen name={known.name} place={known.place} />
          <PartyCodeEntry />
        </div>
      </section>
      <article className="party-article">
        <section>
          <h2 className="t-h2">{article.what.title}</h2>
          <p>{article.what.body}</p>
        </section>
        <section>
          <h2 className="t-h3">{article.how.title}</h2>
          <ol className="party-steps">{article.how.steps.map((step, index) => <li key={index}><b className="num">{index + 1}</b><span>{step}</span></li>)}</ol>
        </section>
        <section>
          <h2 className="t-h3">{article.games.title}</h2>
          <dl className="party-facts">
            {(["flags", "higher", "capitals"] as const).map(kind => <div key={kind}><dt>{t.games[kind].name}</dt><dd>{article.gameBody[kind]}</dd></div>)}
          </dl>
        </section>
        <section>
          <h2 className="t-h3">{article.know.title}</h2>
          <dl className="party-facts">
            {article.know.items.map(([question, answer]) => <div key={question}><dt>{question}</dt><dd>{answer}</dd></div>)}
          </dl>
        </section>
        <NavigationLink href="/" className="party-today"><span><b>{t.today}</b><small>{t.todayLine}</small></span><ChevronRightIcon size={20} /></NavigationLink>
      </article>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
    </PageMain>
    <SiteFoot feedback={false} />
  </>;
}
