import type { Locale, Localized } from "@/i18n/locale";
import { sentenceNumber } from "@/ui/result-format";

/**
 * What stands below the board of a game, in both languages: a heading and one paragraph in the
 * words people search with, how points are made, a short "about" and the questions that belong to
 * this game alone. The three steps come from `src/content/table.ts`, the title and description of
 * the search result from `./game-metadata.ts`.
 *
 * German is written for German searchers, not translated line by line: "GeoWordle auf Deutsch",
 * "Land erraten", "Flaggen-Quiz", "Hauptstädte-Quiz", "Länder nach Größe vergleichen" are how
 * German quiz pages name these things (looked up on 23 December 2026; no search volumes are
 * claimed anywhere). Every number comes from the game definitions and is the same in both
 * languages; `scripts/check-game-copy.ts` holds the two sides together.
 */
interface GameCopy {
  /** The article's heading: the game and what it is, as a search would say it. */
  heading: string;
  /** One paragraph that answers the search by itself. */
  lead: string;
  /** How points are made, in three to five short lines. */
  scoring: readonly string[];
  /** One or two paragraphs for the reader who wants more. */
  about: readonly string[];
  /** Questions of this game alone; the page adds the ones every game shares. */
  faq: readonly { q: string; a: string }[];
}

export const GAME_COPY: Record<string, Localized<GameCopy>> = {
  "geo-wordle": {
    en: {
      heading: "GeoWordle: guess the country in six tries, with a new one every day",
      lead: "GeoWordle is the Wordle of geography, also searched as Geo Wordle or Wordle Geo. One country is hidden. Every guess tells you how many kilometres you are off and in which direction the answer lies, and you have six tries. Everyone gets the same country each day, and practice is unlimited.",
      scoring: [
        "Fewer guesses rank higher: found in 1 beats found in 6.",
        "After two misses you may spend one guess on an outline clue.",
        "A neighbour of the answer reads 0 km. Only the country itself solves it.",
        "The target of the day is 4 guesses.",
      ],
      about: [
        "A world map plots every guess, and the words warm and hot show how close it was. Distances run between the nearest mapped borders (Natural Earth, 1:50m), rounded to kilometres; a territory without a mapped border uses the distance between centres and says so in its row. The arrow points from the centre of your guess to the centre of the answer.",
        "It runs in the browser on a phone, a tablet or a computer, with nothing to install. Share your result without giving the answer away, then compare guesses with friends.",
      ],
      faq: [
        { q: "Is it GeoWordle, Geo Wordle or Wordle Geo?", a: "All three mean this game. Its name is GeoWordle: a Wordle with countries, where the clues are distance and direction and not letters." },
        { q: "Can I play GeoWordle unlimited?", a: "Yes. Practice hides a new country after every round and gives you six guesses each time. It is free and never changes the daily board." },
        { q: "Is GeoWordle the same as Worldle or Globle?", a: "No, it is a separate game. It starts with a hidden country and a world map and no silhouette, then gives distance and direction after every guess. An outline is an optional clue that costs a guess." },
        { q: "What is a good first guess?", a: "A country you can place with confidence, somewhere in the middle of a continent. Follow the arrow to the next region and compare the distances of all your guesses before you try neighbours." },
        { q: "How do the distance and direction clues work?", a: "The distance is measured between the nearest borders, so a neighbour shows 0 km. The arrow is the bearing from the centre of your guess to the centre of the answer. Warm and hot describe distance, not the chance of being right." },
        { q: "When is there a new GeoWordle?", a: "At midnight in Berlin (Europe/Berlin time). Everyone gets the same country for that day. Once you have finished it, practice keeps going." },
      ],
    },
    de: {
      heading: "GeoWordle auf Deutsch: Errate das Land in sechs Versuchen, jeden Tag ein neues",
      lead: "GeoWordle ist Wordle mit Ländern, auch als Geo Wordle gesucht. Ein Land ist versteckt. Jeder Versuch zeigt dir, wie viele Kilometer du daneben liegst und in welcher Richtung das gesuchte Land liegt, und du hast sechs Versuche. Alle bekommen jeden Tag dasselbe Land, und üben kannst du, so oft du willst.",
      scoring: [
        "Weniger Versuche stehen weiter oben: gefunden im 1. schlägt gefunden im 6.",
        "Nach zwei Fehlversuchen kannst du einen Versuch gegen den Umriss des Landes tauschen.",
        "Ein Nachbarland zeigt 0 km. Gelöst ist es erst mit dem Land selbst.",
        "Das Tagesziel sind 4 Versuche.",
      ],
      about: [
        "Eine Weltkarte zeigt jeden Versuch, und die Wörter warm und heiß sagen, wie nah er war. Gemessen wird zwischen den nächsten Grenzen (Natural Earth, 1:50 Mio.), gerundet auf Kilometer. Ein Gebiet ohne eingezeichnete Grenze nimmt den Abstand der Mittelpunkte und sagt das in seiner Zeile. Der Pfeil zeigt vom Mittelpunkt deines Landes zum Mittelpunkt des gesuchten.",
        "Das Spiel läuft im Browser auf Handy, Tablet oder Computer, ohne Installation. Teil dein Ergebnis, ohne die Lösung zu verraten, und vergleich deine Versuche mit Freunden.",
      ],
      faq: [
        { q: "Gibt es GeoWordle auf Deutsch?", a: "Ja, hier. Ländernamen, Hinweise und Bestenliste sind auf Deutsch. Das Land des Tages ist dasselbe wie auf der englischen Seite, du spielst also mit allen anderen zusammen." },
        { q: "Kann ich GeoWordle unbegrenzt spielen?", a: "Ja. Beim Üben wird nach jeder Runde ein neues Land versteckt, wieder mit sechs Versuchen. Das ist kostenlos und ändert nichts an der Bestenliste des Tages." },
        { q: "Ist GeoWordle dasselbe wie Worldle oder Globle?", a: "Nein, es ist ein eigenes Spiel. Es beginnt mit einem versteckten Land und einer Weltkarte, ohne Umriss, und gibt nach jedem Versuch Entfernung und Richtung. Den Umriss gibt es als Hinweis, der einen Versuch kostet." },
        { q: "Was ist ein guter erster Versuch?", a: "Ein Land, das du sicher auf der Karte findest, am besten mitten in einem Kontinent. Folg dem Pfeil in die nächste Region und vergleich die Entfernungen aller Versuche, bevor du Nachbarländer probierst." },
        { q: "Wie funktionieren Entfernung und Richtung?", a: "Die Entfernung wird zwischen den nächsten Grenzen gemessen, deshalb zeigt ein Nachbarland 0 km. Der Pfeil ist die Richtung vom Mittelpunkt deines Landes zum Mittelpunkt des gesuchten. Warm und heiß beschreiben die Entfernung, nicht die Wahrscheinlichkeit." },
        { q: "Wann gibt es ein neues GeoWordle?", a: "Um Mitternacht in Berlin. Alle bekommen an diesem Tag dasselbe Land. Wenn du es gelöst hast, geht es beim Üben weiter." },
      ],
    },
  },
  "country-draft": {
    en: {
      heading: "Country Draft: draft five famous people and see how much of the world they win",
      lead: "Country Draft is a daily world draft game in the style of 195-0. Each of five rounds offers three countries. Take one, pick one of its three famous people and give them a cabinet job: Leader, Army, Money, Voice or Science and ideas. A perfect cabinet scores 195 and paints every country on the map.",
      scoring: [
        "Each person earns up to 25 points for how well the job fits their career and up to 10 for fame.",
        "Five people can reach 175. Three cabinet bonuses add up to 20 more.",
        "The bonuses: 8 when every job has a fit of 12 or more, 6 for people from three world regions, 6 for mixing earlier and recent eras.",
        "The maximum is 195. The target of the day is 140.",
      ],
      about: [
        "You see a person's points as soon as you give them a job, and the choice is final, so the reveal cannot be used to try everybody first. Each job can be used once. Everyone gets the same countries on the same day, and identical cabinets earn identical scores: there is no random bonus.",
        "Country Draft is made by Countrivo and is not affiliated with 195-0. The idea is similar: famous people in the jobs of a cabinet, and a score that says how much of the world they take.",
      ],
      faq: [
        { q: "Is this the 195-0 game?", a: "It is a game of the same kind, made by Countrivo and not affiliated with 195-0. You draft five famous people into cabinet jobs, a perfect cabinet scores 195 and paints every country on the map, and everyone gets the same new board each day." },
        { q: "How is the score out of 195 worked out?", a: "Each appointment earns up to 25 for the job and up to 10 for fame, so five appointments can reach 175. Three cabinet bonuses add up to 20 more: 8 when every job has a fit of 12 or more, 6 for three regions and 6 for mixing eras." },
        { q: "When do I see the points?", a: "As soon as you choose a job for the person. Choosing a person is safe: closing the job list puts them back. Choosing a job is final." },
        { q: "Can I choose the country?", a: "Yes. Every round offers three countries from at least two world regions. Once you have taken one you cannot switch." },
        { q: "What happened to the game about placing countries on statistics?", a: "That game is now Blind Pick: eight countries arrive one at a time and you place them on eight world rankings." },
      ],
    },
    de: {
      heading: "Country Draft: fünf berühmte Menschen, ein Kabinett, bis zu 195 Punkte",
      lead: "Country Draft ist ein tägliches Draft-Spiel im Stil von 195-0. In jeder der fünf Runden stehen drei Länder zur Wahl. Nimm eines, wähl eine von drei berühmten Personen daraus und gib ihr ein Amt im Kabinett: Spitze, Militär, Geld, Stimme oder Forschung. Ein perfektes Kabinett bringt 195 Punkte und färbt jedes Land der Karte.",
      scoring: [
        "Jede Person bringt bis zu 25 Punkte dafür, wie gut das Amt zu ihrem Leben passt, und bis zu 10 für ihre Bekanntheit.",
        "Fünf Personen kommen auf höchstens 175. Drei Boni fürs Kabinett bringen bis zu 20 dazu.",
        "Die Boni: 8, wenn jedes Amt mit mindestens 12 passt, 6 für Personen aus drei Weltregionen, 6 für eine Mischung aus früheren und neueren Zeiten.",
        "Das Maximum sind 195. Das Tagesziel sind 140.",
      ],
      about: [
        "Die Punkte einer Person siehst du, sobald du ihr ein Amt gibst, und die Wahl gilt. So lässt sich nicht erst alles ausprobieren. Jedes Amt gibt es einmal. Alle bekommen am selben Tag dieselben Länder, und gleiche Kabinette bringen gleiche Punkte: Einen Zufallsbonus gibt es nicht.",
        "Country Draft kommt von Countrivo und hat nichts mit 195-0 zu tun. Die Idee ist ähnlich: berühmte Menschen in den Ämtern eines Kabinetts, und eine Punktzahl, die sagt, wie viel von der Welt sie holen.",
      ],
      faq: [
        { q: "Ist das das Spiel 195-0?", a: "Es ist ein Spiel derselben Art, von Countrivo gemacht und ohne Verbindung zu 195-0. Du setzt fünf berühmte Menschen in Ämter, ein perfektes Kabinett bringt 195 Punkte und färbt jedes Land der Karte, und alle bekommen jeden Tag dieselbe neue Runde." },
        { q: "Wie entstehen die Punkte bis 195?", a: "Jede Besetzung bringt bis zu 25 fürs Amt und bis zu 10 für die Bekanntheit, fünf Besetzungen also höchstens 175. Drei Boni bringen bis zu 20 dazu: 8, wenn jedes Amt mit mindestens 12 passt, 6 für drei Regionen und 6 für gemischte Zeiten." },
        { q: "Wann sehe ich die Punkte?", a: "Sobald du der Person ein Amt gibst. Eine Person anzusehen kostet nichts: Schließt du die Ämterliste, geht sie zurück. Ein gewähltes Amt gilt." },
        { q: "Kann ich das Land aussuchen?", a: "Ja. Jede Runde bietet drei Länder aus mindestens zwei Weltregionen. Hast du eines genommen, kannst du nicht mehr wechseln." },
        { q: "Wo ist das Spiel, in dem man Länder auf Statistiken setzt?", a: "Das heißt jetzt Blind Pick: Acht Länder kommen einzeln, und du setzt sie auf acht Ranglisten der Welt." },
      ],
    },
  },
  "blind-pick": {
    en: {
      heading: "Blind Pick: eight countries, eight world rankings, one best fit",
      lead: "Blind Pick is a daily geography strategy game. Eight world rankings lie on the board, such as population, economic output or forest cover. Eight countries arrive one at a time, and you put each on the ranking where it stands highest, without knowing which countries are still to come.",
      scoring: [
        "Each country scores its world rank on the ranking you chose. Rank 1 is the highest value.",
        "Your eight ranks are added up and compared with the lowest total these same eight countries can reach.",
        "The difference is your score: Perfect, or +N over the best fit. Lower is better.",
        "The target of the day is +10. One undo, also after the eighth country.",
      ],
      about: [
        "Every ranking says what it measures and in which unit. Rankings count the countries with a value for that statistic, so a place can read 12 of 193. Everyone gets the same eight countries on the same day, one run each.",
      ],
      faq: [
        { q: "How is Blind Pick scored?", a: "Each country scores its world rank on the ranking you chose, where rank 1 is the highest value among countries with data. The eight ranks are added up and compared with the lowest total possible with these same eight countries, each used once. The difference is your score: Perfect, or +N. The target is +10." },
        { q: "Can I take a placement back?", a: "Once. You can undo your most recent placement one time, also the eighth one before you ask for the result." },
        { q: "Is Blind Pick the game where you draft five people?", a: "No. That one is Country Draft. Blind Pick places real countries on the statistics where they rank highest, and it carried the Country Draft name until August 2026." },
      ],
    },
    de: {
      heading: "Blind Pick: acht Länder, acht Ranglisten, ein Optimum",
      lead: "Blind Pick ist ein tägliches Strategiespiel mit Länderwissen. Auf dem Tisch liegen acht Ranglisten der Welt, zum Beispiel Bevölkerung, BIP gesamt oder Waldanteil. Acht Länder kommen einzeln, und du setzt jedes auf die Rangliste, in der es am weitesten oben steht, ohne zu wissen, welche Länder noch kommen.",
      scoring: [
        "Jedes Land zählt mit seinem Platz in der gewählten Rangliste. Platz 1 ist der höchste Wert.",
        "Deine acht Plätze werden addiert und mit dem Optimum verglichen: der kleinsten Summe, die mit denselben acht Ländern möglich ist.",
        "Der Abstand ist dein Ergebnis: Perfekt oder +N über dem Optimum. Weniger ist besser.",
        "Das Tagesziel ist +10. Ein Zug zurück, auch nach dem achten Land.",
      ],
      about: [
        "Jede Rangliste sagt, was sie misst und in welcher Einheit. Gezählt werden die Länder, für die es einen Wert gibt, deshalb kann ein Platz 12 von 193 heißen. Alle bekommen am selben Tag dieselben acht Länder und spielen sie einmal.",
      ],
      faq: [
        { q: "Wie wird Blind Pick gewertet?", a: "Jedes Land zählt mit seinem Platz in der gewählten Rangliste, Platz 1 ist der höchste Wert unter den Ländern mit Daten. Die acht Plätze werden addiert und mit dem Optimum verglichen: der kleinsten Summe, die mit denselben acht Ländern möglich ist, jedes einmal. Der Abstand ist dein Ergebnis: Perfekt oder +N über dem Optimum. Das Tagesziel ist +10." },
        { q: "Kann ich einen Zug zurücknehmen?", a: "Einmal. Du kannst deinen letzten Zug ein Mal zurücknehmen, auch den achten, bevor du das Ergebnis ansiehst." },
        { q: "Ist Blind Pick das Spiel mit den fünf Personen?", a: "Nein. Das ist Country Draft. In Blind Pick setzt du echte Länder auf die Statistiken, in denen sie am weitesten oben stehen. Bis August 2026 trug es den Namen Country Draft." },
      ],
    },
  },
  "flag-quiz": {
    en: {
      heading: "Flag Quiz: guess the flag, twenty seconds on the clock",
      lead: "Flag Quiz is a daily guess-the-flag game. You have twenty seconds to name as many flags as you can, choosing from four country names for each one, and a wrong answer takes two seconds off the clock. Everyone sees the same flags each day, and practice deals new ones as often as you like.",
      scoring: [
        "One point for every flag you name in 20 seconds.",
        "A wrong answer scores nothing and costs 2 seconds.",
        "The target of the day is 8 flags. Equal scores share a place.",
      ],
      about: [
        "The first flags of a run are widely known. After that any country can appear, and its wrong names come from its lookalike family or its neighbours, so a quick guess is not free. When the clock runs out, the result lists every flag you saw with its country.",
        "The clock runs on the server and starts when you press Start, so a slow phone or a reload does not stop it. Practice leaves out the flags of today's daily round.",
      ],
      faq: [
        { q: "Which flags are in the flag quiz?", a: "The flags of countries, not of territories. The first six flags of a run are widely known. After that any of them can appear, with lookalike flags among the wrong names." },
        { q: "When does the clock start?", a: "When you press Start. Each answer counts when it reaches the server, with a short allowance for an answer already on its way when the time runs out." },
        { q: "How is Flag Quiz different from Speed Flags?", a: "Flag Quiz is the daily one: twenty seconds, four names per flag and the same flags for everyone that day. Speed Flags gives you thirty seconds and two names per flag, a wrong answer costs three seconds, and you can run it again straight away." },
        { q: "What is the best way to learn flags?", a: "Play short rounds and read the list at the end: it shows every flag you saw with its country. Learn lookalikes in pairs, such as Chad and Romania or Indonesia and Monaco, because the wrong names come from those families." },
      ],
    },
    de: {
      heading: "Flag Quiz: das Flaggen-Quiz gegen die Uhr",
      lead: "Flag Quiz ist ein tägliches Flaggen-Quiz. Du hast zwanzig Sekunden, um so viele Flaggen wie möglich zu erraten. Zu jeder Flagge stehen vier Länder zur Wahl, und ein Fehler kostet zwei Sekunden. Alle sehen jeden Tag dieselben Flaggen, und beim Üben gibt es immer neue.",
      scoring: [
        "Ein Punkt für jede Flagge, die du in 20 Sekunden erkennst.",
        "Ein Fehler bringt nichts und kostet 2 Sekunden.",
        "Das Tagesziel sind 8 Flaggen. Gleiche Ergebnisse teilen sich einen Platz.",
      ],
      about: [
        "Die ersten Flaggen einer Runde kennt fast jeder. Danach kann jedes Land kommen, und die falschen Antworten sind Länder mit ähnlicher Flagge oder Nachbarn. Schnell raten lohnt sich also nicht. Wenn die Zeit um ist, siehst du jede Flagge der Runde mit ihrem Land.",
        "Die Uhr läuft auf dem Server und startet, wenn du auf Start drückst. Ein langsames Handy oder ein Neuladen hält sie nicht an. Beim Üben fehlen die Flaggen der heutigen Runde.",
      ],
      faq: [
        { q: "Welche Flaggen kommen im Flaggen-Quiz vor?", a: "Die Flaggen von Ländern, nicht die von Gebieten. Die ersten sechs Flaggen einer Runde sind bekannt. Danach kann jede kommen, mit ähnlichen Flaggen unter den falschen Antworten." },
        { q: "Wann startet die Uhr?", a: "Wenn du auf Start drückst. Jede Antwort zählt, sobald sie beim Server ankommt, mit einer kurzen Frist für eine Antwort, die beim Ablauf der Zeit schon unterwegs war." },
        { q: "Was unterscheidet Flag Quiz von Speed Flags?", a: "Flag Quiz ist die tägliche Runde: zwanzig Sekunden, vier Länder pro Flagge und für alle dieselben Flaggen. Speed Flags gibt dir dreißig Sekunden und zwei Länder pro Flagge, ein Fehler kostet drei Sekunden, und du kannst sofort noch einmal spielen." },
        { q: "Wie lernt man Flaggen am besten?", a: "Spiel kurze Runden und lies die Liste am Ende: Sie zeigt jede Flagge mit ihrem Land. Lern ähnliche Flaggen als Paar, zum Beispiel Tschad und Rumänien oder Indonesien und Monaco, denn aus diesen Familien kommen die falschen Antworten." },
      ],
    },
  },
  "higher-or-lower": {
    en: {
      heading: "Higher or Lower with countries: ten calls on one number",
      lead: "Higher or Lower is a daily geography game about one statistic, for example population, area or life expectancy. Is the next country higher or lower than the one before it? You make ten calls along a chain of eleven countries, and a wrong call costs the point, not the game.",
      scoring: [
        "Calls 1 to 7 are worth 1 point each.",
        "Calls 8 to 10 are worth 2 points each, so 13 is perfect.",
        "A wrong call scores nothing and the chain carries on.",
        "The target of the day is 9.",
      ],
      about: [
        "It starts easy and gets close fast: the first pair is far apart, the last ones sit a few places from each other in the world ranking. After each call the country you just called becomes the next one to beat. Everyone plays the same chain each day, so scores compare directly.",
      ],
      faq: [
        { q: "Which statistics appear?", a: "One a day, rotating through population, total area, total GDP, GDP per person, life expectancy, urban share, internet use, forest cover and fertility. The figures come from public sources such as the World Bank. Each statistic appears at least seven days apart, and the game shows the year of its data." },
        { q: "Does one wrong answer end the game?", a: "Not in the daily game: it costs the point and the chain carries on to call 10. In practice one wrong call ends the streak." },
        { q: "What is different in practice?", a: "Practice is an endless chain on any statistic other than today's. It counts how many calls you get right in a row." },
      ],
    },
    de: {
      heading: "Higher or Lower: mehr oder weniger? Zehn Vergleiche zwischen Ländern",
      lead: "Higher or Lower ist ein tägliches Geografie-Spiel zu einer Zahl, zum Beispiel Bevölkerung, Fläche oder Lebenserwartung. Hat das nächste Land mehr oder weniger als das davor? Du vergleichst zehnmal entlang einer Kette von elf Ländern, und ein Fehler kostet den Punkt, nicht das Spiel.",
      scoring: [
        "Die Vergleiche 1 bis 7 bringen je 1 Punkt.",
        "Die Vergleiche 8 bis 10 bringen je 2 Punkte, 13 sind also perfekt.",
        "Ein Fehler bringt nichts, und die Kette geht weiter.",
        "Das Tagesziel sind 9.",
      ],
      about: [
        "Es beginnt leicht und wird schnell eng: Das erste Paar liegt weit auseinander, die letzten trennen nur wenige Plätze in der Rangliste der Welt. Nach jedem Vergleich wird das Land, das du gerade eingeschätzt hast, zum nächsten Maßstab. Alle spielen am selben Tag dieselbe Kette, die Ergebnisse lassen sich also direkt vergleichen.",
      ],
      faq: [
        { q: "Welche Statistiken kommen vor?", a: "Eine am Tag, im Wechsel: Bevölkerung, Fläche, BIP gesamt, BIP pro Kopf, Lebenserwartung, Stadtbevölkerung, Internetnutzung, Waldanteil und Geburtenrate. Die Zahlen stammen aus öffentlichen Quellen wie der Weltbank. Zwischen zwei Tagen mit derselben Statistik liegen mindestens sieben Tage, und das Spiel nennt das Jahr der Daten." },
        { q: "Beendet ein Fehler das Spiel?", a: "In der täglichen Runde nicht: Er kostet den Punkt, und die Kette läuft bis zum Vergleich 10 weiter. Beim Üben beendet ein Fehler die Serie." },
        { q: "Was ist beim Üben anders?", a: "Üben ist eine endlose Kette zu jeder Statistik außer der heutigen. Gezählt wird, wie viele Vergleiche du in Folge richtig hast." },
      ],
    },
  },
  "stat-guesser": {
    en: {
      heading: "Stat Guesser: guess the stat, five numbers about the world",
      lead: "Stat Guesser is a daily guess-the-stat game. Each of five rounds names a country and a statistic: the population of Brazil, the income per person of Norway, the forest cover of Finland. You slide a pin along a ruler, with two well-known countries marked for scale, and the closer you land, the more points you get.",
      scoring: [
        "Up to 100 points a round, more the closer you land.",
        "On population, area and GDP, twice too high or too low still scores 70 and ten times off scores 0.",
        "On percentages, each percentage point off costs 4 points.",
        "The last round counts double, so 600 is the maximum. The target of the day is 300.",
      ],
      about: [
        "It is the game for people who like being roughly right about the world. The numbers are population, area, GDP, GDP per person, the share of people living in cities, the share of people online and forest cover, from public sources such as the World Bank.",
      ],
      faq: [
        { q: "How is Stat Guesser scored?", a: "Up to 100 points a round. On population, area and GDP, being twice off still scores 70 and ten times off scores 0. On percentages, each percentage point off costs 4 points. The last round counts double, so 600 is the maximum and the target is 300." },
        { q: "Which statistics appear in Stat Guesser?", a: "Population, area, GDP, GDP per person, the share of people living in cities, the share of people online and forest cover, from public sources such as the World Bank." },
        { q: "What are the two countries on the ruler for?", a: "They give the ruler a scale. You see where two well-known countries stand on the same statistic and place your guess in relation to them." },
      ],
    },
    de: {
      heading: "Stat Guesser: Schätz fünf Zahlen über die Welt",
      lead: "Stat Guesser ist ein tägliches Schätzspiel mit Länderzahlen. Jede der fünf Runden nennt ein Land und eine Statistik: die Bevölkerung von Brasilien, das BIP pro Kopf in Norwegen, den Waldanteil von Finnland. Du ziehst einen Regler über eine Skala, auf der zwei bekannte Länder als Maßstab stehen. Je näher du liegst, desto mehr Punkte gibt es.",
      scoring: [
        "Bis zu 100 Punkte pro Runde, mehr, je näher du liegst.",
        "Bei Bevölkerung, Fläche und BIP bringt das Doppelte oder die Hälfte noch 70, das Zehnfache 0.",
        "Bei Prozentwerten kostet jeder Prozentpunkt Abstand 4 Punkte.",
        "Die letzte Runde zählt doppelt, 600 sind also das Maximum. Das Tagesziel sind 300.",
      ],
      about: [
        "Das Spiel für alle, die gern ungefähr richtig liegen. Die Zahlen sind Bevölkerung, Fläche, BIP gesamt, BIP pro Kopf, Stadtbevölkerung, Internetnutzung und Waldanteil, aus öffentlichen Quellen wie der Weltbank.",
      ],
      faq: [
        { q: "Wie wird Stat Guesser gewertet?", a: "Bis zu 100 Punkte pro Runde. Bei Bevölkerung, Fläche und BIP bringt das Doppelte oder die Hälfte noch 70, das Zehnfache 0. Bei Prozentwerten kostet jeder Prozentpunkt Abstand 4 Punkte. Die letzte Runde zählt doppelt, 600 sind also das Maximum und 300 das Tagesziel." },
        { q: "Welche Statistiken kommen in Stat Guesser vor?", a: "Bevölkerung, Fläche, BIP gesamt, BIP pro Kopf, Stadtbevölkerung (wie viele Menschen in Städten leben), Internetnutzung und Waldanteil, aus öffentlichen Quellen wie der Weltbank." },
        { q: "Wozu stehen zwei Länder auf der Skala?", a: "Sie geben der Skala einen Maßstab. Du siehst, wo zwei bekannte Länder bei derselben Statistik stehen, und setzt deine Schätzung im Verhältnis dazu." },
      ],
    },
  },
  "size-up": {
    en: {
      heading: "Size Up: how big is a country, really?",
      lead: "Size Up is a daily country size comparison game. A well-known country stands at its true size, and beside it a second country starts at exactly the same size. Slide until it is as big as it really is, lock in, and its true outline appears over yours with the real area in km².",
      scoring: [
        "Up to 100 points a country, by how close your area is to the real one.",
        "Twice or half the real area still scores 70. Ten times off scores 0.",
        "The fifth country counts double, so 600 is the maximum.",
        "The target of the day is 420.",
      ],
      about: [
        "Every outline is drawn in an equal-area projection centred on its own country, all at one scale, so the stretching of a world map plays no part: what you see is the real size. Areas come from the same data as the country pages. Five countries make a round, new every day and the same for everyone.",
      ],
      faq: [
        { q: "How is Size Up scored?", a: "Up to 100 points a round, by how close your area is to the real one. Twice or half the real area still scores 70, ten times off scores 0. The fifth round counts double, so 600 is the maximum." },
        { q: "Why do countries look different from a world map?", a: "Most world maps stretch countries far from the equator. Size Up draws each country in an equal-area projection centred on itself, so the countries of the far north, such as Canada and Russia, appear at their true size beside the others." },
        { q: "Which countries are in Size Up?", a: "Countries large enough to read as a shape: at least 10,000 km², not scattered over many small islands, and with an outline that matches the official area. That leaves 155 countries. The reference beside them is always a widely known one." },
      ],
    },
    de: {
      heading: "Size Up: Wie groß ist ein Land wirklich?",
      lead: "Size Up ist ein tägliches Spiel zum Größenvergleich von Ländern. Ein bekanntes Land steht in seiner wahren Größe da, und daneben beginnt ein zweites Land genau gleich groß. Zieh, bis es so groß ist wie in Wirklichkeit, leg dich fest, und sein echter Umriss erscheint über deinem, mit der wahren Fläche in km².",
      scoring: [
        "Bis zu 100 Punkte pro Land, je nachdem, wie nah deine Fläche an der echten liegt.",
        "Das Doppelte oder die Hälfte der echten Fläche bringt noch 70. Das Zehnfache bringt 0.",
        "Das fünfte Land zählt doppelt, 600 sind also das Maximum.",
        "Das Tagesziel sind 420.",
      ],
      about: [
        "Jeder Umriss ist flächentreu gezeichnet, mit dem eigenen Land in der Mitte und alle im selben Maßstab. Die Verzerrung einer Weltkarte spielt also keine Rolle: Was du siehst, ist die wahre Größe. Die Flächen stammen aus denselben Daten wie die Länderseiten. Fünf Länder sind eine Runde, jeden Tag neu und für alle gleich.",
      ],
      faq: [
        { q: "Wie wird Size Up gewertet?", a: "Bis zu 100 Punkte pro Runde, je nachdem, wie nah deine Fläche an der echten liegt. Das Doppelte oder die Hälfte bringt noch 70, das Zehnfache 0. Die fünfte Runde zählt doppelt, 600 sind also das Maximum." },
        { q: "Warum sehen die Länder anders aus als auf der Weltkarte?", a: "Die meisten Weltkarten ziehen Länder fern vom Äquator in die Breite. Size Up zeichnet jedes Land flächentreu und mit sich selbst in der Mitte. So stehen die Länder des hohen Nordens, zum Beispiel Kanada und Russland, in ihrer wahren Größe neben den anderen." },
        { q: "Welche Länder kommen in Size Up vor?", a: "Länder, die groß genug sind, um als Form erkennbar zu sein: mindestens 10.000 km², nicht über viele kleine Inseln verstreut und mit einem Umriss, der zur offiziellen Fläche passt. Das sind 155 Länder. Das Land daneben ist immer ein bekanntes." },
      ],
    },
  },
  "capital-quiz": {
    en: {
      heading: "Capital Quiz: ten countries, four cities each",
      lead: "Capital Quiz is a capital cities quiz for practice. Each round names a country and offers four cities. The three wrong ones are capitals of countries in the same part of the world, so knowing the continent is not enough. After every pick the right capital is shown.",
      scoring: [
        "A round is ten countries.",
        "Each right answer scores 1, so 10 is perfect.",
        "Practice only: no daily round and no leaderboard.",
      ],
      about: [
        "Play the whole world, or keep to Africa, the Americas, Asia, Europe or Oceania: choose before the first pick. Where a country splits the capital role between cities, one line explains it. Capital names come from the same country data as the country pages.",
      ],
      faq: [
        { q: "Which countries are in Capital Quiz?", a: "Countries only, no territories. Countries whose capital is disputed are left out, and so are countries whose name gives the capital away. That leaves 180 countries. Their capitals can still appear as wrong options." },
        { q: "What about countries with more than one capital?", a: "South Africa and Bolivia split the capital role between cities. Only one of their capitals is offered among the four cities, so there is always exactly one right answer, and the answer line explains the split." },
        { q: "Can I quiz one continent?", a: "Yes. Before the first pick, choose Africa, the Americas, Asia, Europe or Oceania. Each continent deals ten of its own countries." },
      ],
    },
    de: {
      heading: "Capital Quiz: zehn Länder, je vier Städte zur Wahl",
      lead: "Capital Quiz ist ein Hauptstädte-Quiz zum Üben. Jede Runde nennt ein Land und bietet vier Städte an. Die drei falschen sind Hauptstädte von Ländern aus derselben Gegend, der Kontinent allein hilft also nicht. Nach jeder Antwort siehst du die richtige Hauptstadt.",
      scoring: [
        "Eine Runde sind zehn Länder.",
        "Jede richtige Antwort bringt 1 Punkt, 10 sind also perfekt.",
        "Nur zum Üben: keine tägliche Runde und keine Bestenliste.",
      ],
      about: [
        "Spiel die ganze Welt oder nur Afrika, Amerika, Asien, Europa oder Ozeanien: Das wählst du vor der ersten Antwort. Wo sich mehrere Städte die Rolle der Hauptstadt teilen, erklärt eine Zeile das. Die Namen der Hauptstädte stammen aus denselben Daten wie die Länderseiten.",
      ],
      faq: [
        { q: "Welche Länder kommen im Hauptstädte-Quiz vor?", a: "Nur Länder, keine Gebiete. Länder mit umstrittener Hauptstadt fehlen, ebenso Länder, deren Name die Hauptstadt verrät. Das sind 180 Länder. Ihre Hauptstädte können trotzdem als falsche Antwort auftauchen." },
        { q: "Was ist mit Ländern mit mehr als einer Hauptstadt?", a: "In Südafrika und Bolivien teilen sich mehrere Städte die Rolle. Unter den vier Städten steht immer nur eine ihrer Hauptstädte, es gibt also genau eine richtige Antwort, und die Zeile danach erklärt die Aufteilung." },
        { q: "Kann ich nur einen Kontinent abfragen?", a: "Ja. Wähl vor der ersten Antwort Afrika, Amerika, Asien, Europa oder Ozeanien. Jeder Kontinent gibt zehn seiner eigenen Länder aus." },
      ],
    },
  },
  "flag-mixer": {
    en: {
      heading: "Flag Mixer: one colour of the flag is wrong, mix it back",
      lead: "Flag Mixer is a daily flag colour game. Each round shows a real flag with one of its colours swapped for a wrong one. Three sliders, hue, vividness and lightness, mix it back from memory. Lock in and your flag sits beside the real one, with points for how close the two shades look.",
      scoring: [
        "Up to 100 points a flag, by how close your shade looks.",
        "A difference too small to see scores 100. A recognisable but imperfect match scores about 70.",
        "The last flag counts double, so 600 is the maximum.",
        "The target of the day is 400.",
      ],
      about: [
        "A round is five flags, new every day and the same for everyone, from well-known flags in everyday reds and blues to unusual shades at the end. The answer is always the shade in our flag set, the open-source flag-icons collection, and never a claim about an official colour standard.",
      ],
      faq: [
        { q: "How is Flag Mixer scored?", a: "Each flag scores 0 to 100 by how different your mix looks from the shade in our flag set. A difference too small to see scores 100, a clearly recognisable but imperfect match scores about 70, and a clearly different colour scores little or nothing. The last flag counts double, so 600 is the maximum and par is 400." },
        { q: "Which flags and colours can come up?", a: "The flags of 147 countries. A colour is only asked for when it is a flat red, orange, yellow, green or blue that covers at least 15 percent of the flag. White, black and small details are never asked for." },
        { q: "Are these the official flag colours?", a: "No. The target is the shade in our flag set. Many countries define their colours in law or in a colour standard, and printed and screen versions differ, so a mix that looks a little different from ours is not wrong about the real flag." },
      ],
    },
    de: {
      heading: "Flag Mixer: Eine Farbe der Flagge ist falsch, misch sie zurück",
      lead: "Flag Mixer ist ein tägliches Spiel mit Flaggenfarben. Jede Runde zeigt eine echte Flagge, in der eine Farbe gegen eine falsche getauscht ist. Mit drei Reglern, Farbton, Leuchtkraft und Helligkeit, mischst du sie aus dem Gedächtnis zurück. Leg dich fest, und deine Flagge steht neben der echten, mit Punkten dafür, wie ähnlich die beiden Töne aussehen.",
      scoring: [
        "Bis zu 100 Punkte pro Flagge, je nachdem, wie nah dein Ton aussieht.",
        "Ein Unterschied, den man nicht sieht, bringt 100. Ein erkennbarer, aber nicht genauer Ton bringt etwa 70.",
        "Die letzte Flagge zählt doppelt, 600 sind also das Maximum.",
        "Das Tagesziel sind 400.",
      ],
      about: [
        "Eine Runde sind fünf Flaggen, jeden Tag neu und für alle gleich, von bekannten Flaggen in gewöhnlichem Rot und Blau bis zu ungewöhnlichen Tönen am Ende. Die Lösung ist immer der Ton aus unserem Flaggensatz, der freien Sammlung flag-icons, und nie eine Aussage über eine amtliche Farbnorm.",
      ],
      faq: [
        { q: "Wie wird Flag Mixer gewertet?", a: "Jede Flagge bringt 0 bis 100 Punkte, je nachdem, wie stark sich deine Mischung vom Ton in unserem Flaggensatz unterscheidet. Ein Unterschied, den man nicht sieht, bringt 100, ein klar erkennbarer, aber nicht genauer Ton etwa 70, eine deutlich andere Farbe wenig oder nichts. Die letzte Flagge zählt doppelt, 600 sind also das Maximum und 400 das Tagesziel." },
        { q: "Welche Flaggen und Farben können kommen?", a: "Die Flaggen von 147 Ländern. Gefragt wird nur nach einem flächigen Rot, Orange, Gelb, Grün oder Blau, das mindestens 15 Prozent der Flagge bedeckt. Weiß, Schwarz und kleine Details kommen nie dran." },
        { q: "Sind das die amtlichen Flaggenfarben?", a: "Nein. Das Ziel ist der Ton aus unserem Flaggensatz. Viele Länder legen ihre Farben in einem Gesetz oder einer Farbnorm fest, und Druck und Bildschirm weichen voneinander ab. Eine Mischung, die etwas anders aussieht als unsere, sagt also nichts Falsches über die echte Flagge." },
      ],
    },
  },
  pinpoint: {
    en: {
      heading: "Pinpoint: find five countries on a blank world map",
      lead: "Pinpoint is a daily map game. You get the name of a country and a world map without borders or labels, and you drop a pin where you think it lies. The closer the pin, the more points. Five countries make a round, and the last one counts double.",
      scoring: [
        "Inside the country or within 25 km scores 200 points.",
        "Further away, points fall with the distance and with every country that lies nearer to your pin than the one you were looking for.",
        "The fifth country counts double, so 1,200 is the maximum.",
        "The target of the day is 720.",
      ],
      about: [
        "Everyone gets the same five countries on the same day, and practice deals new ones as often as you like. The map shows coastlines only; borders are approximate and come from Natural Earth.",
      ],
      faq: [
        { q: "Is there a map quiz for one continent?", a: "Pinpoint always covers the whole world. The map quizzes by continent and the list of every country are linked below." },
        { q: "How exact does the pin have to be?", a: "A pin inside the country, or within 25 km of it, takes the full 200 points. You can move the pin as often as you like before you confirm it." },
        { q: "Why do I lose points for other countries?", a: "A miss counts by distance and by the countries that lie nearer to your pin than the target. So a pin two countries away costs more than a pin in the sea beside the right coast." },
      ],
    },
    de: {
      heading: "Pinpoint: Finde fünf Länder auf der leeren Weltkarte",
      lead: "Pinpoint ist ein tägliches Kartenspiel. Du bekommst den Namen eines Landes und eine Weltkarte ohne Grenzen und ohne Namen, und du setzt einen Pin dorthin, wo du das Land vermutest. Je näher der Pin, desto mehr Punkte. Fünf Länder sind eine Runde, und das letzte zählt doppelt.",
      scoring: [
        "Im Land oder höchstens 25 km daneben gibt es 200 Punkte.",
        "Weiter weg sinken die Punkte mit der Entfernung und mit jedem Land, das näher an deinem Pin liegt als das gesuchte.",
        "Das fünfte Land zählt doppelt, 1.200 sind also das Maximum.",
        "Das Tagesziel sind 720.",
      ],
      about: [
        "Alle bekommen am selben Tag dieselben fünf Länder, und beim Üben gibt es immer neue. Die Karte zeigt nur Küsten. Die Grenzen sind vereinfacht und stammen von Natural Earth.",
      ],
      faq: [
        { q: "Gibt es ein Karten-Quiz für einen Kontinent?", a: "Pinpoint geht immer über die ganze Welt. Die Karten-Quiz nach Kontinent und die Liste aller Länder sind unten verlinkt." },
        { q: "Wie genau muss der Pin sitzen?", a: "Ein Pin im Land oder höchstens 25 km daneben bringt die vollen 200 Punkte. Du kannst den Pin verschieben, so oft du willst, bevor du ihn bestätigst." },
        { q: "Warum kosten andere Länder Punkte?", a: "Ein Fehler zählt nach Entfernung und nach den Ländern, die näher an deinem Pin liegen als das gesuchte. Ein Pin zwei Länder weiter kostet deshalb mehr als einer im Meer vor der richtigen Küste." },
      ],
    },
  },
  "speed-flags": {
    en: {
      heading: "Speed Flags: thirty seconds of flags",
      lead: "Speed Flags is the thirty-second flag quiz for practice. A flag appears with two country names, and you pick the right one as fast as you can. A wrong answer costs three seconds, so guessing fast does not pay. Run it again as often as you like.",
      scoring: [
        "One point for every flag you get right in 30 seconds.",
        "A wrong answer costs 3 seconds.",
        "Practice only: no daily round and no leaderboard.",
      ],
      about: [
        "It is built for repetition: short, the same rules every time, and your own best score to beat. For the daily round with four names per flag and a board to compare with, play Flag Quiz.",
      ],
      faq: [
        { q: "Is Speed Flags a daily game?", a: "No. Speed Flags is practice only: unlimited runs and no daily board. The daily flag round is Flag Quiz." },
        { q: "How does the clock work in Speed Flags?", a: "You start with thirty seconds. Every flag shows two country names. A right answer brings the next flag at once, a wrong one takes three seconds off the clock." },
        { q: "What is a good score in Speed Flags?", a: "Ten flags in thirty seconds is a solid run. The page keeps your best run on this device, so the score to beat is your own." },
      ],
    },
    de: {
      heading: "Speed Flags: Flaggen erraten in dreißig Sekunden",
      lead: "Speed Flags ist das Flaggen-Quiz über dreißig Sekunden, zum Üben. Eine Flagge erscheint mit zwei Ländern, und du wählst so schnell wie möglich das richtige. Ein Fehler kostet drei Sekunden, schnell raten lohnt sich also nicht. Du kannst so oft spielen, wie du willst.",
      scoring: [
        "Ein Punkt für jede richtige Flagge in 30 Sekunden.",
        "Ein Fehler kostet 3 Sekunden.",
        "Nur zum Üben: keine tägliche Runde und keine Bestenliste.",
      ],
      about: [
        "Gemacht zum Wiederholen: kurz, immer dieselben Regeln, und dein eigenes bestes Ergebnis als Ziel. Die tägliche Runde mit vier Ländern pro Flagge und einer Bestenliste ist Flag Quiz.",
      ],
      faq: [
        { q: "Ist Speed Flags ein tägliches Spiel?", a: "Nein. Speed Flags ist nur zum Üben: beliebig viele Runden und keine Bestenliste des Tages. Die tägliche Flaggenrunde ist Flag Quiz." },
        { q: "Wie läuft die Uhr bei Speed Flags?", a: "Du startest mit dreißig Sekunden. Zu jeder Flagge stehen zwei Ländernamen. Eine richtige Antwort bringt sofort die nächste Flagge, eine falsche kostet dich drei Sekunden." },
        { q: "Was ist ein gutes Ergebnis bei Speed Flags?", a: "Zehn Flaggen in dreißig Sekunden sind eine gute Runde. Die Seite merkt sich deine beste Runde auf diesem Gerät, du spielst also gegen dich selbst." },
      ],
    },
  },
};

