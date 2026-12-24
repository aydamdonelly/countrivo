import { Button } from "@/ui/button";
import { Header } from "@/ui/header";
import { PageMain } from "@/ui/page-main";
import { PageTitle } from "@/ui/page-title";
import { Clay } from "@/ui/clay";
import type { Locale, Localized } from "@/i18n/locale";

const TEXT: Localized<{ title: string; line: string; play: string; games: string }> = {
  en: { title: "No country at this address.", line: "The page you wanted is not on our map. Today’s games are.", play: "Play today’s games", games: "All games" },
  de: { title: "Hier liegt kein Land.", line: "Diese Seite ist nicht auf unserer Karte. Die Spiele von heute schon.", play: "Die Spiele von heute spielen", games: "Alle Spiele" },
};

/**
 * The 404: the static chrome, one line, and the way on. The one ink button opens the home, which is the next open game
 * of today for this device: the first of the chain for a stranger, the next one for somebody who has played. The page
 * itself reads no cookie, so it stays a file.
 */
export function NotFoundPage({ locale }: { locale: Locale }) {
  const t = TEXT[locale];
  return (
    <><Header locale={locale} /><PageMain className="frame table-frame frame-bar">
      <div className="system-page"><Clay object="cl-24" state="americas" alternate="afreu" /><PageTitle title={t.title} />
        <p className="t-body text-mute">{t.line}</p>
        <div className="flex flex-wrap items-center gap-4 mt-6">
          <Button href="/">{t.play}</Button>
          <Button variant="tertiary" href="/games">{t.games}</Button>
        </div>
      </div>
    </PageMain></>
  );
}
