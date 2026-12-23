/**
 * Builds src/data/flag-mixer.json: every flag Flag Mixer can show and every colour of it a
 * round can ask for. The file is generated; never edit it by hand.
 *
 * Run: npx tsx scripts/build-flag-mixer.ts            writes the file
 *      npx tsx scripts/build-flag-mixer.ts --check    writes nothing, fails when the file is stale
 *      npx tsx scripts/build-flag-mixer.ts --out FILE writes somewhere else (a dry run)
 *
 * Input: the 4:3 flags in public/flags (copied from flag-icons by scripts/build-flags.ts), the
 * 195 codes in src/data/sovereign.json, the names in src/data/countries.json and the list of
 * well-known flags in src/lib/game-logic/flag-quiz/pools.ts. Nothing else, and no network.
 *
 * Per flag:
 *  1. The SVG is rewritten as a template: every fill and stroke becomes a slot `{cN}` into a
 *     palette, every id gets the prefix placeholder `{p}` and a number in place of its name
 *     (the source names its ids after the country, `xx-a`). Only plain drawing markup passes
 *     (see SOURCE_TAGS and SOURCE_ATTRIBUTES); a flag with a gradient, a style sheet, an image,
 *     text or partial opacity is left out, and so is one whose template is longer than MAX_ART,
 *     and one whose drawing is not the country's flag any more (OUTDATED).
 *  2. The template is drawn and compared with the original pixel by pixel. It must redraw the
 *     flag exactly; clip paths are kept only when the flag needs them for that.
 *  3. A palette colour is a candidate when it is clearly a colour (MIN_CHROMA, MIN_LIGHTNESS,
 *     MAX_LIGHTNESS), covers at least MIN_SHARE percent of the flag, has a hue inside one of
 *     the FAMILY_BANDS, no other visible colour of the flag closer than LEAK, and repainting
 *     its slot changes exactly the pixels of that colour.
 *  4. Tiers: 1 a well-known flag in an everyday shade ... 5 the shades furthest from the
 *     everyday shade of their colour name.
 *
 * sharp draws the flags. It is not a dependency of its own: it comes with next, and
 * scripts/build-clay-flags.mjs and scripts/build-branding.mjs already use it the same way.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import sharp from "sharp";
import { ART_HEIGHT, ART_WIDTH, MAX_ART, MIN_SHARE, artProblems } from "../src/lib/game-logic/flag-mixer/art";
import {
  FAMILY_BANDS,
  MAX_LIGHTNESS,
  MIN_CHROMA,
  MIN_LIGHTNESS,
  chromaOf,
  distance,
  familyOfHue,
  hueOf,
  oklab,
  packRgb,
  unpackRgb,
  type Lab,
  type MixFamily,
  type Rgb,
} from "../src/lib/game-logic/flag-mixer/colour";
import { KNOWN } from "../src/lib/game-logic/flag-quiz/pools";

const root = process.cwd();
const argv = process.argv.slice(2);
const CHECK = argv.includes("--check");
const outFlag = argv.indexOf("--out");
const OUT = outFlag >= 0 && argv[outFlag + 1] ? path.resolve(argv[outFlag + 1]) : path.join(root, "src", "data", "flag-mixer.json");

const PIXELS = ART_WIDTH * ART_HEIGHT;
/** Another colour of the flag counts as visible from this share of the area. */
const VISIBLE = 0.0005;
/** No other visible colour of the flag may look this close to a candidate (OKLab distance). */
const LEAK = 0.1;
/** At most this share of the pixels may be blends of two paints (an antialiased clip edge). */
const BLEND_MAX = 0.005;
/** The colour a slot is repainted with for the pixel test. No flag uses it. */
const PROBE: Rgb = [255, 0, 255];
/** Where the tiers are cut, as quantiles of "how far from the everyday shade". */
const TIER_QUANTILES = [0.45, 0.75, 0.85] as const;
const SOURCE = "flag-icons 7.5.0, flags/4x3, as shipped in public/flags";
/**
 * Countries whose drawing in public/flags is not the flag their state flies today. A round asks for the shade of a flag,
 * and whoever knows the one on the buildings would lose points to the drawing, so the flag is left out until its drawing
 * is replaced or the matter is settled.
 */
const OUTDATED: ReadonlySet<string> = new Set([
  // The decree of 1949 says turquoise and gives no value; Congress and Presidency fly navy blue again since January 2026,
  // without a change of the law. The drawing keeps the turquoise of 2022.
  "HND",
]);

