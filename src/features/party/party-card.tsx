import type { ReactNode } from "react";
import type { Locale, Localized } from "@/i18n/locale";
import { Clay } from "@/ui/clay";
import { ChevronRightIcon } from "@/ui/icons/chevron-right";
import { NavigationLink } from "@/ui/navigation-link";
import "@/features/home/home.css";

interface PartyCardProps {
  locale: Locale;
}

const TEXT: Localized<{ title: string; line: string; go: string }> = {
  en: { title: "Play with friends", line: "One room, one code. Up to 12 race through the same flags at the same time.", go: "Open a room" },
  de: { title: "Mit Freunden spielen", line: "Ein Raum, ein Code. Bis zu 12 Leute spielen gleichzeitig um dieselben Flaggen.", go: "Raum aufmachen" },
};

/** The way into a party room from the home page: one heading, one line, one link. */
export function PartyCard({ locale }: PartyCardProps): ReactNode {
  const t = TEXT[locale];
  return <NavigationLink href="/party" className="party-card">
    <Clay object="cl-25" sizes="72px" />
    <span className="party-card-copy"><b>{t.title}</b><small>{t.line}</small></span>
    <span className="party-card-go">{t.go}<ChevronRightIcon size={18} /></span>
  </NavigationLink>;
}
