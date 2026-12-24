"use client";

import { usePathname } from "next/navigation";
import { useText } from "@/i18n/context";
import { splitLocale, type Localized } from "@/i18n/locale";
import { NavigationLink } from "@/ui/navigation-link";

interface Place { href: string; label: string; also?: RegExp }

const PLACES: Localized<readonly Place[]> = {
  en: [
    { href: "/", label: "Today", also: /^\/games\/(?!speed-flags|capital-quiz)[^/]+$/ },
    { href: "/leaderboard", label: "Leaderboard", also: /^\/games\/[^/]+\/leaderboard$/ },
    { href: "/weekly", label: "Place of the week" },
    { href: "/party", label: "Party", also: /^\/party\// },
    { href: "/practice", label: "Practice", also: /^\/(?:practice\/|quiz|world-map-quiz|games\/(?:speed-flags|capital-quiz)(?:$|\/play))/ },
  ],
  de: [
    { href: "/", label: "Heute", also: /^\/games\/(?!speed-flags|capital-quiz)[^/]+$/ },
    { href: "/leaderboard", label: "Bestenliste", also: /^\/games\/[^/]+\/leaderboard$/ },
    { href: "/weekly", label: "Ort der Woche" },
    { href: "/party", label: "Party", also: /^\/party\// },
    { href: "/practice", label: "Üben", also: /^\/(?:practice\/|quiz|world-map-quiz|games\/(?:speed-flags|capital-quiz)(?:$|\/play))/ },
  ],
};

/** The five places of the site, for screens with room for words. The third is named after its game: "This week" is the week's table on the leaderboard page. */
export function HeaderNav({ label }: { label: string }) {
  const { path } = splitLocale(usePathname());
  const places = useText(PLACES);
  return <nav className="header-nav" aria-label={label}>
    {places.map(place => <NavigationLink key={place.href} href={place.href} aria-current={path === place.href || place.also?.test(path) ? "page" : undefined}>{place.label}</NavigationLink>)}
  </nav>;
}
