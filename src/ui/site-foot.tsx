"use client";

import { tableGames } from "@/content/table";
import { useLocale, useText } from "@/i18n/context";
import type { Localized } from "@/i18n/locale";
import { getDailyGames } from "@/lib/data/games";
import { gameHref } from "@/lib/game-href";
import { APP_STORE_URL } from "@/lib/seo/site";
import { cn } from "@/lib/utils";
import { ArrowUpRightIcon } from "@/ui/icons/arrow-up-right";
import { Link } from "@/ui/link";
import { LanguageSwitch } from "./language-switch";
import { SiteFeedback } from "./site-feedback";
import { GameName } from "./game-name";

interface FootLink { href: string; label: string; name?: boolean }

interface Words {
  label: string;
  places: string;
  games: string;
  more: string;
  legalLabel: string;
  placeLinks: readonly FootLink[];
  moreLinks: readonly FootLink[];
  legal: readonly FootLink[];
  app: string;
}

/*
 * A phone has no menu: the header keeps the leaderboard and You, and this foot is where every other place
 * is found. So every link stands here once and visible (Adam, 2 December 2026: no "More" to open), packed
 * into lines instead of columns. Lists, rankings, sources and credits have no other link on the site.
 */
const TEXT: Localized<Words> = {
  en: {
    label: "Footer", places: "Play", games: "Games", more: "More", legalLabel: "About this site",
    placeLinks: [
      { href: "/", label: "Today" }, { href: "/leaderboard", label: "Leaderboard" }, { href: "/weekly", label: "Place of the week" },
      { href: "/party", label: "Party" }, { href: "/practice", label: "Practice" }, { href: "/you", label: "You" },
    ],
    moreLinks: [
      { href: "/quiz", label: "Quizzes" }, { href: "/countries", label: "Countries" }, { href: "/categories", label: "Rankings" },
      { href: "/lists", label: "Lists" }, { href: "/archive", label: "Archive" }, { href: "/about", label: "About" }, { href: "/feedback", label: "Feedback" },
    ],
    legal: [
      { href: "/privacy", label: "Privacy" }, { href: "/terms", label: "Terms" }, { href: "/imprint", label: "Imprint" },
      { href: "/sources", label: "Sources" }, { href: "/credits", label: "Credits" }, { href: "/support", label: "Support" },
    ],
    app: "App Store",
  },
  de: {
    label: "Fußzeile", places: "Spielen", games: "Spiele", more: "Mehr", legalLabel: "Über diese Seite",
    placeLinks: [
      { href: "/", label: "Heute" }, { href: "/leaderboard", label: "Bestenliste" }, { href: "/weekly", label: "Ort der Woche" },
      { href: "/party", label: "Party" }, { href: "/practice", label: "Üben" }, { href: "/you", label: "Du" },
    ],
    moreLinks: [
      { href: "/quiz", label: "Quiz" }, { href: "/countries", label: "Länder" }, { href: "/categories", label: "Ranglisten" },
      { href: "/lists", label: "Listen" }, { href: "/archive", label: "Archiv" }, { href: "/about", label: "Über Countrivo" }, { href: "/feedback", label: "Feedback" },
    ],
    legal: [
      { href: "/privacy", label: "Datenschutz" }, { href: "/terms", label: "Nutzungsbedingungen" }, { href: "/imprint", label: "Impressum" },
      { href: "/sources", label: "Quellen" }, { href: "/credits", label: "Credits" }, { href: "/support", label: "Hilfe" },
    ],
    app: "App Store",
  },
};

const ALL_GAMES: Localized<string> = { en: "All games", de: "Alle Spiele" };

/** The foot of every page: the places, the nine games, what else there is, the legal line with the language and the app. */
export function SiteFoot({ className, feedback = true }: { className?: string; feedback?: boolean }) {
  const t = useText(TEXT), locale = useLocale();
  const daily = new Set(getDailyGames().map(game => game.slug));
  const games: FootLink[] = [...tableGames(locale).filter(game => daily.has(game.slug)).map(game => ({ href: gameHref(game.slug), label: game.title, name: true })), { href: "/games", label: ALL_GAMES[locale] }];
  const group = (title: string, links: readonly FootLink[]) => <nav className="site-foot-group" aria-label={title}>
    <p className="site-foot-title" aria-hidden="true">{title}</p>
    <ul>{links.map(link => <li key={link.href}><Link href={link.href} prefetch={false}>{link.name ? <GameName>{link.label}</GameName> : link.label}</Link></li>)}</ul>
  </nav>;
  return <footer className={cn("table-foot", "site-foot", className)} aria-label={t.label}>
    {feedback ? <SiteFeedback context="site" compact /> : null}
    {group(t.places, t.placeLinks)}
    {group(t.games, games)}
    {group(t.more, t.moreLinks)}
    <nav className="site-foot-legal" aria-label={t.legalLabel}>
      <ul>
        {t.legal.map(link => <li key={link.href}><Link href={link.href} prefetch={false}>{link.label}</Link></li>)}
        <li><LanguageSwitch long /></li>
        <li className="site-foot-app"><a href={APP_STORE_URL} rel="noopener">{t.app}<ArrowUpRightIcon size={14} /></a></li>
      </ul>
      <span className="site-foot-year">2026 Countrivo</span>
    </nav>
  </footer>;
}
