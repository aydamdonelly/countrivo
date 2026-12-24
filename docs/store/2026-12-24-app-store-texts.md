# App Store texts for nine dailies, English and German (draft, 24 December 2026)

Nothing here is entered anywhere. App Store Connect was not opened. The owner enters or changes every field.
`scripts/check-store-texts.mjs` counts every block below against Apple's limit and fails when a text names
a wrong number of games. Each text block is preceded by a `field:` marker that the check reads.

## What is live (read on 23 December 2026)

Source: Apple's public lookup (`itunes.apple.com/lookup?id=6782594305`, countries `us` and `de`) and the public
product pages. The keyword field is not public, so it is not known what is live there.

| Field | United States | Germany |
|---|---|---|
| Version | 1.0.2, released 26 November 2026 | the same |
| Name | Countrivo: Daily Geography | Countrivo: Daily Geography |
| Subtitle | Flag, Map & Country Quiz Games | Länder, Flaggen & Karten-Quiz |
| Promotional text | not readable from the page | "Sechs neue Geografie-Rätsel jeden Tag. ... Auf Englisch." |
| Description | "Seven new geography games every day ..." | "... mit acht Geografiespielen. Sechs Spiele bekommen jeden Tag ..." |
| What's new | Flag Quiz sprint, place under the result, Pinpoint borders, Capital Quiz | reminder, next daily, day share |
| Ratings | 0 | 2, average 5.0 |
| App languages | English | English |
| Screenshots | 6 iPhone, 6 iPad | the same |

Wrong against the product as it is now:
- Nine games are daily. The American text says seven, the German text says six and calls Flag Quiz practice.
- Size Up and Flag Mixer are named nowhere.
- The German texts say the games are in English. With the German site that is no longer true.
- The German "What's new" promises a reminder; it now comes at 8:00, in the phone's language.
- The six screenshots carry the old number in the picture.

## What people type (measured, not estimated)

No search volumes are given here: Apple publishes none without an Apple Ads account, and none was opened.
What was measured on 23 December 2026 is which words the apps use that Apple's own search returns for
fifteen queries in each store (`itunes.apple.com/search`, first 15 results per query, words in app names):

- **German store:** quiz 140, flaggen 44, länder 37, geographie 36, welt 32, world 27, hauptstädte 25,
  geography 21, geografie 20, learn 15, erdkunde 12, lernen 12, spiel 11, trivia 10, guess 10, erraten 6,
  raten 5, daily 5, weltkarte 5, allgemeinwissen 4.
- **American store:** quiz 123, geography 75, world 67, flags 39, capitals 22, game 21, trivia 20,
  countries 19, guess 18, flag 16, learn 14, maps 11, daily 8, states 7.

Where Countrivo stands in the same lists: place 10 in Germany and place 16 in the United States for
"daily geography", and not among the first 50 for any of the other fourteen queries (geografie quiz, erdkunde,
flaggen quiz, länder quiz, hauptstädte quiz, weltkarte quiz, länder raten, geography quiz, geography game,
flag quiz, country guessing game, map quiz, capitals quiz, worldle). This lookup is close to the store's
search but not identical to it.

Three things follow:
1. In Germany the name is English and holds none of the words Germans type. "Quiz" is in nearly every
   competing name. Both spellings are in use, "Geographie" (36) more than "Geografie" (20), plus "Erdkunde".
2. German searchers type "raten" and "erraten" ("Länder raten", "Flaggen erraten"), a word no English
   listing translates into.
3. In the United States the name and subtitle already hold the main words (daily, geography, flag, map,
   country, quiz, games). What is missing is in the keyword field: capital, guess, trivia, world, learn.

## Proposals, field by field

Timing: the promotional text can be changed at once. Name, subtitle, keywords, description, what's new,
screenshots and a German app language need a new version with a new build and a full review, so they go
together in one submission. Markers: **[now]** and **[next version]**.

### Name (30 characters)

<!-- field: en.name max 30 chars -->
```
Countrivo: Daily Geography
```
English: keep. It is the only query the app is found for.

