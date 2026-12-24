/**
 * Copy for the four hubs and the three legal pages (blueprint 7.2, 7.8, 7.10, 7.12,
 * 7.18). The lists-hub intro is verbatim from the deleted /lists page; the games-hub FAQ
 * is verbatim except the "daily challenge" wording (blueprint 10.1); the countries-hub
 * intro is new copy in the voice of section 10. Every number on a hub is computed from
 * the data at render, so nothing here states a count: the countries hub takes its two as arguments.
 */
import type { Localized } from "@/i18n/locale";

/* ── /countries ──────────────────────────────────────────────────────────── */

export const COUNTRIES_HUB = {
  // The page counts both from the data, so the title says what the page says under its heading.
  title: (countries: number, territories: number) => `${countries} Countries and ${territories} Territories: Flags & Capitals`,
  description: (countries: number, territories: number) =>
    `${countries} countries and ${territories} territories with flag, capital, continent and world rankings. Search, filter and compare.`,
  h1: "Countries",
  searchPlaceholder: "Search a country or capital",
} as const;

/* ── /categories ─────────────────────────────────────────────────────────── */

export const CATEGORIES_HUB = {
  title: "World Rankings by Statistic: Population, GDP, Area",
  description:
    "Compare countries by population, GDP, area, life expectancy, tourism, forest cover and more. Every ranking names its source and year.",
  h1: "Rankings",
} as const;

/* ── /lists ──────────────────────────────────────────────────────────────── */

export const LISTS_HUB = {
  title: "Country Lists & Rankings",
  description:
    "Explore curated country lists and rankings: largest countries, most populated nations, richest economies, and countries by continent.",
  h1: "Country lists",
} as const;

/** Verbatim from the deleted /lists page. */
export const LISTS_INTRO: readonly string[] = [
  "Explore countries by size, population, geography and other statistics. Each ranking shows its source and reference year. Missing values are left out, so coverage varies by statistic.",
  "Whether you are researching for school, settling a debate, or just curious about the world, these rankings give you a clear, sortable view of how countries compare on the metrics that matter most.",
];

/* ── /privacy, /terms, /support, /imprint ────────────────────────────────── */

/*
 * The legal pages in English and German. The two sides say the same thing, section by section:
 * a change to one is a change to both. The English addresses /privacy, /terms and /support are the
 * ones the App Store listing names; they stay. What is new on 24 December 2026 is said plainly in
 * both: the weekly guess, party rooms, the one-time code that moves a device, and the cookies for
 * the language and for first instructions.
 */

interface LegalSection {
  h2: string;
  paragraphs: readonly string[];
}

export interface LegalPageCopy {
  title: string;
  description: string;
  h1: string;
  lead: string;
  sections: readonly LegalSection[];
  /** The line before the address at the foot: `Questions go to`. */
  mail: string;
}

export const SUPPORT_EMAIL = "countrivo@gmail.com";

