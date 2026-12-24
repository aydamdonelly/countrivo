import type { ReactNode } from "react";
import type { Locale, Localized } from "@/i18n/locale";
import { NavigationLink } from "@/ui/navigation-link";
import { SkipLink } from "@/ui/skip-link";
import { Streak } from "@/ui/streak";
import { UserIcon } from "@/ui/icons/user";
import { TrophyIcon } from "@/ui/icons/trophy";
import { Wordmark } from "@/ui/wordmark";
import { HeaderNav } from "./header-nav";
import { LanguageSwitch } from "./language-switch";

interface HeaderProps {
  locale: Locale;
  /** The device's daily streak; left out on pages that are the same for everyone. */
  streak?: number;
  /** The line that offers the other language (`LanguageOffer`), from a frame that is made per request. This file stays free of request APIs: error pages render it in the browser. */
  offer?: ReactNode;
  /** The page holds a running game: on a phone the header gives its room to the board. */
  play?: boolean;
}

const TEXT: Localized<{ board: string; you: string; primary: string }> = {
  en: { board: "Leaderboard", you: "You", primary: "Primary" },
  de: { board: "Bestenliste", you: "Du", primary: "Hauptmenü" },
};

/** Wordmark, the five places there are, your streak and your page. On a phone the leaderboard and you stay; the rest is on the home. */
export function Header({ locale, streak = 0, play, offer }: HeaderProps) {
  const t = TEXT[locale];
  return <><SkipLink game={play} /><header className="site-header" data-play={play || undefined}>
    {offer}
    <div className="site-header-in">
      <Wordmark />
      <HeaderNav label={t.primary} />
      <div className="site-header-side" data-streak={streak >= 1 || undefined}>
        <NavigationLink href="/leaderboard" className="header-board"><TrophyIcon size={20} /><span>{t.board}</span></NavigationLink>
        {streak >= 1 ? <Streak n={streak} /> : null}
        <LanguageSwitch className="header-language" />
        <NavigationLink href="/you" className="header-you"><UserIcon size={20} /><span>{t.you}</span></NavigationLink>
      </div>
    </div>
  </header></>;
}