<!-- field: de.name max 30 chars -->
```
Countrivo: Geografie-Quiz
```
German: new **[next version]**. Not a translation of the English name: "Daily" is no German search word,
"Quiz" is the strongest one, and the spelling with f is the one the site uses. The spelling with ph and
"Erdkunde" go into the keywords. The app that leads the German results for "geografie quiz" writes the
word with a hyphen too, so the hyphen does not seem to hurt; that is an observation, not a proof.

### Subtitle (30 characters)

<!-- field: en.subtitle max 30 chars -->
```
Flag, Map & Country Quiz Games
```
English: keep (live since 1.0.2).

<!-- field: de.subtitle max 30 chars -->
```
Länder, Flaggen & Karten raten
```
German: new **[next version]**. Live is "Länder, Flaggen & Karten-Quiz". With "Quiz" in the name the
subtitle can carry "raten", which makes "Länder raten" and "Flaggen raten" with the same three nouns.

### Keywords (100 bytes, commas, no spaces, no word from name or subtitle)

<!-- field: en.keywords max 100 bytes -->
```
trivia,world,guess,capital,atlas,globe,earth,puzzle,learn,nation,border,size,color,higher,lower,stat
```
English **[next version]**. Against the draft of November: "learn", "size" and "color" are new (Size Up,
Flag Mixer, and "learn" is in fourteen competing names); "geo", "continent" and "draft" left. No name of
another app and no brand is in it, as Apple asks.

<!-- field: de.keywords max 100 bytes -->
```
geographie,erdkunde,weltkarte,hauptstadt,täglich,spiel,rätsel,welt,wissen,lernen,schätzen,europa
```
German **[next version]**. An umlaut counts two bytes. No word of the German name or subtitle is repeated.
The German store also reads the English (U.K.) keywords, so English words are not needed here.

<!-- field: en-GB.keywords max 100 bytes -->
```
trivia,world,guess,capital,atlas,globe,earth,puzzle,learn,nation,neighbour,pub,colour,size,stats
```
English (U.K.), if that language is added **[next version]**: British spelling, and "pub" beside "quiz".

### Promotional text (170 characters) **[now]**

<!-- field: en.promo max 170 chars -->
```
Nine short geography games, new every day. Find the hidden country, size countries by eye, fix a flag’s color and climb today’s leaderboard. Free, no ads, no account.
```

<!-- field: de.promo max 170 chars -->
```
Neun kurze Geografie-Spiele, jeden Tag neu. Finde das gesuchte Land, schätze Größen, misch Flaggenfarben und steig in der Bestenliste von heute. Kostenlos, ohne Werbung.
```
The German one may be entered only when the German site is live: it no longer says "Auf Englisch".
Until then, replace only the number in the live text ("Neun neue Geografie-Rätsel jeden Tag. ...").

### Description (4,000 characters) **[next version]**

<!-- field: en.description max 4000 chars -->
```
Nine short geography games, new every day. Free, with no ads and no account.

Everyone gets the same nine boards. Play one in a minute or all nine in about ten, and see at once where you stand: today's leaderboard is right beside the game, with your own row in it.

THE NINE DAILY GAMES
• Higher or Lower: ten calls on one number about the world. The last three count double.
• GeoWordle: find the hidden country in six guesses. Every guess shows distance and direction.
• Flag Quiz: twenty seconds, as many flags as you can name.
• Pinpoint: place five countries on a blank world map.
• Size Up: slide a country until it is as big as it really is.
• Stat Guesser: guess five numbers, with two countries as a sense of scale.
• Flag Mixer: one color of a flag is wrong. Mix it back by eye.
• Blind Pick: eight countries, eight world rankings. Find the best fit.
• Country Draft: pick famous people from five countries and give each the job that fits.

TODAY'S LEADERBOARD
After every game you see your place, how the others did and who is just ahead of you. Put your name in your own row if you like. Without a name you still play and still count, as a guest.

ONE AFTER THE OTHER
The next game is always one tap away, and your day adds up across all nine. Keep a streak by playing at least one game a day.

PRACTICE AND MORE
Play any game again in practice as often as you like, try Speed Flags and Capital Quiz, look at earlier days, and read up on every country.

GOOD TO KNOW
• Free. No advertisements, no subscriptions, no in-app purchases.
• No account and no sign-in. Results save by themselves.
• In English and German.
• An optional reminder at 8:00 when you have not played yet. Never more than one a day.
• New boards every day at midnight, Berlin time. An internet connection is required.
```

