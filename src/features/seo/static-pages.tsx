import type { ReactNode } from "react";
import { Clay } from "@/ui/clay";
import { Link } from "@/ui/link";
import { PageMain } from "@/ui/page-main";
import { SiteFoot } from "@/ui/site-foot";
import { getDailyGames } from "@/lib/data/registry";
import { IMPRINT, SUPPORT_EMAIL } from "@/content/hubs";
import { gamePresentation } from "@/content/table";
import type { Locale, Localized } from "@/i18n/locale";
import { numberWord } from "@/ui/result-format";

/**
 * /about and /imprint in both languages. The two sides say the same thing section by section.
 * Every figure comes from the registry or the table, so a retuned target or a tenth game cannot
 * leave a stale sentence here.
 */

interface AboutText {
  title: string;
  description: string;
  sections: readonly { id?: string; h2: string; body: readonly ReactNode[] }[];
}

const target = (slug: string, locale: Locale) => gamePresentation(slug, locale)?.par ?? "";

function capital(word: string): string {
  return `${word[0].toUpperCase()}${word.slice(1)}`;
}

function aboutText(locale: Locale): AboutText {
  const count = getDailyGames().length;
  const word = capital(numberWord(count, locale) ?? String(count));
  if (locale === "de") return {
    title: "So funktioniert Countrivo",
    description: "Kostenlose tägliche Geografie-Spiele ohne Konto: wie Tagesspiele, Tagesziel, Serie und Bestenliste funktionieren und woher die Zahlen kommen.",
    sections: [
      { h2: "Jeden Tag ein Stück mehr von der Welt", body: [<>{word} kurze Geografie-Spiele, jeden Tag neu um Mitternacht in Berlin. Besetz ein Kabinett, folg den Entfernungen zum gesuchten Land, schätz die Größe eines Landes, misch eine Flaggenfarbe, vergleich zwei Länder, finde ein Land auf der Karte, schätz eine Zahl, ordne Länder Ranglisten zu oder erkenne Flaggen gegen die Uhr. Alle bekommen dieselben Spiele.</>] },
      { h2: "Ohne Konto", body: [<>Such dir ein Spiel aus und spiel los. Es gibt keine Anmeldung, kein Passwort und keine E-Mail. Am Ende kannst du einen Namen in die Bestenliste eintragen. Das ist freiwillig.</>] },
      { id: "week", h2: "Die Woche und der Ort der Woche", body: [<>Von Montag bis Donnerstag bringt dir jeder Tag, an dem du spielst, einen Hinweis auf einen gesuchten Ort. Von Freitag bis Sonntag rätst du einmal, welcher es ist. <Link href="/weekly">Zur Woche</Link>.</>] },
      { id: "party", h2: "Mit Freunden", body: [<>Mach einen Raum auf, gib den Code weiter und spielt dieselben Runden gegeneinander. Ein Raum braucht kein Konto und bleibt höchstens zwei Stunden offen. <Link href="/party">Raum aufmachen</Link>.</>] },
      { id: "teachers", h2: "Für Lehrkräfte", body: [
        <>Countrivo ist kostenlos und braucht kein Konto, eine Klasse kann also sofort anfangen: keine Registrierung, keine E-Mail, nichts zu installieren. Es läuft im Browser, auf Schul-Laptops, Chromebooks und Tablets genauso wie auf dem Handy.</>,
        <>Alle bekommen dieselben Tagesspiele. Eine Klasse kann also das <Link href="/games/geo-wordle">GeoWordle</Link> oder <Link href="/games/pinpoint">Pinpoint</Link> von heute spielen und danach vergleichen. <Link href="/practice">Üben</Link> geht unbegrenzt und berührt die Bestenliste nie. Tagesergebnisse stehen als Gast in der öffentlichen Bestenliste, niemand muss seinen Namen eingeben.</>,
      ] },
      { id: "par", h2: "Das Tagesziel", body: [<>Jedes Spiel hat ein festes Tagesziel: ein Ergebnis, mit dem du zufrieden sein kannst. Bei Country Draft sind es {target("country-draft", locale)} Punkte, bei Higher or Lower {target("higher-or-lower", locale)} und bei Flag Quiz {target("flag-quiz", locale)}. Bei GeoWordle und Blind Pick ist weniger besser.</>] },
      { id: "streak", h2: "Deine Serie, auf diesem Gerät", body: [<>Spiel jeden Tag mindestens ein Tagesspiel zu Ende, dann wächst deine Serie. Dein Fortschritt gehört zu diesem Browser. Auf der Seite <Link href="/you">Du</Link> nimmst du ihn mit einem einmaligen Code auf ein anderes Gerät mit. Wer den Speicher des Browsers löscht oder dort „Meinen Namen und meine Ergebnisse löschen“ wählt, fängt neu an.</>] },
      { id: "fair", h2: "Eine Bestenliste zum Spaß", body: [<>Tagesergebnisse werden auf dem Server nachgespielt und gezählt. Jedes Gerät hat ein Ergebnis pro Spiel und Tag. Das verhindert erfundene Ergebnisse; es verhindert nicht, dass jemand nachschlägt oder ein zweites Gerät nimmt. Es ist ein freundlicher Vergleich, kein Wettbewerb um Preise.</>] },
      { h2: "Weiter entdecken", body: [<>Die <Link href="/countries">Länderseiten</Link> (auf Englisch) verbinden Zahlen, Nachbarn und bekannte Menschen. <Link href="/practice">Üben</Link> gibt dir neue Runden, ohne die Bestenliste des Tages zu ändern. <Link href="/archive">Frühere Tage</Link> kannst du nachspielen, sobald sie vorbei sind.</>] },
      { h2: "Quellen und was Zahlen bedeuten", body: [<>Jede Zahl hat eine Quelle und ein Jahr. Manche Datensätze decken weniger Länder ab als andere. Ein hoher Platz beschreibt eine Zahl und ist kein Urteil über die Menschen, die dort leben. <Link href="/sources">Methoden und Einschränkungen (auf Englisch)</Link>.</>] },
      { id: "facts", h2: "Countrivo in Kürze", body: [
        <>{word} tägliche Geografie-Spiele und zwei Übungsspiele, im Browser und auf dem iPhone, auf Deutsch und Englisch. Kostenlos, ohne Werbung, ohne Konto. Entwickelt von einer Person in Deutschland, online seit 2026.</>,
        <>Die Spiele: {getDailyGames().map(game => game.title).join(", ")}. Alle bekommen dieselben Aufgaben; sie wechseln um Mitternacht, Berliner Zeit.</>,
        <>Für Artikel: Jede Spielseite hat ein Vorschaubild in 1200 x 630. Bildschirmfotos gibt es auf Anfrage über <Link href="/support">Hilfe</Link>.</>,
      ] },
    ],
  };
  return {
    title: "How Countrivo works",
    description: "Free daily geography games with no account: how the daily games, targets, streaks and the leaderboard work, and where the numbers come from.",
    sections: [
      { h2: "A little more of the world", body: [<>{word} short geography games, new every day at midnight Berlin time. Draft a cabinet, follow distance clues, size a country by eye, mix a flag colour, compare two countries, place a country on a map, estimate a number, match countries to rankings, or name flags against the clock. Everyone gets the same daily games.</>] },
      { h2: "No accounts", body: [<>Open a game and play. There is no login, password or email to remember. When you finish, you can put a name on the leaderboard. Adding your name is optional.</>] },
      { id: "week", h2: "The week and its place", body: [<>From Monday to Thursday, every day you play opens one clue to a hidden place. From Friday to Sunday you get one guess at it. <Link href="/weekly">See this week</Link>.</>] },
      { id: "party", h2: "With friends", body: [<>Open a room, pass on its code and play the same rounds against each other. A room needs no account and stays open for at most two hours. <Link href="/party">Open a room</Link>.</>] },
      { id: "teachers", h2: "For teachers", body: [
        <>Countrivo is free and needs no account, so a class can start playing straight away: no sign-up, no email and nothing to install. It runs in the web browser, so it works on school laptops, Chromebooks and tablets as well as phones.</>,
        <>Everyone gets the same daily games, so a class can play today’s <Link href="/games/geo-wordle">GeoWordle</Link> or <Link href="/games/pinpoint">Pinpoint</Link> and compare answers afterwards. <Link href="/practice">Practice</Link> is unlimited and never touches the leaderboard. Daily results appear on the public leaderboard as Guest, so students never need to enter their own name.</>,
      ] },
      { id: "par", h2: "A target for the day", body: [<>Every game has a fixed target for the day: a result you can be pleased with. Country Draft has a target of {target("country-draft", locale)}, Higher or Lower {target("higher-or-lower", locale)} and Flag Quiz {target("flag-quiz", locale)}. In GeoWordle and Blind Pick, fewer is better.</>] },
      { id: "streak", h2: "Your streak, on this device", body: [<>Finish at least one daily game on consecutive days to keep your streak. Your progress belongs to this browser. On the <Link href="/you">You</Link> page a one-time code moves it to another device. Clearing the browser’s storage or choosing “Delete my name and results” there starts over.</>] },
      { id: "fair", h2: "A leaderboard for the fun of it", body: [<>Daily results are replayed and scored on the server. Each device gets one result per game and day. That stops fabricated scores; it cannot stop someone looking up facts or using another device. This is a friendly comparison, not a prize competition.</>] },
      { h2: "Keep exploring", body: [<><Link href="/countries">Country pages</Link> connect statistics, neighbours and real people. <Link href="/practice">Practice</Link> gives you fresh rounds without changing the daily leaderboard. <Link href="/archive">Past days</Link> open after their day closes.</>] },
      { h2: "Sources, and what numbers mean", body: [<>Every statistic has a source and year. Some datasets cover fewer countries than others. A high rank describes a number, not a judgement about the people who live there. <Link href="/sources">Read the methods and caveats</Link>.</>] },
      { id: "facts", h2: "Countrivo in short", body: [
        <>{word} daily geography games and two practice drills, on the web and on iPhone, in English and German. Free, no ads, no account. Made by one developer in Germany, online since 2026.</>,
        <>The games: {getDailyGames().map(game => game.title).join(", ")}. Everyone gets the same boards; they change at midnight, Berlin time.</>,
        <>For articles: every game page carries a share picture of 1200 x 630. Screenshots on request through <Link href="/support">Support</Link>.</>,
      ] },
    ],
  };
}