export function getGameCopy(slug: string, locale: Locale = "en"): GameCopy | null {
  return GAME_COPY[slug]?.[locale] ?? null;
}

/**
 * A target as a person says it: `Four guesses is a good result.`, `140 is a good result.`,
 * `Vier Versuche sind ein gutes Ergebnis.`, `+10 ist ein gutes Ergebnis.`
 */
function goodResult(target: string, locale: Locale): string {
  const counted = /^(\d+) (\D+)$/.exec(target);
  const said = counted ? `${sentenceNumber(Number(counted[1]), locale)} ${counted[2]}` : target;
  if (locale === "de") return `${said} ${counted ? "sind" : "ist"} ein gutes Ergebnis.`;
  return `${said} is a good result.`;
}

/** The questions every game shares, after its own. `target` is the game's target of the day as its tile prints it. */
function sharedGameFaq(locale: Locale, daily: boolean, target: string): { q: string; a: string }[] {
  if (locale === "de") {
    return [
      // A practice game has no leaderboard, so its answer does not promise one (24 December 2026).
      { q: "Brauche ich ein Konto?", a: daily ? "Nein. Es gibt keine Anmeldung. Spiel eine Runde und trag danach einen Namen in die Bestenliste ein, wenn du magst." : "Nein. Es gibt keine Anmeldung. Übungsrunden bleiben auf diesem Gerät." },
      daily
        ? { q: "Wann gibt es neue Runden?", a: "Um Mitternacht in Berlin. Alle bekommen dieselben Runden, und jede zählt einmal am Tag." }
        : { q: "Gibt es eine tägliche Runde?", a: "Nein, dieses Spiel ist nur zum Üben. Starte eine neue Runde, wann du willst." },
      daily
        ? { q: "Was ist ein gutes Ergebnis?", a: `${goodResult(target, locale)} Das ist das Tagesziel.` }
        : { q: "Was ist ein gutes Ergebnis?", a: goodResult(target, locale) },
      ...(daily ? [{ q: "Kann ich üben?", a: "Ja. Beim Üben gibt es immer neue Runden, und an der Bestenliste des Tages ändert sich nichts." }] : []),
    ];
  }
  return [
    { q: "Do I need an account?", a: daily ? "No. There is no login. Finish a game, then add a name to the leaderboard if you like." : "No. There is no login. Practice runs stay on this device." },
    daily
      ? { q: "When are there new games?", a: "At midnight in Berlin. Everyone gets the same games, and each counts once a day." }
      : { q: "Is there a daily round?", a: "No, this game is practice only. Start a new round whenever you like." },
    daily
      ? { q: "What is a good score?", a: `${goodResult(target, locale)} That is the target of the day.` }
      : { q: "What is a good score?", a: goodResult(target, locale) },
    ...(daily ? [{ q: "Can I practise?", a: "Yes. Practice deals new rounds as often as you like and never changes the daily leaderboard." }] : []),
  ];
}

/** What a shared question is about, and how a game's own question on the same thing reads. */
const SAME_QUESTION: readonly { shared: RegExp; own: RegExp }[] = [
  { shared: /^(When|Wann)\b/, own: /\b(When|Wann)\b/ },
  { shared: /practise|üben/, own: /unlimited|unbegrenzt/ },
  { shared: /good score|gutes Ergebnis/, own: /good score|gutes Ergebnis/ },
  { shared: /daily round|tägliche Runde/, own: /daily game|tägliches Spiel/ },
];

/**
 * Every question under a game: its own first, then the shared ones it has not answered in its own
 * words. The page prints this list and its FAQ structured data carries the same one.
 */
export function gameQuestions(slug: string, locale: Locale, daily: boolean, target: string): { q: string; a: string }[] {
  const own = getGameCopy(slug, locale)?.faq ?? [];
  const asked = own.map(item => item.q).join(" ");
  const shared = sharedGameFaq(locale, daily, target).filter(item => !SAME_QUESTION.some(rule => rule.shared.test(item.q) && rule.own.test(asked)));
  return [...own, ...shared];
}
