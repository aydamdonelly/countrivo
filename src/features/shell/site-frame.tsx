import type { ReactNode } from "react";
import type { Locale } from "@/i18n/locale";
import { deviceStreak } from "@/server/streak";
import { Header } from "@/ui/header";
import { LanguageOffer } from "@/ui/language-offer";

interface FrameProps {
  locale: Locale;
  children: ReactNode;
}

/** Header and column of a page that is the same for everyone. It reads no cookie, so the pages below it stay static. */
export function StaticFrame({ locale, children }: FrameProps) {
  return <><Header locale={locale} /><div className="frame table-frame">{children}</div></>;
}

/** Header and column of a page made for this device: the header carries its streak. */
export async function DeviceFrame({ locale, children }: FrameProps) {
  return <><Header streak={await deviceStreak()} locale={locale} offer={<LanguageOffer locale={locale} />} /><div className="frame table-frame">{children}</div></>;
}

/** A page that holds a game: the header steps aside on a phone while a round runs, and the game brings its own width. */
export async function PlaySite({ locale, children }: FrameProps) {
  return <div className="play-site"><Header streak={await deviceStreak()} locale={locale} play offer={<LanguageOffer locale={locale} />} /><div className="play-page">{children}</div></div>;
}