export const PRIVACY: Localized<LegalPageCopy> = {
  en: {
    title: "Privacy", description: "What Countrivo stores about your device and your games, for how long, and how to forget this device.", h1: "Privacy", lead: "Play without an account. Results save automatically, without a name unless you add one.", mail: "Questions go to",
    sections: [
      {h2: "Who operates Countrivo", paragraphs: ["Adam Kahirov, Lily-Braun-Straße 27, 12619 Berlin, Germany. Contact: countrivo@gmail.com."]},
      {h2: "Your device and games", paragraphs: ["A necessary browser cookie identifies this device so we can resume games and keep one daily result per game. It is protected against modification. We store game actions, results, dates and the name you choose, if you choose one. Progress and streaks also use necessary browser storage. Clearing storage may lose access to this device's results."]},
      {h2: "Your public name", paragraphs: ["A finished daily game is listed on that day's leaderboard, as Guest until you add a name. You can optionally choose a name and a country. The displayed name, optional country, score, game and date are public. Practice results are saved but stay outside the public daily leaderboard. Today's name can be changed or removed from your result screen on the same device. For an older result, use “Delete my name and results” or contact us. Other players see full run details only after that day has ended. Do not put private contact details in your name."]},
      {h2: "This week's place", paragraphs: ["From Friday to Sunday you can guess the place of the week once. We store that one guess with this device's identifier and the week, so that we can show you the answer and how this week's players did. Which clues are open follows from the days on which this device finished a daily game; nothing else is stored for it. “Delete my name and results” removes the guess."]},
      {h2: "Playing with friends", paragraphs: ["A party room has a short code and stays open for at most two hours. While it is open we store which devices are in it, the name each player enters for the room and the results of its rounds. Everyone in the room sees these names and results. After the room has closed it is deleted with all names and results, usually within a day and at the latest with the daily cleanup."]},
      {h2: "Moving to another device", paragraphs: ["On the You page, “Show my code” gives you a one-time code that moves your results and your name to another device. You enter it there under “I have a code”. We store only a hash of the code, never the code itself. It works once and expires after ten minutes."]},
      {h2: "Your feedback", paragraphs: ["New posts submitted through the public feedback board are anonymous and visible to everyone. The message, game or site context, date and vote totals are public; no name or device identifier is shown. We privately use the existing browser identifier to save your upvote or downvote, prevent duplicate votes and safely retry submissions. Older messages submitted as private are not automatically published. Do not include personal contact details or sensitive information in a public post. “Delete my name and results” removes this device's public posts, private feedback and votes; you can also contact countrivo@gmail.com to request deletion."]},
      {h2: "Protecting players", paragraphs: ["To limit repeated naming and reports, too many guesses of this week's place from one network, the guessing of room codes and of codes for moving a device, we store a daily salted hash of the request's network address. The hash changes each day; the raw address is not stored in our game tables. A feedback report stores the post, a predefined reason, your device identifier, the daily network hash and its review status. These reports are private to the operator. Public feedback has an automated offensive-language check, which is not a substitute for reviewing reports. With “Report or block” you can report a post or a name, or hide an author's feedback and leaderboard entries on your browser. We may hide posts or prevent an abusive device from publishing feedback and names. A moderation ban identifier may remain after saved results are removed, for as long as needed to prevent repeated abuse and handle appeals."]},
      {h2: "Analytics and hosting", paragraphs: ["Vercel hosts the site and provides aggregate, cookieless web analytics and performance measurements. Supabase stores game records and private usage statistics. We reuse the existing device identifier to understand page navigation, game starts and accepted actions, completions, leaderboard controls, sharing and the feedback flow. Interaction events contain only predefined categories, never typed guesses, player names, feedback messages, full URLs or network addresses. A small pending event queue uses this tab's session storage and retries after play or typing has settled. No extra tracking cookie is created. These services also process technical request information to deliver and protect the site. Countrivo has no advertising trackers."]},
      {h2: "How long we keep data", paragraphs: ["Saved game records remain available for daily locks, your progress and the archive until you remove them with “Delete my name and results” or request deletion. After 90 days, usage events are removed by a daily cleanup that runs when new usage data arrives or administration is opened. “Delete my name and results” removes this device's usage events as well as its saved games and feedback. A party room closes two hours after it was opened and is then deleted with its names and results by the same daily cleanup. A code for moving a device expires after ten minutes. Reports, abuse-prevention records and historical account records are kept only while needed for their stated purpose or a legal requirement. We review moderation records when handling reports and appeals. Browser activity, streak, language and game instruction cookies expire after one year; the necessary device cookie expires after two years unless cleared earlier."]},
      {h2: "Sharing and reminders", paragraphs: ["Sharing a challenge exposes only its game, date, version and score, not your device identifier or answers. Anyone with its link can see that score. A calendar reminder is an optional file you choose to import into your own calendar; Countrivo does not receive your calendar or email address through this feature. In the iOS app you can turn on a daily reminder. We then store the app’s notification token, your time zone, your language and the date of the last reminder, and send at most one notification a day, in the morning around eight o’clock your time, unless this device has already played. Turn it off in iOS Settings or with “Delete my name and results”."]},
      {h2: "Historical accounts", paragraphs: ["Earlier versions offered accounts. New games no longer require or offer login. Historical account records remain in a separate database; email countrivo@gmail.com to ask about access or deletion of those records."]},
      {h2: "Your choices", paragraphs: ["Use “Delete my name and results” below to remove this device's saved games, names, weekly guesses, feedback posts, votes, usage events and reports it submitted, along with its block relationships and Countrivo browser storage. Reports and votes attached to its deleted feedback posts are also removed. This does not remove retained moderation-ban identifiers, historical account records or hosting-provider records. Contact us to request information, correction or deletion of personal data. You may also complain to a data protection authority."]},
      {h2: "Cookies", paragraphs: ["Countrivo uses necessary cookies for this device, daily progress and the streak. One cookie remembers your language, or that you closed the hint that offers the other language. Others remember that you have seen the first instructions of a game, so they stop showing. We do not use advertising cookies. Your browser can block or clear cookies, but daily progress and saved results may then be unavailable."]},
    ],
  },
  de: {
    title: "Datenschutz", description: "Was Countrivo über dein Gerät und deine Spiele speichert, wie lange, und wie du dieses Gerät vergessen lässt.", h1: "Datenschutz", lead: "Spielen ohne Konto. Ergebnisse werden automatisch gespeichert, ohne Namen, solange du keinen einträgst.", mail: "Fragen an",
    sections: [
      {h2: "Wer Countrivo betreibt", paragraphs: ["Adam Kahirov, Lily-Braun-Straße 27, 12619 Berlin, Deutschland. Kontakt: countrivo@gmail.com."]},
      {h2: "Dein Gerät und deine Spiele", paragraphs: ["Ein notwendiges Cookie im Browser erkennt dieses Gerät wieder, damit wir Spiele fortsetzen und pro Spiel ein Tagesergebnis führen können. Es ist gegen Veränderung geschützt. Wir speichern Spielzüge, Ergebnisse, das Datum und den Namen, falls du einen einträgst. Fortschritt und Serie nutzen außerdem notwendigen Speicher im Browser. Wenn du diesen Speicher löschst, kann der Zugang zu den Ergebnissen dieses Geräts verloren gehen."]},
      {h2: "Dein öffentlicher Name", paragraphs: ["Ein beendetes Tagesspiel steht in der Bestenliste dieses Tages, als Gast, bis du einen Namen einträgst. Du kannst freiwillig einen Namen und ein Land wählen. Der angezeigte Name, das freiwillige Land, das Ergebnis, das Spiel und das Datum sind öffentlich. Ergebnisse aus dem Üben werden gespeichert, stehen aber nicht in der öffentlichen Bestenliste des Tages. Den Namen von heute kannst du auf demselben Gerät im Ergebnis ändern oder entfernen. Für ein älteres Ergebnis nimm „Meinen Namen und meine Ergebnisse löschen“ oder schreib uns. Andere sehen die Einzelheiten einer Runde erst, wenn der Tag vorbei ist. Schreib keine privaten Kontaktdaten in deinen Namen."]},
      {h2: "Der Ort der Woche", paragraphs: ["Von Freitag bis Sonntag kannst du einmal raten, welcher Ort in dieser Woche gesucht ist. Wir speichern diesen einen Tipp mit der Kennung dieses Geräts und der Woche, damit wir dir die Lösung zeigen können und wie die anderen in dieser Woche lagen. Welche Hinweise offen sind, ergibt sich aus den Tagen, an denen dieses Gerät ein Tagesspiel beendet hat; dafür wird nichts weiter gespeichert. „Meinen Namen und meine Ergebnisse löschen“ löscht auch diesen Tipp."]},
      {h2: "Mit Freunden spielen", paragraphs: ["Ein Raum hat einen kurzen Code und bleibt höchstens zwei Stunden offen. Solange er offen ist, speichern wir, welche Geräte darin sind, den Namen, den jede Person für den Raum eingibt, und die Ergebnisse seiner Runden. Alle im Raum sehen diese Namen und Ergebnisse. Ist der Raum geschlossen, wird er mit allen Namen und Ergebnissen gelöscht, meist innerhalb eines Tages und spätestens mit der täglichen Bereinigung."]},
      {h2: "Auf ein anderes Gerät umziehen", paragraphs: ["Auf der Seite „Du“ bekommst du mit „Meinen Code zeigen“ einen einmaligen Code, der deine Ergebnisse und deinen Namen auf ein anderes Gerät bringt. Dort gibst du ihn unter „Ich habe einen Code“ ein. Wir speichern nur einen Hash des Codes, nie den Code selbst. Er gilt einmal und läuft nach zehn Minuten ab."]},
      {h2: "Dein Feedback", paragraphs: ["Neue Beiträge im öffentlichen Feedback sind anonym und für alle sichtbar. Der Text, das Spiel oder der Bereich der Seite, das Datum und die Summen der Stimmen sind öffentlich; ein Name oder eine Gerätekennung wird nicht gezeigt. Intern nutzen wir die vorhandene Kennung des Browsers, um deine Stimme dafür oder dagegen zu speichern, doppelte Stimmen zu verhindern und Einsendungen sicher zu wiederholen. Ältere Nachrichten, die privat eingesandt wurden, werden nicht automatisch veröffentlicht. Schreib keine persönlichen Kontaktdaten oder sensiblen Angaben in einen öffentlichen Beitrag. „Meinen Namen und meine Ergebnisse löschen“ löscht auch die öffentlichen Beiträge, das private Feedback und die Stimmen dieses Geräts; du kannst die Löschung auch über countrivo@gmail.com verlangen."]},
      {h2: "Schutz der Spielenden", paragraphs: ["Um wiederholtes Benennen und Melden, zu viele Tipps zum Ort der Woche aus einem Netz und das Erraten von Raum- und Umzugscodes zu begrenzen, speichern wir einen täglich neu gesalzenen Hash der Netzwerkadresse der Anfrage. Der Hash ändert sich jeden Tag; die Adresse selbst steht nicht in unseren Spieltabellen. Eine Meldung zu einem Feedback speichert den Beitrag, einen vorgegebenen Grund, deine Gerätekennung, den täglichen Netzwerk-Hash und den Stand der Prüfung. Diese Meldungen sieht nur der Betreiber. Öffentliches Feedback wird automatisch auf beleidigende Sprache geprüft; das ersetzt die Prüfung von Meldungen nicht. Mit „Melden oder ausblenden“ kannst du einen Beitrag oder einen Namen melden oder das Feedback und die Bestenlisten-Einträge einer Person in deinem Browser ausblenden. Wir können Beiträge ausblenden oder einem Gerät, das missbraucht, das Veröffentlichen von Feedback und Namen sperren. Die Kennung einer solchen Sperre kann bestehen bleiben, nachdem gespeicherte Ergebnisse gelöscht wurden, so lange, wie es nötig ist, um wiederholten Missbrauch zu verhindern und Einsprüche zu bearbeiten."]},
      {h2: "Statistik und Hosting", paragraphs: ["Vercel betreibt die Seite und liefert zusammengefasste Besuchsstatistik ohne Cookies sowie Leistungsmessungen. Supabase speichert die Spieldaten und private Nutzungsstatistik. Wir verwenden die vorhandene Gerätekennung, um Seitenwechsel, Spielstarts und angenommene Züge, beendete Spiele, die Bedienung der Bestenliste, das Teilen und den Weg durchs Feedback zu verstehen. Solche Ereignisse enthalten nur vorgegebene Kategorien, nie eingetippte Versuche, Namen, Feedback-Texte, vollständige Adressen oder Netzwerkadressen. Eine kleine Warteschlange für noch nicht gesendete Ereignisse nutzt den Sitzungsspeicher dieses Tabs und sendet erneut, wenn Spiel oder Eingabe zur Ruhe gekommen sind. Dafür entsteht kein weiteres Cookie. Diese Dienste verarbeiten außerdem technische Angaben der Anfrage, um die Seite auszuliefern und zu schützen. Countrivo hat keine Werbe-Tracker."]},
      {h2: "Wie lange wir Daten behalten", paragraphs: ["Gespeicherte Spiele bleiben für die Tagessperre, deinen Fortschritt und das Archiv erhalten, bis du sie mit „Meinen Namen und meine Ergebnisse löschen“ löschst oder die Löschung verlangst. Nutzungsereignisse werden nach 90 Tagen von einer täglichen Bereinigung entfernt, die läuft, wenn neue Nutzungsdaten eintreffen oder die Verwaltung geöffnet wird. „Meinen Namen und meine Ergebnisse löschen“ entfernt die Nutzungsereignisse dieses Geräts ebenso wie seine gespeicherten Spiele und sein Feedback. Ein Raum schließt zwei Stunden nach dem Öffnen und wird danach mit seinen Namen und Ergebnissen von derselben täglichen Bereinigung gelöscht. Ein Code für den Umzug läuft nach zehn Minuten ab. Meldungen, Daten zum Schutz vor Missbrauch und alte Kontodaten behalten wir nur, solange es ihr Zweck oder ein Gesetz verlangt. Wir sehen Sperrdaten durch, wenn wir Meldungen und Einsprüche bearbeiten. Cookies für Aktivität, Serie, Sprache und Spielanleitungen laufen nach einem Jahr ab; das notwendige Geräte-Cookie läuft nach zwei Jahren ab, wenn es nicht vorher gelöscht wird."]},
      {h2: "Teilen und Erinnerungen", paragraphs: ["Wer eine Herausforderung teilt, gibt nur ihr Spiel, ihr Datum, ihre Version und ihr Ergebnis preis, nicht die Gerätekennung und keine Antworten. Jeder mit dem Link sieht dieses Ergebnis. Eine Kalender-Erinnerung ist eine freiwillige Datei, die du selbst in deinen Kalender übernimmst; Countrivo erfährt dadurch weder deinen Kalender noch deine E-Mail-Adresse. In der iOS-App kannst du eine tägliche Erinnerung einschalten. Dann speichern wir das Benachrichtigungs-Token der App, deine Zeitzone, deine Sprache und das Datum der letzten Erinnerung und senden höchstens eine Mitteilung am Tag, morgens gegen acht Uhr deiner Zeit, außer dieses Gerät hat schon gespielt. Ausschalten kannst du sie in den iOS-Einstellungen oder mit „Meinen Namen und meine Ergebnisse löschen“."]},
      {h2: "Frühere Konten", paragraphs: ["Frühere Versionen boten Konten an. Neue Spiele verlangen und bieten keine Anmeldung mehr. Alte Kontodaten liegen in einer getrennten Datenbank; schreib an countrivo@gmail.com, wenn du Auskunft oder Löschung dieser Daten möchtest."]},
      {h2: "Deine Möglichkeiten", paragraphs: ["Mit „Meinen Namen und meine Ergebnisse löschen“ weiter unten löschst du die gespeicherten Spiele dieses Geräts, seine Namen, Wochentipps, Feedback-Beiträge, Stimmen, Nutzungsereignisse und die Meldungen, die es eingereicht hat, außerdem alles, was du ausgeblendet hast, und den Countrivo-Speicher im Browser. Meldungen und Stimmen zu seinen gelöschten Feedback-Beiträgen werden ebenfalls entfernt. Nicht gelöscht werden aufbewahrte Sperrkennungen, alte Kontodaten und Daten beim Hosting-Anbieter. Schreib uns, wenn du Auskunft, Berichtigung oder Löschung personenbezogener Daten möchtest. Du kannst dich auch bei einer Datenschutzbehörde beschweren."]},
      {h2: "Cookies", paragraphs: ["Countrivo nutzt notwendige Cookies für dieses Gerät, den Fortschritt des Tages und die Serie. Ein Cookie merkt sich deine Sprache oder dass du den Hinweis auf die andere Sprache geschlossen hast. Weitere merken sich, dass du die erste Anleitung eines Spiels gesehen hast, damit sie nicht wieder erscheint. Wir nutzen keine Werbe-Cookies. Dein Browser kann Cookies sperren oder löschen; dann stehen der Fortschritt des Tages und gespeicherte Ergebnisse möglicherweise nicht zur Verfügung."]},
    ],
  },
};

