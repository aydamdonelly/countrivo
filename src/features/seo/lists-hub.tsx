import { getCategoryBySlug } from "@/lib/data/categories";
import { LISTS } from "@/content/lists";
import { LISTS_HUB, LISTS_INTRO } from "@/content/hubs";
import { GameRow } from "@/ui/game-row";
import { Icon } from "@/ui/icons";
import { PageTitle } from "@/ui/page-title";
import { Prose } from "@/ui/prose";
import { SectionHead } from "@/ui/section-head";
import { PageMain } from "@/ui/page-main";
import { SiteFoot } from "@/ui/site-foot";
import { StatIcon } from "@/ui/icons/stat";
import "./seo.css";

/**
 * /lists (blueprint 7.12): the 15 curated rankings. The lead mark says what a list is
 * made of, the stat icon for a ranking and the globe for a continent.
 */
export function ListsHub() {
  return (
    <><PageMain>
      <PageTitle title={LISTS_HUB.h1} meta={`${LISTS.length} curated rankings`} />
      <details className="info-disclosure"><summary>About these lists</summary><Prose paragraphs={LISTS_INTRO} /></details>

      <section className="ls lists-rows">
        {LISTS.map((list) => {
          const category = list.source.kind === "stat" ? getCategoryBySlug(list.source.category) : null;
          return (
            <GameRow
              key={list.slug}
              href={`/lists/${list.slug}`}
              title={list.hubTitle}
              lead={category ? <StatIcon slug={category.slug} size={24} /> : <Icon name="globe" size={24} />}
            />
          );
        })}
      </section>

      <section className="ls">
        <SectionHead title="Test yourself" fact="5 games" />
        <GameRow slug="country-draft" title="Country Draft" meta="five jobs, one map" href="/games/country-draft" />
        <GameRow slug="flag-quiz" title="Flag Quiz" meta="20 seconds · 4 options" href="/games/flag-quiz" />
        <GameRow slug="blind-pick" title="Blind Pick" meta="8 countries · 8 stats" href="/games/blind-pick" />
        <GameRow
          slug="higher-or-lower"
          title="Higher or Lower"
          meta="two countries, one stat"
          href="/games/higher-or-lower"
        />
        <GameRow
          href="/games"
          title="All games"
          meta="every daily and every drill"
          lead={<Icon name="play" size={24} />}
        />
      </section>

      </PageMain><SiteFoot />
    </>
  );
}
