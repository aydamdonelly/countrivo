import { ImageResponse } from "next/og";
import { clayOg } from "@/lib/data/loader";
import { gamePresentation, TABLE_GAMES } from "@/content/table";
import type { Locale, Localized } from "@/i18n/locale";
import { aboutMinutes, playTime } from "@/ui/result-format";
import { getGameContent } from "@/content/games";
import { getAllGames, getDailyGames, getGameBySlug } from "@/lib/data/registry";
import { erodeFontData } from "./erode-font";
import { FACT_CELL, FACT_CELL_WITH_UNIT, factValueSize, fitCard, LEAD_EM, LEAD_LINE, LEAD_SIZE, LEAD_WIDTH, META_SIZE, TEXT_WIDTH, TITLE_LINE, wrappedLines, type FactOgProps } from "./og-fit";

/** Satori cannot resolve CSS custom properties. These constants mirror tokens.css. */
export const PAPER = "#fbfaf6"; /* --color-paper */
const CARD = "#f1f0ea"; /* --color-card */
const INK = "#17181a"; /* --color-ink */
const INK_2 = "#2b2c2e"; /* --color-ink-2 */
const INK_MUTED = "#6a6b65"; /* --color-mute */
/* --color-faint */
const EMBER = "#b8432a"; /* --color-ember */
/* --color-on-ink */
/* --color-on-ink-body */
/* --color-on-ink-kicker */
/* --color-on-ink-chip */

export const ogSize = { width: 1200, height: 630 };
export const ogContentType = "image/png";

let erode: ArrayBuffer | null = null;
function erodeFont(): ArrayBuffer {
  if (!erode) erode = erodeFontData();
  return erode;
}

interface GameOgProps {
  /** The daily, practice or shared-result label. */
  kicker: string;
  /** Right half of the kicker row: "resets at midnight Berlin". */
  counter: string;
  /** The card headline, Erode. */
  title: string;
  /** The one-line rule under the headline. */
  how: string;
  /** Two or three facts as chips; they sit beside the button. */
  chips: string[];
  /** The paper button in the card's bottom-right corner; null for a card with no action. */
  cta: string | null;
}

/** The light tray and clay object mirror the October game-card composition. */
async function renderGameOgImage({ kicker, counter, title, how, chips, cta }: GameOgProps): Promise<ImageResponse> {
  const presentation = TABLE_GAMES.find(game => game.title === title);
  const object = clayOg[presentation?.slug ?? 'globe'] ?? clayOg.globe;
  return new ImageResponse(
    <div style={{width:'100%',height:'100%',display:'flex',flexDirection:'column',background:PAPER,color:INK,fontFamily:'Erode',padding:'40px 64px'}}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'baseline'}}><div style={{fontSize:40}}>Countrivo</div><div style={{fontSize:24,color:INK_MUTED}}>countrivo.com</div></div>
      <div style={{position:'relative',display:'flex',flexDirection:'column',marginTop:64,padding:'40px 48px',borderRadius:16,background:CARD,flex:1}}>
        <div style={{position:'absolute',right:24,top:-48,width:230,height:128,display:'flex',justifyContent:'center',background:PAPER,borderRadius:16}}>
          {/* eslint-disable-next-line @next/next/no-img-element -- Satori receives an embedded local PNG */}
          <img src={object} alt="" width={200} height={200} style={{position:'absolute',top:-24}} />
        </div>
        <div style={{display:'flex',color:INK_MUTED,fontSize:22}}>{kicker}</div>
        <div style={{display:'flex',fontSize:title.length>20?68:80,lineHeight:1.06,marginTop:24,maxWidth:720}}>{title}</div>
        <div style={{display:'flex',fontSize:28,lineHeight:1.35,marginTop:22,maxWidth:750}}>{how}</div>
        <div style={{display:'flex',gap:24,color:INK_MUTED,fontSize:22,marginTop:'auto',paddingTop:24}}>{chips.slice(0,2).map(chip=><span key={chip}>{chip}</span>)}</div>
        {cta?<div style={{position:'absolute',right:32,bottom:-20,display:'flex',background:INK,color:PAPER,padding:'18px 40px',borderRadius:8,fontSize:30}}>{cta}</div>:null}
      </div>
      <div style={{display:'flex',fontSize:22,color:INK_MUTED,marginTop:38}}>{counter}</div>
    </div>,
    {...ogSize,fonts:[{name:'Erode',data:erodeFont(),weight:600,style:'normal'}]},
  );
}