export const TERMS: Localized<LegalPageCopy> = {
  en: {
    title: "Terms", description: "The rules for playing Countrivo, putting a name on a leaderboard and posting feedback.", h1: "Terms", lead: "Free games. Play fair and be kind.", mail: "Questions go to",
    sections: [
      {h2: "Playing", paragraphs: ["Countrivo provides geography games for general information and entertainment. Daily games share one set of rules and one result per device, game and day. Practice does not count on the daily leaderboard."]},
      {h2: "Names on the leaderboard", paragraphs: ["Daily scores are listed automatically, as Guest until you add a name; choosing your own name is optional. Do not impersonate others or use hateful, harassing or obscene names. We may hide names reported for abuse. Names need not be unique and do not establish a verified identity. The same holds for the name you enter in a party room."]},
      {h2: "Public feedback", paragraphs: ["Feedback posts are visible to everyone under an anonymous label. Be constructive: no harassment, hate, sexual or graphic content, threats, spam, impersonation or other people's private information. Do not post contact details or sensitive information. Automated checks may reject offensive language; we also review reports and may hide posts or block authors from publishing. Use “Report or block” on a post to flag a concern or hide its author's posts on this device. Contact countrivo@gmail.com for private concerns, deletion requests or moderation appeals. “Delete my name and results” removes this device's posts and votes. Older messages submitted privately are not automatically made public."]},
      {h2: "Fair use", paragraphs: ["Do not send fabricated scores, automate competitive submissions, attack the service or disrupt games for others."]},
      {h2: "Data and availability", paragraphs: ["Statistics describe particular source years and coverage. Borders and map positions are simplified. The game may change or be unavailable; it is not a source of professional advice. Mandatory consumer rights remain unaffected."]},
      {h2: "Questions", paragraphs: ["For a correction, report or question, email countrivo@gmail.com. You can take your name off at any time with “Remove my name”, or delete everything this device has stored with “Delete my name and results”."]},
    ],
  },
  de: {
    title: "Nutzungsbedingungen", description: "Die Regeln fürs Spielen auf Countrivo, für Namen in der Bestenliste und für Feedback.", h1: "Nutzungsbedingungen", lead: "Kostenlose Spiele. Spiel fair und bleib freundlich.", mail: "Fragen an",
    sections: [
      {h2: "Spielen", paragraphs: ["Countrivo bietet Geografie-Spiele zur allgemeinen Information und Unterhaltung. Für die Tagesspiele gelten dieselben Regeln für alle und ein Ergebnis pro Gerät, Spiel und Tag. Üben zählt nicht für die Bestenliste des Tages."]},
      {h2: "Namen in der Bestenliste", paragraphs: ["Tagesergebnisse werden automatisch aufgeführt, als Gast, bis du einen Namen einträgst; ein eigener Name ist freiwillig. Gib dich nicht als jemand anderes aus und wähl keinen hasserfüllten, belästigenden oder obszönen Namen. Wir können Namen ausblenden, die wegen Missbrauchs gemeldet wurden. Namen müssen nicht einmalig sein und belegen keine geprüfte Identität. Dasselbe gilt für den Namen, den du in einem Raum eingibst."]},
      {h2: "Öffentliches Feedback", paragraphs: ["Feedback-Beiträge sind für alle sichtbar, unter einer anonymen Bezeichnung. Bleib sachlich: keine Belästigung, kein Hass, keine sexuellen oder drastischen Inhalte, keine Drohungen, kein Spam, kein Auftreten als jemand anderes und keine privaten Angaben anderer Menschen. Schreib keine Kontaktdaten und keine sensiblen Angaben. Automatische Prüfungen können beleidigende Sprache ablehnen; wir sehen außerdem Meldungen durch und können Beiträge ausblenden oder Verfassern das Veröffentlichen sperren. Mit „Melden oder ausblenden“ an einem Beitrag weist du auf ein Problem hin oder blendest die Beiträge der Person auf diesem Gerät aus. Für private Anliegen, Löschwünsche oder Einsprüche gegen eine Sperre schreib an countrivo@gmail.com. „Meinen Namen und meine Ergebnisse löschen“ löscht auch die Beiträge und Stimmen dieses Geräts. Ältere, privat eingesandte Nachrichten werden nicht automatisch veröffentlicht."]},
      {h2: "Fairer Gebrauch", paragraphs: ["Schick keine erfundenen Ergebnisse ein, lass keine Programme um Plätze spielen, greif den Dienst nicht an und stör die Spiele anderer nicht."]},
      {h2: "Daten und Verfügbarkeit", paragraphs: ["Statistiken beschreiben bestimmte Jahre und eine bestimmte Abdeckung ihrer Quelle. Grenzen und Lagen auf der Karte sind vereinfacht. Das Spiel kann sich ändern oder nicht erreichbar sein; es ist keine Quelle für fachlichen Rat. Zwingende Verbraucherrechte bleiben unberührt."]},
      {h2: "Fragen", paragraphs: ["Für eine Berichtigung, eine Meldung oder eine Frage schreib an countrivo@gmail.com. Du kannst deinen Namen jederzeit mit „Meinen Namen entfernen“ zurücknehmen oder mit „Meinen Namen und meine Ergebnisse löschen“ alles löschen, was dieses Gerät gespeichert hat."]},
    ],
  },
};

