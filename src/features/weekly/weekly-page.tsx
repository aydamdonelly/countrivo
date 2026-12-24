import type { Metadata } from "next";
import { breadcrumbList, graph, jsonLdProps, SITE_URL, webPage } from "@/features/seo/breadcrumbs";
import { localePath, type Locale, type Localized } from "@/i18n/locale";
import { dateModifiedFor } from "@/lib/seo/last-modified";
import { buildPageMetadata } from "@/lib/seo/page-metadata";
import type { WeekReveal } from "@/lib/weekly/types";
import { getClock } from "@/server/clock";
import { currentWeek, earlierWeeks, lastWeek } from "@/server/weekly";
import { Clay } from "@/ui/clay";
import { Flag } from "@/ui/flag";
import { PageMain } from "@/ui/page-main";
import { SiteFoot } from "@/ui/site-foot";
import { WeekOn } from "./week-on";
import { WeekRound } from "./week-round";
import { Coordinates, WeekStory, WeekTold } from "./week-told";
import { WEEK_TEXT, weekRange, wholeDate } from "./words";
import "./weekly.css";

const SEO: Localized<{ title: string; description: string }> = {
  en: {
    title: "This Week's Place: Four Clues, One Guess on the Map | Countrivo",
    description: "A new place every Monday. A daily geography game opens one clue a day until Thursday. From Friday you guess once on the map, then read the story of the place.",
  },
  de: {
    title: "Der Ort der Woche: vier Hinweise, ein Tipp | Countrivo",
    description: "Jeden Montag ein neuer Ort. Bis Donnerstag öffnet ein Tagesspiel jeden Tag einen Hinweis. Ab Freitag tippst du einmal auf der Karte und liest die Geschichte.",
  },
};

export function weeklyMetadata(locale: Locale): Metadata {
  return buildPageMetadata({ path: "/weekly", locale, title: { absolute: SEO[locale].title }, description: SEO[locale].description, ogTitle: WEEK_TEXT[locale].title, image: "site" });
}

/** What stands over each part of a round: the closed globe, the pin, the open globe. */
const STEP_CLAY = [{ object: "cl-24", state: "cloth" }, { object: "cl-03", state: "deep", tone: "color" }, { object: "cl-24", state: "afreu" }] as const;

/**
 * The page as a page of the site, and the places that are over as a list of places with their stories. The
 * running one is never in it. Before the first round is over the list is left out and the page still says what it is.
 */
function placesJsonLd(locale: Locale, places: readonly WeekReveal[]): object {
  const url = `${SITE_URL}${localePath(locale, "/weekly")}`;
  return graph([
    breadcrumbList([{ name: "Countrivo", path: localePath(locale, "/") }, { name: WEEK_TEXT[locale].title, path: localePath(locale, "/weekly") }]),
    webPage({ path: "/weekly", name: WEEK_TEXT[locale].title, dateModified: dateModifiedFor("page:weekly"), locale }),
    ...(places.length ? [{
      "@type": "ItemList", "@id": `${url}#places`, name: WEEK_TEXT[locale].earlierTitle, inLanguage: locale, numberOfItems: places.length,
      itemListElement: places.map((place, index) => ({
        "@type": "ListItem", position: index + 1,
        item: {
          "@type": "Place", "@id": `${url}#${place.weekKey}`, name: place.name, description: place.story,
          geo: { "@type": "GeoCoordinates", latitude: place.lat, longitude: place.lon },
          containedInPlace: place.countries.map(country => ({ "@type": "Country", name: country.name })),
          subjectOf: { "@type": "WebPage", url: place.source.url },
        },
      })),
    }] : []),
  ]);
}

export async function WeeklyPage({ locale }: { locale: Locale }) {
  const t = WEEK_TEXT[locale];
  const [view, last, earlier, now] = await Promise.all([currentWeek(locale), lastWeek(locale), earlierWeeks(locale), getClock()]);
  const clock = { resetAt: now.resetAt, now: now.now };
  const past = [...(last ? [last.reveal] : []), ...earlier];
  return <><PageMain>
    <div className="week-page">
      {view.status === "running" ? <WeekRound key={view.weekKey} initial={view} clock={clock} /> : <section className="week-round" data-phase={view.status}>
        <header className="week-head">
          <h1>{t.title}</h1>
          <p>{view.status === "before" ? t.before(wholeDate(view.startsOn ?? view.weekKey, locale)) : t.pause}</p>
        </header>
        <div className="week-how">
          <h2>{t.stepsTitle}</h2>
          <ol>{t.steps.map(([when, what, how], index) => <li key={when}>
            <Clay {...STEP_CLAY[index]} sizes="88px" loading="eager" />
            <small>{when}</small><b>{what}</b><p>{how}</p>
          </li>)}</ol>
          <WeekOn locale={locale} view={view} clock={clock} />
        </div>
      </section>}
      {last ? <section className="week-last" id="last"><WeekTold locale={locale} reveal={last.reveal} board={last.board} last /></section> : null}
      {earlier.length ? <section className="week-earlier" id="earlier">
        <h2>{t.earlierTitle}</h2>
        <ul>{earlier.map(place => <li key={place.weekKey} id={place.weekKey}>
          <details>
            <summary>
              <span className="week-earlier-name"><b>{place.name}</b><span>{place.countries.map(country => <span key={country.iso2}><Flag iso2={country.iso2} size="xs" alt="" />{country.name}</span>)}</span>
                <span className="week-earlier-date num">{t.weekOf(weekRange(place.weekKey, locale))}</span></span>
            </summary>
            <div className="week-earlier-body"><p className="week-where"><Coordinates lat={place.lat} lon={place.lon} /></p><WeekStory locale={locale} reveal={place} /></div>
          </details>
        </li>)}</ul>
      </section> : null}
      <script {...jsonLdProps(placesJsonLd(locale, past))} />
    </div>
    </PageMain><SiteFoot />
  </>;
}