interface SlugOgOptions {
  /** Overrides the kicker's first half: "Daily board" / "Practice" / "Shared result". */
  badge?: string;
  /** Overrides the kicker's right half. */
  counter?: string;
  /** Overrides the one-line rule. */
  shortDescription?: string;
  /** The language of the card: the German game pages share a German card. */
  locale?: Locale;
}

const CARD_WORDS: Localized<{ daily: string; practice: string; same: string; fresh: string; target: (par: string) => string; play: string }> = {
  en: { daily: "Daily board", practice: "Practice", same: "Same board for everyone · midnight Berlin reset", fresh: "Fresh boards · unlimited practice", target: par => `Par ${par}`, play: "Play" },
  de: { daily: "Tagesspiel", practice: "Üben", same: "Für alle dasselbe · neu um Mitternacht in Berlin", fresh: "Immer neue Runden · unbegrenzt üben", target: par => `Ziel ${par}`, play: "Spielen" },
};

/**
 * Registry-driven entry point used by the landing and run OG routes.
 * Unknown slugs degrade to the brand card instead of throwing.
 */
export function renderGameOgImageForSlug(
  slug: string,
  options: SlugOgOptions = {}
): Promise<ImageResponse> {
  const game = getGameBySlug(slug);
  const locale = options.locale ?? "en";

  if (!game) {
    // The card of the site in the shape of a game card. It counts the games and nothing else: how many
    // countries there are is said by the lists, in one place.
    const site = locale === "de"
      ? { kicker: "Geografie-Spiele", counter: "Ein Versuch am Tag", how: "Kostenlose Geografie-Spiele. Ein Versuch am Tag, für alle dasselbe Spiel.", games: "Spiele", cta: "Spielen" }
      : { kicker: "Geography games", counter: "one shot a day", how: "Free geography games. One shot a day, same board for everyone.", games: "games", cta: "Play" };
    return renderGameOgImage({
      kicker: options.badge ?? site.kicker,
      counter: options.counter ?? site.counter,
      title: "Countrivo",
      how: options.shortDescription ?? site.how,
      chips: [`${getAllGames().length} ${site.games}`],
      cta: site.cta,
    });
  }

  const isDaily = game.availableModes.includes("daily");
  const words = CARD_WORDS[locale];
  const presentation = gamePresentation(slug, locale);
  const content = getGameContent(slug);
  return renderGameOgImage({
    kicker: options.badge ?? (isDaily ? words.daily : words.practice),
    counter: options.counter ?? (isDaily ? words.same : words.fresh),
    title: game.title,
    how: options.shortDescription ?? CARD_HOW[slug]?.[locale] ?? presentation?.promise ?? game.shortDescription,
    chips: presentation ? [playTime(presentation.seconds, locale), words.target(presentation.par)] : content ? [...content.facts] : [],
    cta: game.comingSoon ? null : words.play,
  });
}

/** The line around a flag: --color-ink at 8 %, so a white flag keeps its edge on paper. */
const FLAG_EDGE = "rgba(23, 24, 26, 0.08)";

/** The tints of the nine dailies; they mirror --color-game-* in tokens.css. */
const GAME_TINT: Readonly<Record<string, string>> = {
  "higher-or-lower": "#b6d38d", "geo-wordle": "#8fcede", "flag-quiz": "#dbc2e9", pinpoint: "#eaa38e", "size-up": "#9fd9bf",
  "stat-guesser": "#efaec4", "flag-mixer": "#e8bae1", "blind-pick": "#bec4f0", "country-draft": "#f3cd83",
};
const COUNT_WORD = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];
const COUNT_WORD_DE = ["Null", "Ein", "Zwei", "Drei", "Vier", "Fünf", "Sechs", "Sieben", "Acht", "Neun", "Zehn", "Elf", "Zwölf"];