export interface SupportCopy {
  title: string;
  description: string;
  h1: string;
  /** Around the address in the first line: `Write to` … `and we answer.` */
  write: readonly [string, string];
  /** Around the two links at the foot: `See also` … `and` … */
  also: readonly [string, string];
  privacy: string;
  terms: string;
  faq: readonly { q: string; a: string }[];
}

export const SUPPORT: Localized<SupportCopy> = {
  en: {
    title: "Support", description: "Help with Countrivo: games, scores, names on the leaderboard and the progress of this device.", h1: "Support",
    write: ["Write to", "and we answer."], also: ["See also", "and"], privacy: "Privacy", terms: "Terms",
    faq: [
      {q: "When are there new games?", a: "At midnight Europe/Berlin time. One daily result per game and device, the same games for everyone. Practice is unlimited."},
      {q: "Do I need an account?", a: "No. There is no login. Every finished game saves automatically. Daily results join the leaderboard as Guest; you can add your own name if you like."},
      {q: "How do I remove my name?", a: "For today's result, open the finished game on the same device, choose “Change my name” and then “Remove my name”. To remove all this device's results and names, use “Delete my name and results” on the You page or at the foot of the Privacy page. You can also contact support."},
      {q: "How do I report a name?", a: "Open the three dots at the end of its leaderboard row (“Report or block”), pick a reason and choose “Send report”. Or email countrivo@gmail.com with the game and date."},
      {q: "How do I move my results to a new phone?", a: "Open You on the old device and choose “Show my code”. On the new device, open You, choose “I have a code” and enter it within ten minutes. The code works once."},
      {q: "Why did my streak disappear?", a: "The streak belongs to this browser. Clearing its cookies, switching browsers or using “Delete my name and results” starts a new streak."},
      {q: "A score did not save", a: "Keep the game tab open and use “Try again” if it is shown. Send us the game and date if it still fails. Never send passwords or private identifiers."},
      {q: "What happened to my old account?", a: "Countrivo no longer offers login. Historical records remain separate. Email us if you need help with them."},
    ],
  },
  de: {
    title: "Hilfe", description: "Hilfe zu Countrivo: Spiele, Ergebnisse, Namen in der Bestenliste und der Fortschritt dieses Geräts.", h1: "Hilfe",
    write: ["Schreib an", "und wir antworten."], also: ["Siehe auch", "und"], privacy: "Datenschutz", terms: "Nutzungsbedingungen",
    faq: [
      {q: "Wann gibt es neue Spiele?", a: "Um Mitternacht in Berlin. Ein Tagesergebnis pro Spiel und Gerät, dieselben Spiele für alle. Üben kannst du, so oft du willst."},
      {q: "Brauche ich ein Konto?", a: "Nein. Es gibt keine Anmeldung. Jedes beendete Spiel wird automatisch gespeichert. Tagesergebnisse stehen als Gast in der Bestenliste; wenn du magst, trägst du deinen Namen ein."},
      {q: "Wie entferne ich meinen Namen?", a: "Für das Ergebnis von heute öffne das beendete Spiel auf demselben Gerät, geh auf „Namen ändern“ und wähl „Namen entfernen“. Um alle Ergebnisse und Namen dieses Geräts zu löschen, nimm „Meinen Namen und meine Ergebnisse löschen“ auf der Seite „Du“ oder ganz unten auf der Seite Datenschutz. Du kannst uns auch schreiben."},
      {q: "Wie melde ich einen Namen?", a: "Öffne die drei Punkte am Ende seiner Zeile in der Bestenliste („… melden oder ausblenden“), wähl einen Grund und dann „Meldung senden“. Oder schreib mit Spiel und Datum an countrivo@gmail.com."},
      {q: "Wie bringe ich meine Ergebnisse auf ein neues Handy?", a: "Öffne „Du“ auf dem alten Gerät und wähl „Meinen Code zeigen“. Öffne „Du“ auf dem neuen Gerät, wähl „Ich habe einen Code“ und gib ihn innerhalb von zehn Minuten ein. Der Code gilt einmal."},
      {q: "Warum ist meine Serie weg?", a: "Die Serie gehört zu diesem Browser. Wer seine Cookies löscht, den Browser wechselt oder „Meinen Namen und meine Ergebnisse löschen“ wählt, beginnt eine neue Serie."},
      {q: "Ein Ergebnis wurde nicht gespeichert", a: "Lass den Tab mit dem Spiel offen und nimm „Noch einmal versuchen“, wenn es erscheint. Schreib uns Spiel und Datum, wenn es weiter nicht klappt. Schick nie Passwörter oder private Kennungen."},
      {q: "Was ist mit meinem alten Konto?", a: "Countrivo bietet keine Anmeldung mehr. Alte Daten liegen getrennt. Schreib uns, wenn du dabei Hilfe brauchst."},
    ],
  },
};

interface ImprintCopy {
  title: string;
  description: string;
  h1: string;
  operator: string;
  country: string;
  contact: string;
  responsible: string;
  responsibleLine: string;
}

export const IMPRINT: Localized<ImprintCopy> = {
  en: { title: "Imprint", description: "Who operates Countrivo, how to reach the operator and who is responsible for the content.", h1: "Imprint", operator: "Operator", country: "Germany", contact: "Contact", responsible: "Editorial responsibility", responsibleLine: "Adam Kahirov, at the address above." },
  de: { title: "Impressum", description: "Wer Countrivo betreibt, wie du den Betreiber erreichst und wer für den Inhalt verantwortlich ist.", h1: "Impressum", operator: "Betreiber", country: "Deutschland", contact: "Kontakt", responsible: "Verantwortlich für den Inhalt", responsibleLine: "Adam Kahirov, Anschrift wie oben." },
};