<!-- field: de.description max 4000 chars -->
```
Neun kurze Geografie-Spiele, jeden Tag neu. Kostenlos, ohne Werbung und ohne Konto.

Alle bekommen dieselben neun Aufgaben. Spiel eine in einer Minute oder alle neun in etwa zehn, und du siehst sofort, wo du stehst: Die Bestenliste von heute steht direkt neben dem Spiel, mit deiner eigenen Zeile.

DIE NEUN SPIELE DES TAGES
• Higher or Lower: zehn Vergleiche zu einer Zahl über die Welt. Die letzten drei zählen doppelt.
• GeoWordle: Finde das gesuchte Land in sechs Versuchen. Jeder Versuch zeigt Entfernung und Richtung.
• Flag Quiz: zwanzig Sekunden, so viele Flaggen wie du schaffst.
• Pinpoint: Setz fünf Länder auf eine leere Weltkarte.
• Size Up: Zieh ein Land auf seine wahre Größe.
• Stat Guesser: Schätz fünf Zahlen, zwei Länder geben dir ein Gefühl für die Größe.
• Flag Mixer: Eine Farbe der Flagge stimmt nicht. Misch sie nach Augenmaß zurück.
• Blind Pick: acht Länder, acht Ranglisten. Wer passt wohin?
• Country Draft: Wähl berühmte Menschen aus fünf Ländern und gib jedem das Amt, das zu ihm passt.

DIE BESTENLISTE VON HEUTE
Nach jedem Spiel siehst du deinen Platz, wie die anderen waren und wer knapp vor dir liegt. Trag deinen Namen in deine eigene Zeile ein, wenn du magst. Ohne Namen spielst und zählst du trotzdem, als Gast.

EINS NACH DEM ANDEREN
Das nächste Spiel ist immer nur einen Fingertipp entfernt, und dein Tag zählt über alle neun zusammen. Für deine Serie reicht ein Spiel am Tag.

ÜBEN UND MEHR
Spiel jedes Spiel so oft du willst zur Übung, probier Speed Flags und Capital Quiz, sieh dir frühere Tage an und lies nach, was es über jedes Land zu wissen gibt.

GUT ZU WISSEN
• Kostenlos. Keine Werbung, keine Abos, keine In-App-Käufe.
• Kein Konto, keine Anmeldung. Ergebnisse speichern sich von selbst.
• Auf Deutsch und Englisch.
• Auf Wunsch eine Erinnerung um 8 Uhr, wenn du noch nicht gespielt hast. Nie mehr als eine am Tag.
• Neue Aufgaben jeden Tag um Mitternacht, Berliner Zeit. Zum Spielen brauchst du eine Internetverbindung.
```

Two lines depend on other parts of the rebuild and are true only once those are live: "In English and
German" and the sentence about the leaderboard beside the game. If the weekly round and the party rooms
ship with the same release, one more block can follow "ONE AFTER THE OTHER"; it is not counted above:

```
THIS WEEK'S PLACE AND FRIENDS
Every day you play opens one clue to a place. Guess it at the weekend. Or open a room, send four letters to friends and race the same questions.
```
```
DER ORT DER WOCHE UND FREUNDE
Jeder Tag, an dem du spielst, bringt dir einen Hinweis auf einen Ort. Am Wochenende rätst du ihn. Oder du machst einen Raum auf, schickst vier Buchstaben an Freunde und ihr spielt dieselben Fragen um die Wette.
```

### What's new **[next version]**