/** The words of the site card. The German card is what a shared link to /de and its pages without a card of their own shows. */
const SITE_WORDS: Localized<{ headline: (count: string) => string; line: (time: string) => string; same: string; board: string }> = {
  en: { headline: count => `${count} geography games a day`, line: time => `Free, no account, ${time} in all.`, same: "The same games for everyone · new at midnight, Berlin", board: "One leaderboard for the day" },
  de: { headline: count => `${count} Geografie-Spiele am Tag`, line: time => `Kostenlos, ohne Konto, ${time}.`, same: "Dieselben Spiele für alle · neu um Mitternacht in Berlin", board: "Eine Bestenliste für den Tag" },
};

/**
 * What a game's card says under its name where the promise of its tile would mislead outside the game.
 * Country Draft's tile promises to conquer the world, which reads as a game of war; its card says what
 * the player does, in the words of the board (24 December 2026).
 */
const CARD_HOW: Readonly<Record<string, Localized<string>>> = {
  "country-draft": { en: "Seat five famous people in the right jobs.", de: "Setz fünf berühmte Menschen in die richtigen Ämter." },
};

/**
 * The card of the home, in the order of the home: what it is in one line, what it costs in the next,
 * and the games of the day in a row, each in its own colour, as the chain over the board shows them.
 */
export function renderSiteOgImage(locale: Locale = "en"): Promise<ImageResponse> {
  const dailies = getDailyGames();
  const count = (locale === "de" ? COUNT_WORD_DE : COUNT_WORD)[dailies.length] ?? String(dailies.length);
  const words = SITE_WORDS[locale];
  const gap = 14, tile = Math.floor((1072 - gap * (dailies.length - 1)) / dailies.length);
  return Promise.resolve(new ImageResponse(
    <div style={{width:'100%',height:'100%',display:'flex',flexDirection:'column',background:PAPER,color:INK,fontFamily:'Erode',padding:'40px 64px'}}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'baseline'}}><div style={{fontSize:40}}>Countrivo</div><div style={{fontSize:24,color:INK_MUTED}}>countrivo.com</div></div>
      <div style={{display:'flex',fontSize:76,lineHeight:1.06,marginTop:84,maxWidth:1072}}>{words.headline(count)}</div>
      <div style={{display:'flex',fontSize:32,lineHeight:1.3,marginTop:22,color:INK_2}}>{words.line(aboutMinutes(dailies.reduce((sum, game) => sum + (gamePresentation(game.slug)?.seconds ?? 60), 0), locale))}</div>
      <div style={{display:'flex',gap,marginTop:'auto'}}>
        {dailies.map(game => <div key={game.slug} style={{display:'flex',alignItems:'center',justifyContent:'center',width:tile,height:tile,borderRadius:16,background:GAME_TINT[game.slug] ?? CARD}}>
          {/* eslint-disable-next-line @next/next/no-img-element -- Satori receives an embedded local PNG */}
          <img src={clayOg[game.slug] ?? clayOg.globe} alt="" width={tile - 18} height={tile - 18} />
        </div>)}
      </div>
      <div style={{display:'flex',justifyContent:'space-between',fontSize:22,color:INK_MUTED,marginTop:26}}><span>{words.same}</span><span>{words.board}</span></div>
    </div>,
    {...ogSize,fonts:[{name:'Erode',data:erodeFont(),weight:600,style:'normal'}]},
  ));
}