/** What a source file may contain. Wider than the template's own list (art.ts): the extras are dropped or rewritten. */
const SOURCE_TAGS = new Set(["svg", "g", "path", "rect", "circle", "ellipse", "polygon", "polyline", "line", "defs", "clipPath", "use", "marker"]);
const SOURCE_ATTRIBUTES = new Set([
  "id", "d", "x", "y", "width", "height", "cx", "cy", "r", "rx", "ry", "x1", "y1", "x2", "y2", "points", "transform", "fill", "stroke",
  "stroke-width", "stroke-linejoin", "stroke-linecap", "stroke-miterlimit", "fill-rule", "clip-rule", "clip-path", "clipPathUnits", "href",
  "xlink:href", "xmlns", "xmlns:xlink", "viewBox", "marker-start", "marker-mid", "marker-end", "markerHeight", "markerWidth", "markerUnits",
  "refX", "refY", "orient", "fill-opacity", "xml:space", "class",
]);
/** Attributes that change no pixel here. `class` is inert because no flag with a style element passes. */
const INERT = new Set(["xmlns", "xmlns:xlink", "xml:space", "class"]);
const REFERENCES = new Set(["clip-path", "marker-start", "marker-mid", "marker-end"]);
const NAMED: Readonly<Record<string, Rgb>> = {
  red: [255, 0, 0], white: [255, 255, 255], black: [0, 0, 0], blue: [0, 0, 255], green: [0, 128, 0], yellow: [255, 255, 0],
  gold: [255, 215, 0], silver: [192, 192, 192], gray: [128, 128, 128], grey: [128, 128, 128], orange: [255, 165, 0], navy: [0, 0, 128],
  maroon: [128, 0, 0], lime: [0, 255, 0], aqua: [0, 255, 255], cyan: [0, 255, 255], fuchsia: [255, 0, 255], magenta: [255, 0, 255],
  purple: [128, 0, 128], teal: [0, 128, 128], olive: [128, 128, 0], brown: [165, 42, 42],
};

function parseColour(token: string): Rgb | null {
  const t = token.trim().toLowerCase();
  if (t === "none") return null;
  const short = /^#([0-9a-f]{3})$/.exec(t);
  if (short) return [parseInt(short[1][0].repeat(2), 16), parseInt(short[1][1].repeat(2), 16), parseInt(short[1][2].repeat(2), 16)];
  const long = /^#([0-9a-f]{6})$/.exec(t);
  if (long) return [parseInt(long[1].slice(0, 2), 16), parseInt(long[1].slice(2, 4), 16), parseInt(long[1].slice(4, 6), 16)];
  const named = NAMED[t];
  if (named) return named;
  throw new Error(`colour token ${token}`);
}

interface Template {
  art: string;
  palette: number[];
}

/**
 * The flag as a template. `clips: false` leaves every clip path out: most only crop a wider
 * drawing to 4:3, which the viewport does anyway. Throws when the file is outside the allow-list.
 */
