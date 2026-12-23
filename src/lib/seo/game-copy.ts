/**
 * Landing-page prose per game: a short "about" (what it is, who it is for, what
 * it trains) and three FAQs. Written for people first and for the queries they
 * actually type (flag quiz, guess the country, geography quiz, country wordle,
 * country draft). No invented numbers: counts come from
 * the game definitions.
 */
export interface GameCopy {
  /** The landing's h1 when it should say more than the game's name. */
  h1?: string;
  /** The landing's line under the h1; the game cards keep the short promise. */
  subline?: string;
  /** The landing h1 when it should say more than the game title. */
  heading?: string;
  /** One visible answer paragraph under the hero, written to be quoted on its own. */
  lead?: string;
  about: string[];
  faq: { q: string; a: string }[];
}

export const GAME_COPY: Record<string, GameCopy> = {
  "country-draft": {
    subline: "The daily world draft. Draft five famous people, conquer the world.",
    about: [
      "Country Draft is a free daily world draft game: draft five famous people, give each one a cabinet job and conquer the world. Each of five rounds offers three countries. Open one to meet three of its famous people, choose one person and give them a job: Leader, Army, Money, Voice or Science & ideas.",
      "Each person earns up to 25 points for how well the job fits their career and up to 10 for fame. Their points and the reason appear after you confirm the appointment. Each job can be used once. Bonuses reward a cabinet with no bad fits, people from three world regions and a mix of earlier and recent eras.",
      "Everyone gets the same country choices each day. The board resets at midnight Berlin time, and the maximum is 195 points. No account is needed. After finishing, you can add a name to the leaderboard or keep your result private.",
    ],
    faq: [
      { q: "Is this the game where you draft five people and conquer 195 countries?", a: "Yes. Choose a country, pick a person, give them a job. After five rounds, your cabinet earns a score out of 195 and paints that share of the world map." },
      { q: "Is Country Draft like the 195-0 game?", a: "Country Draft is its own game, made by Countrivo and not affiliated with 195-0. The idea is similar: draft famous people into the jobs of a cabinet and see how much of the world they conquer. Here a perfect cabinet scores 195 and paints every country on the map, and everyone gets the same new board each day." },
      { q: "How is the score out of 195 worked out?", a: "Each appointment earns up to 25 for the job and up to 10 for fame. Five appointments can reach 175. Three cabinet bonuses add up to 20 more: eight when every job has a fit of 12 or more, six for three regions and six for mixing eras." },
      { q: "When do I see the points?", a: "As soon as you choose a job for the person. Choosing a person is safe: closing the job list puts them back. Choosing a job is final, so the reveal cannot be used to try every person before deciding." },
      { q: "Can I choose the country?", a: "Yes. Every round offers three countries from at least two world regions. Tap one to open it. You cannot switch countries after opening it." },
      { q: "Is there a random bonus?", a: "No. Identical appointments earn the same score. The daily board is shared, and the cabinet bonuses follow from the people you choose." },
      { q: "Can I play more than once a day?", a: "You get one daily run per device. Practice offers fresh boards without affecting the daily leaderboard." },
      { q: "What happened to the game about placing countries on statistics?", a: "That game is now Blind Pick. Eight countries arrive one at a time and you place them on eight world rankings, trying to match the perfect board." },
    ],
  },
  "blind-pick": {
    about: [
      "Blind Pick is a daily geography strategy game. Eight statistics are on the board, such as total population, economic output in USD, the percentage of land covered by forest or the percentage of people using the internet. Each category shows what it measures. Eight countries arrive one at a time, and for each one you decide which open stat it should take. You can undo your most recent placement once, including the last pick before choosing See result. You do not know which countries are still to come.",
      "World rank #1 means the highest value. Rankings include sovereign states with available data for that statistic, so a slot can read #12 of 193. Blind Pick finds the arrangement with the lowest total rank using the same eight countries exactly once each. Your score is the extra rank points above that arrangement. Perfect is zero, par is +10. Everyone gets the same eight countries on the same day, one shot each, and the result sits on the global board until midnight in Berlin.",
    ],
    faq: [
      { q: "How is Blind Pick scored?", a: "Each country scores its world rank on the category you chose. #1 is the highest value among countries with available data. Your eight ranks are added up and compared with the lowest total possible using these same eight countries, each once. The difference is your score: Perfect, or +N over perfect. Par is +10." },
      { q: "Can I play Blind Pick more than once a day?", a: "The daily board is one shot. Practice mode gives you a fresh, random board as often as you like, and practice runs never touch the leaderboard." },
      { q: "Is Blind Pick the same as the game where you draft five people and conquer 195 countries?", a: "No. That one is Country Draft, the cabinet draft, at countrivo.com/games/country-draft. Blind Pick is about placing real countries on the statistics where they rank highest, and it carried the Country Draft name until August 2026." },
    ],
  },
  "flag-quiz": {
    heading: "Flag Quiz: guess the flag",
    lead: "Flag Quiz is a free daily guess-the-flag game. You get twenty seconds to name as many flags as you can, choosing from four country names for each one, and a wrong answer takes two seconds off the clock. Everyone sees the same flags each day, and practice deals new flags as often as you like, without an account.",
    about: [
      "Flag Quiz is a free daily flag sprint: twenty seconds to name as many flags of sovereign states as you can, four names per flag. Everyone gets the same flags in the same order that day, so the daily leaderboard shows who named the most in twenty seconds. Practice mode deals new flags every run and leaves out today's daily flags.",
      "The first flags are widely known; after that any sovereign state can appear, and its wrong names come from its lookalike family or its neighbours. A wrong answer costs two seconds, so a quick guess is not free. When the clock runs out, the result lists every flag you saw with its country, so you learn the ones you missed.",
    ],
    faq: [
      { q: "Which flags are in the flag quiz?", a: "The flags of the world's sovereign states. The first six flags of a run are widely known. After that any sovereign state can appear, with lookalike flags among the wrong names." },
      { q: "How is the flag quiz scored?", a: "One point for every flag you name in twenty seconds. A wrong answer scores nothing and takes two seconds off the clock. Par is 8. Equal scores share a rank on the daily board." },
      { q: "When does the clock start?", a: "When you press Start. The clock runs on the server, so a slow phone or a reload does not stop it. Each answer counts when it reaches the server, with a short allowance for an answer already on its way when the time runs out." },
      { q: "How is Flag Quiz different from Speed Flags?", a: "Flag Quiz is the daily one: twenty seconds, four names per flag and the same flags for everyone that day. Speed Flags gives you thirty seconds and two names per flag, a wrong answer costs three seconds, and there is no daily board, so you can run it again straight away." },
      { q: "What is the best way to learn flags?", a: "Play short rounds and read the list at the end: it shows every flag you saw with its country, so the misses are easy to spot. Learn lookalikes in pairs, such as Chad and Romania or Indonesia and Monaco, because the wrong names in the quiz come from those families." },
      { q: "Is there a daily flag quiz?", a: "Yes. The daily sprint shows the same flags to everyone and resets at midnight Berlin time. You get one daily run. Practice mode is unlimited and never changes the leaderboard." },
    ],
  },
  "geo-wordle": {
    h1: "GeoWordle: guess the country",
    subline: "A Wordle-style geography game. Find the hidden country in six guesses.",
    about: [
      "GeoWordle is a free daily Wordle-style geography game: find the hidden country in six guesses using distance and direction clues. A world map plots your guesses, and words such as warm or hot show how close they are. Play the daily puzzle or unlimited practice in your browser on a phone, tablet or computer, without an account or download.",
      "Choose the daily puzzle to solve the same country as everyone else, or unlimited practice for a fresh puzzle after every round. The daily resets at midnight Europe/Berlin time. Share your result without revealing the answer, then compare guesses with friends.",
    ],
    faq: [
      { q: "Can I play GeoWordle unlimited?", a: "Yes. Choose unlimited practice below the Play daily button. Each new round hides another country and gives you six guesses. Practice is free and does not affect the daily leaderboard." },
      { q: "How do the distance and direction clues work?", a: "Distances approximate the nearest mapped borders using Natural Earth 1:50m geometry, rounded to kilometres. Neighbours show 0 km. A territory without a mapped border uses centre distance and says so on its row. The arrow is the bearing from the guessed country's reference centre toward the answer's reference centre. Warm and hot describe distance, not the probability of being correct." },
      { q: "When does today's GeoWordle reset?", a: "A new daily country arrives at midnight Europe/Berlin time. Everyone gets the same answer for that day. Finish today's puzzle once, then choose practice to keep playing while you wait." },
      { q: "Is GeoWordle the same as Worldle or Globle?", a: "GeoWordle on Countrivo is a separate country guessing game. This version starts with a hidden country and a world map, then gives you distance and direction clues after each guess. You have six attempts, with a daily puzzle and unlimited practice. No country silhouette is given as the starting clue." },
      { q: "What is a good first guess?", a: "Start with a country you can place confidently on the map. Use both the distance and the arrow to choose your next region, then compare all your clues. If a guess is thousands of kilometres away, move to the indicated region before trying neighbouring countries." },
      { q: "How many guesses do I get?", a: "Six in both daily and practice. After two misses, you may spend one guess to see an outline clue. Solving in fewer used guesses ranks higher on the daily board. After a win or loss, the game reveals the answer on the map." },
      { q: "Is GeoWordle free without signing up?", a: "Yes. Daily and unlimited practice are free. Countrivo has no accounts. After finishing the daily, you can optionally add a name to the leaderboard." },
    ],
  },
  "higher-or-lower": {
    about: [
      "Higher or Lower with countries: one statistic a day and ten calls along a chain of eleven countries. Is the next country higher or lower than the one before it? After each call the country you just called becomes the next one to beat, so the number moves up and down all the way. A wrong call costs you the point, not the run.",
      "It starts easy and gets close fast. The first pair is far apart, the last ones sit a few places from each other in the world ranking, and calls 8 to 10 count double. Everyone plays the same chain each day, so scores out of 13 compare directly. Par is 9.",
    ],
    faq: [
      { q: "How is Higher or Lower scored?", a: "Calls 1 to 7 are worth 1 point and calls 8 to 10 are worth 2, so a perfect day is 13. A wrong call scores nothing but the run carries on to call 10." },
      { q: "Which stats appear?", a: "One a day, rotating through population, total area, total GDP, GDP per person, life expectancy, urban share, internet use, forest cover and fertility, ranked over sovereign states from public sources such as the World Bank. Each statistic appears at least seven days apart. The game shows its dataset year." },
      { q: "Can I practice Higher or Lower?", a: "Yes. Practice is an endless chain on any stat other than today's, and one wrong call ends the streak. It never affects the daily board." },
    ],
  },
  "stat-guesser": {
    about: [
      "Stat Guesser is geography trivia with numbers. Five rounds, each a country and a statistic: what is the population of Brazil, the GDP per person of Norway, the forest cover of Finland. You slide a pin along a ruler, with two well-known countries marked for scale, and the closer you land, the more points you score. It is the game for people who like being roughly right about the world.",
    ],
    faq: [
      { q: "How is Stat Guesser scored?", a: "Up to 100 points a round. On population, area and GDP, being twice off still scores 70 and ten times off scores 0. On percentages, every point off costs 4. The last round counts double, so 600 is the maximum and par is 300." },
      { q: "Which statistics appear in Stat Guesser?", a: "Population, area, GDP, GDP per person, the share of people living in cities, the share of people online and forest cover, from public sources such as the World Bank." },
    ],
  },
  "size-up": {
    about: [
      "Size Up is a free country size comparison game. A well-known country stands at its true size, and beside it a second country starts at exactly the same size. Slide until it is as big as it really is, lock in, and the true outline appears over yours with the real area. Five countries make a board, new every day and the same for everyone.",
      "Every outline is drawn in an equal-area projection centred on its own country, all at one scale, so Greenland-style map distortion plays no part: what you see is the real size. Areas come from the same country data as the country pages.",
    ],
    faq: [
      { q: "How is Size Up scored?", a: "Up to 100 points a round, by how close your area is to the real one. Twice or half the real area still scores 70, ten times off scores 0. The fifth round counts double, so 600 is the maximum." },
      { q: "Why do countries look different from a world map?", a: "Most world maps stretch countries far from the equator. Size Up draws each country in an equal-area projection centred on itself, so the countries of the far north, such as Canada and Russia, appear at their true size beside the others." },
      { q: "Which countries are in Size Up?", a: "Sovereign states large enough to read as a shape: at least 10,000 km², not scattered over many small islands, and with an outline that matches the official area. That leaves 155 countries. The reference beside them is always a widely known one." },
    ],
  },
  "capital-quiz": {
    about: [
      "Capital Quiz is a free capital cities quiz. Each round names a sovereign country and offers four cities. The three wrong ones are capitals of countries in the same part of the world, so knowing the continent is not enough. After every pick the right capital is shown, with one line of explanation where a country splits the capital role.",
      "A round is ten countries. Play the whole world, or keep to Africa, the Americas, Asia, Europe or Oceania. Capital names come from the same country dataset as the country pages.",
    ],
    faq: [
      { q: "Which countries are in Capital Quiz?", a: "Sovereign states only, no territories. Countries whose capital is disputed are left out, and so are countries whose name gives the capital away, such as Monaco, Mexico or Tunisia. That leaves 180 countries. Their capitals can still appear as wrong options." },
      { q: "What about countries with more than one capital?", a: "South Africa and Bolivia split the capital role between cities. Only one of their capitals is offered among the four cities, so there is always exactly one right answer, and the answer line explains the split." },
      { q: "Can I quiz one continent?", a: "Yes. Before the first pick, choose Africa, the Americas, Asia, Europe or Oceania. Each continent deals ten of its own countries." },
    ],
  },
  "flag-mixer": {
    subline: "One colour of a flag is wrong. Mix it back by eye, from memory.",
    about: [
      "Flag Mixer is a free flag colour game. Each round shows a real flag with one of its colours swapped for a wrong one. Three sliders, hue, vividness and lightness, mix it back. Lock in and your flag sits beside the real one, with points for how close the two shades look and one line on how yours differs.",
      "A board is five flags, new every day and the same for everyone, from well-known flags in everyday reds and blues to unusual shades at the end. The answer is always the shade in our flag set, the open-source flag-icons collection, and never a claim about an official colour standard.",
    ],
    faq: [
      { q: "How is Flag Mixer scored?", a: "Each flag scores 0 to 100 by how different your mix looks from the shade in our flag set. A difference too small to see scores 100, a clearly recognisable but imperfect match scores about 70, and a clearly different colour scores little or nothing. The last flag counts double, so 600 is the maximum and par is 400." },
      { q: "Which flags and colours can come up?", a: "147 flags of sovereign states. A colour is only asked for when it is a flat red, orange, yellow, green or blue that covers at least 15 percent of the flag. White, black and small details are never asked for." },
      { q: "Are these the official flag colours?", a: "No. The target is the shade in our flag set. Many countries define their colours in law or in a colour standard, and printed and screen versions differ, so a mix that looks a little different from ours is not wrong about the real flag." },
    ],
  },
  "speed-flags": {
    about: [
      "Speed Flags is the thirty-second flag quiz: two names per flag, as many right as you can before the timer ends. A wrong answer costs three seconds, so guessing fast does not pay. Practice only, built for repetition.",
    ],
    faq: [{ q: "Is Speed Flags a daily game?", a: "No, Speed Flags is practice only: unlimited runs, no leaderboard." }],
  },
};

export function getGameCopy(slug: string): GameCopy | null {
  return GAME_COPY[slug] ?? null;
}