export const ABOUT_META: Localized<{ title: string; description: string }> = {
  en: { title: aboutText("en").title, description: aboutText("en").description },
  de: { title: aboutText("de").title, description: aboutText("de").description },
};

export function AboutPage({ locale }: { locale: Locale }) {
  const text = aboutText(locale);
  return <><PageMain>
    <div className="system-page">
      <Clay object="cl-24" state="americas" alternate="afreu" />
      <h1 className="t-h1">{text.title}</h1>
      {text.sections.map(section => <section key={section.h2} id={section.id}>
        <h2 className="t-h2">{section.h2}</h2>
        {section.body.map((paragraph, index) => <p key={index} className="t-body">{paragraph}</p>)}
      </section>)}
    </div>
    </PageMain><SiteFoot />
  </>;
}

export function ImprintPage({ locale }: { locale: Locale }) {
  const t = IMPRINT[locale];
  return <><PageMain>
    <div className="system-page">
      <h1 className="t-h1">{t.h1}</h1>
      <section><h2 className="t-h2">{t.operator}</h2><p className="t-body">Adam Kahirov<br />Lily-Braun-Straße 27<br />12619 Berlin<br />{t.country}</p></section>
      <section><h2 className="t-h2">{t.contact}</h2><p className="t-body"><a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a></p></section>
      <section><h2 className="t-h2">{t.responsible}</h2><p className="t-body">{t.responsibleLine}</p></section>
    </div>
    </PageMain><SiteFoot />
  </>;
}