function toTemplate(svg: string, clips: boolean): Template {
  const body = svg.replace(/<\?xml[^>]*\?>/g, "").replace(/<!--[\s\S]*?-->/g, "").trim();
  const tag = /<(\/?)([A-Za-z][\w:.-]*)((?:\s+[\w:.-]+\s*=\s*"[^"]*")*)\s*(\/?)>/g;
  const palette: number[] = [];
  const slot = (rgb: Rgb): string => {
    const n = packRgb(rgb);
    let i = palette.indexOf(n);
    if (i < 0) {
      palette.push(n);
      i = palette.length - 1;
    }
    return `{c${i}}`;
  };
  // The source names every id after its country (`xx-a`). A template says nothing but the drawing: its ids are
  // numbered in the order the template first names them, `{p}n0`, `{p}n1`.
  const ids = new Map<string, string>();
  const neutral = (id: string): string => {
    const known = ids.get(id);
    if (known !== undefined) return known;
    const name = `n${ids.size}`;
    ids.set(id, name);
    return name;
  };
  const open: string[] = [];
  const inClip = (): boolean => open.includes("clipPath");
  let out = "";
  let last = 0;
  let sawRoot = false;
  let match: RegExpExecArray | null;
  while ((match = tag.exec(body))) {
    if (body.slice(last, match.index).trim()) throw new Error("text outside tags");
    last = tag.lastIndex;
    const [, closing, name, rawAttributes, selfClosing] = match;
    if (!SOURCE_TAGS.has(name)) throw new Error(`tag ${name}`);
    if (closing) {
      const skip = !clips && inClip();
      if (open.pop() !== name) throw new Error("unbalanced markup");
      if (!skip) out += name === "svg" ? "</g>" : `</${name}>`;
      continue;
    }
    const attributes = [...rawAttributes.matchAll(/([\w:.-]+)\s*=\s*"([^"]*)"/g)].map((a): [string, string] => [a[1], a[2]]);
    for (const [key] of attributes) if (!SOURCE_ATTRIBUTES.has(key)) throw new Error(`attribute ${key}`);
    if (name === "svg") {
      if (sawRoot) throw new Error("nested svg");
      sawRoot = true;
      const box = attributes.find(([key]) => key === "viewBox");
      if (!box || box[1].trim().split(/\s+/).join(" ") !== `0 0 ${ART_WIDTH} ${ART_HEIGHT}`) throw new Error("viewBox");
    }
    const skip = !clips && (name === "clipPath" || inClip());
    let text = name === "svg" ? "<g" : `<${name}`;
    for (const [key, value] of attributes) {
      if (INERT.has(key) || (name === "svg" && (key === "viewBox" || key === "id" || key === "width" || key === "height"))) continue;
      if (key === "fill-opacity") {
        if (inClip() || Number(value) === 1) continue;
        throw new Error("fill-opacity");
      }
      if (key === "fill" || key === "stroke") {
        if (inClip()) continue;
        const rgb = parseColour(value);
        text += ` ${key}="${rgb ? slot(rgb) : "none"}"`;
        continue;
      }
      if (key === "id") {
        if (!/^[\w.-]+$/.test(value)) throw new Error("id");
        // An element that is left out takes no number.
        if (!skip) text += ` id="{p}${neutral(value)}"`;
        continue;
      }
      if (key === "href" || key === "xlink:href") {
        if (!/^#[\w.-]+$/.test(value)) throw new Error("href");
        if (!skip) text += ` href="#{p}${neutral(value.slice(1))}"`;
        continue;
      }
      if (REFERENCES.has(key)) {
        if (key === "clip-path" && !clips) continue;
        const reference = /^url\(#([\w.-]+)\)$/.exec(value.trim());
        if (!reference) throw new Error(key);
        if (!skip) text += ` ${key}="url(#{p}${neutral(reference[1])})"`;
        continue;
      }
      if (/[{}<>&]/.test(value) || /url\(/.test(value)) throw new Error(`value of ${key}`);
      text += ` ${key}="${value.replace(/\s+/g, " ").trim()}"`;
    }
    if (!skip) out += selfClosing ? `${text}/>` : `${text}>`;
    if (!selfClosing) open.push(name);
  }
  if (body.slice(last).trim() || open.length > 0 || !sawRoot) throw new Error("unbalanced markup");
  // A root without attributes of its own needs no wrapper; empty defs go too.
  out = out.replace(/<defs><\/defs>/g, "").replace(/^<g>([\s\S]*)<\/g>$/, "$1");
  return { art: out, palette };
}

/** The template as a standalone SVG: slot `mix` in the probe colour, every other slot its own colour. */
function standalone(template: Template, mix: number): string {
  const inner = template.art
    .replace(/\{c(\d+)\}/g, (_match, index: string) => {
      const rgb = Number(index) === mix ? PROBE : unpackRgb(template.palette[Number(index)] ?? 0);
      return `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
    })
    .replace(/\{p\}/g, "a");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ART_WIDTH} ${ART_HEIGHT}" width="${ART_WIDTH}" height="${ART_HEIGHT}" shape-rendering="crispEdges">${inner}</svg>`;
}

/** RGBA pixels of an SVG at 640 x 480, without antialiasing where the renderer allows it. */
async function raster(svg: string): Promise<Buffer> {
  const text = svg.includes("shape-rendering") ? svg : svg.replace("<svg ", '<svg shape-rendering="crispEdges" ');
  const { data, info } = await sharp(Buffer.from(text), { density: 72 }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  if (info.width !== ART_WIDTH || info.height !== ART_HEIGHT || info.channels !== 4) throw new Error("raster size");
  return data;
}

const pixel = (data: Buffer, p: number): number => (data[p] << 16) | (data[p + 1] << 8) | data[p + 2];
/** The colours a flat pixel can have: the declared paints plus black, the paint of a shape that declares none. */
const flatOf = (palette: readonly number[]): Set<number> => new Set([...palette, 0]);

/**
 * Compares a repaint with the original. Every pixel that is a flat palette colour in the
 * original must be `expect(colour)` in the repaint; pixels that are no palette colour (a blend
 * on a clip edge) are counted and must stay under BLEND_MAX. Outside a flag that does not fill
 * its box (Nepal) the canvas is empty and must stay empty.
 */
function matches(original: Buffer, repaint: Buffer, flat: ReadonlySet<number>, expect: (was: number) => number): boolean {
  let blends = 0;
  for (let p = 0; p < original.length; p += 4) {
    if (original[p + 3] === 0) {
      if (repaint[p + 3] !== 0) return false;
      continue;
    }
    const was = pixel(original, p);
    if (original[p + 3] !== 255 || !flat.has(was)) {
      blends += 1;
      continue;
    }
    if (repaint[p + 3] !== 255 || pixel(repaint, p) !== expect(was)) return false;
  }
  return blends / PIXELS <= BLEND_MAX;
}

interface CountryLike {
  iso3: string;
  iso2: string;
  displayName: string;
}
interface Candidate {
  i: number;
  share: number;
  family: MixFamily;
  rgb: Rgb;
  far: number;
  tier: number;
}
interface BuiltFlag extends Template {
  iso3: string;
  iso2: string;
  name: string;
  known: boolean;
  slots: Candidate[];
}

function readJson<T>(...parts: string[]): T {
  return JSON.parse(readFileSync(path.join(root, ...parts), "utf8")) as T;
}

async function main(): Promise<void> {
  const countries = readJson<CountryLike[]>("src", "data", "countries.json");
  const sovereign = readJson<string[]>("src", "data", "sovereign.json");
  const byIso3 = new Map(countries.map((c) => [c.iso3, c]));
  const known = new Set(KNOWN);
  const refused = new Map<string, string[]>();
  const dropped = new Map<string, string[]>();
  const note = (book: Map<string, string[]>, why: string, what: string): void => {
    book.set(why, [...(book.get(why) ?? []), what]);
  };
  const flags: BuiltFlag[] = [];

  for (const iso3 of sovereign) {
    const country = byIso3.get(iso3);
    if (!country) throw new Error(`no country for ${iso3}`);
    const iso2 = country.iso2.toLowerCase();
    if (OUTDATED.has(iso3)) {
      note(refused, "the drawing is out of date", iso2);
      continue;
    }
    const svg = readFileSync(path.join(root, "public", "flags", `${iso2}.svg`), "utf8");
    const original = await raster(svg);

    // Prefer the template without clip paths; keep them only when the flag needs them.
    let template: Template | null = null;
    let why = "";
    for (const clips of [false, true]) {
      let candidate: Template;
      try {
        candidate = toTemplate(svg, clips);
      } catch (error) {
        why = error instanceof Error ? error.message : String(error);
        break;
      }
      if (matches(original, await raster(standalone(candidate, -1)), flatOf(candidate.palette), (was) => was)) {
        template = candidate;
        break;
      }
      why = "template does not redraw the flag";
    }
    if (!template) {
      note(refused, why, iso2);
      continue;
    }
    if (template.art.length > MAX_ART) {
      note(refused, "over the size cap", `${iso2}:${template.art.length}`);
      continue;
    }
    const problems = artProblems(template.art, template.palette.length);
    if (problems.length > 0) throw new Error(`${iso2}: the template fails its own allow-list: ${problems.join(", ")}`);

    const flat = flatOf(template.palette);
    const count = new Map<number, number>();
    for (let p = 0; p < original.length; p += 4) {
      if (original[p + 3] !== 255) continue;
      const n = pixel(original, p);
      count.set(n, (count.get(n) ?? 0) + 1);
    }
    const shareOf = (n: number): number => (count.get(n) ?? 0) / PIXELS;
    const visible = [...flat].filter((n) => shareOf(n) >= VISIBLE);
    const slots: Candidate[] = [];
    for (let i = 0; i < template.palette.length; i += 1) {
      const n = template.palette[i];
      const rgb = unpackRgb(n);
      const lab = oklab(rgb);
      const label = `${iso2} rgb(${rgb.join(",")})`;
      if (chromaOf(lab) < MIN_CHROMA || lab[0] < MIN_LIGHTNESS || lab[0] > MAX_LIGHTNESS) continue; // white, black, grey: never a round
      const share = shareOf(n);
      if (share * 100 < MIN_SHARE) {
        if (share >= 0.05) note(dropped, "small share", `${label} ${(share * 100).toFixed(0)}%`);
        continue;
      }
      const family = familyOfHue(hueOf(lab));
      if (!family) {
        note(dropped, "between two colour names", `${label} hue ${hueOf(lab).toFixed(0)}`);
        continue;
      }
      const twin = visible.find((other) => other !== n && distance(unpackRgb(other), rgb) < LEAK);
      if (twin !== undefined) {
        note(dropped, "a similar colour stays visible", `${label} near rgb(${unpackRgb(twin).join(",")})`);
        continue;
      }
      // The slot must repaint exactly the pixels of that colour and nothing else.
      if (!matches(original, await raster(standalone(template, i)), flat, (was) => (was === n ? packRgb(PROBE) : was))) {
        note(dropped, "slot does not repaint exactly its colour", label);
        continue;
      }
      slots.push({ i, share: Math.round(share * 100), family, rgb, far: 0, tier: 0 });
    }
    if (slots.length === 0) continue;
    flags.push({ iso3, iso2, name: country.displayName, known: known.has(iso3), art: template.art, palette: template.palette, slots });
  }

  // Tiers. The everyday shade of a colour name is the component-wise OKLab median of its candidates.
  const all = flags.flatMap((flag) => flag.slots.map((slot) => ({ flag, slot })));
  const median = (values: number[]): number => {
    const sorted = [...values].sort((a, b) => a - b);
    const mid = sorted.length >> 1;
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  };
  const everyday = new Map<MixFamily, Lab>();
  for (const [family] of FAMILY_BANDS) {
    const labs = all.filter((x) => x.slot.family === family).map((x) => oklab(x.slot.rgb));
    if (labs.length > 0) everyday.set(family, [median(labs.map((lab) => lab[0])), median(labs.map((lab) => lab[1])), median(labs.map((lab) => lab[2]))]);
  }
  for (const { slot } of all) {
    const lab = oklab(slot.rgb);
    const centre = everyday.get(slot.family) ?? lab;
    slot.far = Number(Math.hypot(lab[0] - centre[0], lab[1] - centre[1], lab[2] - centre[2]).toFixed(3));
  }
  const fars = all.map((x) => x.slot.far).sort((a, b) => a - b);
  const cut = TIER_QUANTILES.map((quantile) => fars[Math.min(fars.length - 1, Math.floor(quantile * fars.length))]);
  for (const { flag, slot } of all) {
    slot.tier = slot.far >= cut[2] ? 5 : slot.far >= cut[1] ? 4 : flag.known ? (slot.far < cut[0] ? 1 : 2) : slot.far < cut[0] ? 3 : 4;
  }

  const json = `${JSON.stringify({
    v: 1,
    source: SOURCE,
    flags: flags.map((flag) => ({
      iso3: flag.iso3,
      iso2: flag.iso2,
      name: flag.name,
      art: flag.art,
      palette: flag.palette,
      slots: flag.slots.map((slot) => ({ i: slot.i, share: slot.share, family: slot.family, tier: slot.tier })),
    })),
  })}\n`;

  const tiers = [1, 2, 3, 4, 5].map((tier) => all.filter((x) => x.slot.tier === tier).length);
  console.log(`flag-mixer: ${flags.length} flags, ${all.length} colours, ${Buffer.byteLength(json)} bytes, ${gzipSync(json).length} gzipped`);
  console.log(`  tiers 1 to 5: ${tiers.join(", ")}; cuts ${cut.join(", ")}`);
  for (const [why, list] of refused) console.log(`  left out, ${why}: ${list.length} (${list.join(" ")})`);
  for (const [why, list] of dropped) console.log(`  colour not used, ${why}: ${list.length}`);

  if (CHECK) {
    const current = existsSync(OUT) ? readFileSync(OUT, "utf8") : "";
    if (current !== json) {
      console.error(`flag-mixer: ${path.relative(root, OUT)} is stale. Run: npx tsx scripts/build-flag-mixer.ts`);
      process.exit(1);
    }
    console.log(`flag-mixer: ${path.relative(root, OUT)} is up to date`);
    return;
  }
  writeFileSync(OUT, json);
  console.log(`flag-mixer: wrote ${path.relative(root, OUT)}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