/** The reference card: flag or clay art, a title that fits itself, then three facts or two chips. */
export async function renderFactOgImage(props: FactOgProps): Promise<ImageResponse> {
  // `lines` never needs more height than the title has, so the clamp below is the hard stop:
  // a title the estimate got wrong, or one too long for the smallest size, ends in an
  // ellipsis above the row under it.
  const { size, lead, lines } = fitCard(props);
  const facts = (props.facts ?? []).slice(0, 3);
  const chips = (props.chips ?? []).slice(0, 2);
  const noted = facts.some((fact) => fact.note);
  return new ImageResponse(
    <div style={{width:'100%',height:'100%',display:'flex',flexDirection:'column',background:PAPER,color:INK,fontFamily:'Erode',padding:'40px 64px'}}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'baseline'}}><div style={{fontSize:40}}>Countrivo</div><div style={{fontSize:24,color:INK_MUTED}}>countrivo.com</div></div>
      <div style={{position:'relative',display:'flex',flexDirection:'column',marginTop:64,padding:'40px 48px',borderRadius:16,background:CARD,flex:1}}>
        <div style={{position:'absolute',right:24,top:-48,width:230,height:128,display:'flex',justifyContent:'center',background:PAPER,borderRadius:16}}>
          {props.art.kind === 'flag'
            ? <div style={{position:'absolute',top:-8,display:'flex',width:194,height:146,border:`1px solid ${props.art.bare ? 'transparent' : FLAG_EDGE}`,borderRadius:6,overflow:'hidden'}}>
                {/* eslint-disable-next-line @next/next/no-img-element -- Satori receives an embedded local SVG */}
                <img src={props.art.src} alt="" width={192} height={144} />
              </div>
            /* eslint-disable-next-line @next/next/no-img-element -- Satori receives an embedded local PNG */
            : <img src={clayOg[props.art.object] ?? clayOg.globe} alt="" width={200} height={200} style={{position:'absolute',top:-24}} />}
        </div>
        <div style={{display:'flex',width:56,height:6,borderRadius:3,background:EMBER}} />
        <div style={{display:'flex',color:INK_MUTED,fontSize:META_SIZE,lineHeight:'26px',marginTop:18,whiteSpace:'nowrap'}}>{props.kicker}</div>
        <div style={{display:'block',fontSize:size,lineHeight:TITLE_LINE,marginTop:14,maxWidth:TEXT_WIDTH,lineClamp:lines}}>{props.title}</div>
        {lead && props.lead ? <div style={{display:'block',fontSize:LEAD_SIZE,lineHeight:`${LEAD_LINE}px`,marginTop:18,maxWidth:LEAD_WIDTH,lineClamp:wrappedLines(props.lead,LEAD_SIZE,LEAD_WIDTH,LEAD_EM)}}>{props.lead}</div> : null}
        {facts.length
          ? <div style={{display:'flex',gap:40,marginTop:'auto',paddingTop:20}}>
              {facts.map((fact) => <div key={fact.label} style={{display:'flex',flexDirection:'column',maxWidth:FACT_CELL}}>
                <div style={{display:'flex',fontSize:META_SIZE,lineHeight:'26px',color:INK_MUTED,whiteSpace:'nowrap'}}>{fact.label}</div>
                <div style={{display:'flex',alignItems:'baseline',height:48,marginTop:4}}>
                  <div style={{display:'block',fontSize:factValueSize(fact.value),lineHeight:'48px',whiteSpace:'nowrap',maxWidth:fact.unit?FACT_CELL_WITH_UNIT:FACT_CELL,overflow:'hidden',textOverflow:'ellipsis'}}>{fact.value}</div>
                  {fact.unit ? <div style={{display:'flex',fontSize:24,lineHeight:'48px',color:INK_MUTED,marginLeft:8}}>{fact.unit}</div> : null}
                </div>
                {noted ? <div style={{display:'flex',fontSize:META_SIZE,lineHeight:'26px',height:26,color:INK_MUTED,marginTop:2,whiteSpace:'nowrap'}}>{fact.note ?? ''}</div> : null}
              </div>)}
            </div>
          : chips.length ? <div style={{display:'flex',gap:24,color:INK_MUTED,fontSize:META_SIZE,lineHeight:'26px',marginTop:'auto',paddingTop:20}}>{chips.map((chip) => <span key={chip}>{chip}</span>)}</div> : null}
        {props.cta ? <div style={{position:'absolute',right:32,bottom:-20,display:'flex',background:INK,color:PAPER,padding:'18px 40px',borderRadius:8,fontSize:30}}>{props.cta}</div> : null}
      </div>
      <div style={{display:'flex',fontSize:META_SIZE,color:INK_MUTED,marginTop:38}}>{props.footer}</div>
    </div>,
    {...ogSize,fonts:[{name:'Erode',data:erodeFont(),weight:600,style:'normal'}]},
  );
}