<!-- field: en.whatsnew max 4000 chars -->
```
Two new daily games: Size Up (slide a country to its true size) and Flag Mixer (mix a flag’s missing color by eye). That makes nine. Today’s leaderboard now sits beside every game, your own row takes your name, and the next game is one tap away. Countrivo also speaks German now, and the daily reminder comes at 8:00, only if you have not played yet.
```

<!-- field: de.whatsnew max 4000 chars -->
```
Zwei neue tägliche Spiele: Size Up (zieh ein Land auf seine wahre Größe) und Flag Mixer (misch die fehlende Farbe einer Flagge nach Augenmaß). Damit sind es neun. Die Bestenliste von heute steht jetzt neben jedem Spiel, deine eigene Zeile nimmt deinen Namen auf, und das nächste Spiel ist nur einen Fingertipp entfernt. Countrivo gibt es jetzt auch auf Deutsch, und die tägliche Erinnerung kommt um 8 Uhr, nur wenn du noch nicht gespielt hast.
```

## Screenshots the store needs

Sizes, from Apple's specification page as read on 23 December 2026: iPhone large display 1320 x 2868
(also accepted 1290 x 2796 and 1260 x 2736), iPhone medium display 1206 x 2622 (also 1179 x 2556), iPad
13 inch 2064 x 2752 (also 2048 x 2732) because the app runs on iPad. Up to ten per size, PNG or JPEG
without transparency. The six live pictures are 1206 x 2622 and were accepted; which slot App Store
Connect insists on is shown there on the day and should be read there.

Make each scene once at 1320 x 2868 and once at 2064 x 2752, per language. Caption above the screen in
Erode on the paper ground, the real screen below it. Only practice boards or made-up days, never today's
answers, and no invented names on a real board: use a board with labelled sample players or the owner's
own row. The first three pictures are the ones the search result shows.

| # | Scene | English caption | German caption |
|---|---|---|---|
| 1 | Home: the first game open and playable, the chain of nine above it, some games already coloured | 9 geography games, new every day | 9 Geografie-Spiele, jeden Tag neu |
| 2 | GeoWordle after three guesses: distances, arrows, the map narrowed down | Find the hidden country | Finde das gesuchte Land |
| 3 | A result: place in ember, the dots of the others, the board with the own row and the name field | See where you stand today | Sieh, wo du heute stehst |
| 4 | Size Up, mid-slide: the real country left, the one being sized right | How big is it really? | Wie groß ist es wirklich? |
| 5 | Flag Quiz in the sprint: a flag, four names, the clock | 20 seconds, name the flags | 20 Sekunden, nenn die Flaggen |
| 6 | Pinpoint: pin set, borders shown, distance | Place it on a blank map | Setz es auf die leere Karte |
| 7 | Flag Mixer: the three sliders, one colour nearly right | Mix the missing colour | Misch die fehlende Farbe |
| 8 | Country Draft: five seats, one country taken | Build a world cabinet | Stell dein Kabinett auf |
| 9 | The next game docked under a result, nine marks with four filled | One game leads to the next | Ein Spiel führt zum nächsten |
| 10 | The end of the day: all nine played, place of the day | Free. No ads. No account. | Kostenlos. Ohne Werbung. Ohne Konto. |

Higher or Lower, Stat Guesser and Blind Pick have no picture of their own: ten is the limit, and their
boards say less in a still picture than the seven above. If a picture has to go, drop 9.

## Other things this release changes in the store

- **App language German.** The store shows "Languages: English" until the app bundle holds a German
  localisation (`de.lproj`), which needs the new build anyway.
- **Review notes.** The notes of 1.0.2 say reminders are optional; add: the app asks once, after the
  second finished game of a day, the system dialog appears only after "Yes, at 8:00", and the reminder
  can be switched off in the system settings.
- **Push entitlement.** `ios/App/App/App.entitlements` says `development` in the repository; the store
  build must carry `production` or no reminder arrives. To be looked at in Xcode when the build is made.
- **Privacy label.** A device token, a time zone and a language (English or German) are stored for the
  reminder, tied to the device, not to a person. If the label does not list "Device ID, app functionality,
  not linked to identity", add it.
