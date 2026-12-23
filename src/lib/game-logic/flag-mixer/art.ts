/*
 * The flag templates of Flag Mixer. A template is the inner markup of one flag for a
 * `0 0 640 480` box, written by scripts/build-flag-mixer.ts: every paint is a slot `{cN}`
 * and every id carries the prefix placeholder `{p}`, so the same flag can sit on a page
 * twice. Pure string functions, shared by the board, the build script and the check script.
 */
import { unpackRgb } from "./colour";

export const ART_WIDTH = 640;
export const ART_HEIGHT = 480;
/** A colour is asked for only when it covers at least this share of the 4:3 flag, in percent. */
export const MIN_SHARE = 15;
/** The longest template the data file takes, in characters. Flags with more drawing than this stay out. */
export const MAX_ART = 3200;

/**
 * The template as inner SVG markup. The mixed slot is painted `currentColor`, so sliding only
 * changes the CSS `color` of the wrapping svg; every other slot is its own palette colour.
 */
export function paintArt(art: string, palette: readonly number[], mixSlot: number, prefix: string): string {
  return art
    .replace(/\{c(\d+)\}/g, (_match, index: string) => {
      const i = Number(index);
      if (i === mixSlot) return "currentColor";
      const [r, g, b] = unpackRgb(palette[i] ?? 0);
      return `rgb(${r},${g},${b})`;
    })
    .replace(/\{p\}/g, prefix);
}

/**
 * The template with colours taken out: the slot to mix is painted `paint`, every other slot
 * `others`. The board draws its stripes through it: with white for the part to mix and black
 * for the rest it is the content of an SVG mask that is open exactly where the part shows in
 * the finished flag, so a star that lies on a field cuts its own shape out of the field's
 * stripes. It holds no palette colour at all. Ids follow the `{p}` rule of `paintArt`, so a
 * second copy of a template on a page takes its own prefix.
 */
export function paintMask(art: string, paletteSize: number, mixSlot: number, prefix: string, paint: string, others = "none"): string {
  return art
    .replace(/\{c(\d+)\}/g, (_match, index: string) => {
      const i = Number(index);
      if (i === mixSlot) return paint;
      return i < paletteSize ? others : "none";
    })
    .replace(/\{p\}/g, prefix);
}

/** Everything a template may contain. The build script refuses a flag outside it; the check script re-reads the shipped file. */
export const ART_TAGS: ReadonlySet<string> = new Set(["g", "path", "rect", "circle", "ellipse", "polygon", "polyline", "line", "defs", "clipPath", "use", "marker"]);
export const ART_ATTRIBUTES: ReadonlySet<string> = new Set([
  "id", "d", "x", "y", "width", "height", "cx", "cy", "r", "rx", "ry", "x1", "y1", "x2", "y2", "points", "transform",
  "fill", "stroke", "stroke-width", "stroke-linejoin", "stroke-linecap", "stroke-miterlimit", "fill-rule", "clip-rule",
  "clip-path", "clipPathUnits", "href", "marker-start", "marker-mid", "marker-end", "markerHeight", "markerWidth",
  "markerUnits", "refX", "refY", "orient",
]);
const REFERENCES: ReadonlySet<string> = new Set(["clip-path", "marker-start", "marker-mid", "marker-end"]);

/**
 * Why a template is not safe to inline, or an empty list. A template passes only when it is
 * nothing but allow-listed tags and attributes, its paints are slots or `none`, and its only
 * references point at its own prefixed ids. No script, style, event handler, text, image or
 * outside link can pass.
 */
export function artProblems(art: string, paletteSize: number): string[] {
  const problems: string[] = [];
  const tag = /<(\/?)([A-Za-z][\w:.-]*)((?:\s+[\w:.-]+="[^"]*")*)\s*(\/?)>/g;
  const open: string[] = [];
  const used = new Set<number>();
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = tag.exec(art))) {
    if (art.slice(last, match.index).trim()) problems.push("text between tags");
    last = tag.lastIndex;
    const [, closing, name, attributes, selfClosing] = match;
    if (!ART_TAGS.has(name)) problems.push(`tag ${name}`);
    if (closing) {
      if (open.pop() !== name) problems.push(`unbalanced ${name}`);
      continue;
    }
    for (const [, key, value] of attributes.matchAll(/([\w:.-]+)="([^"]*)"/g)) {
      if (!ART_ATTRIBUTES.has(key)) problems.push(`attribute ${key}`);
      else if (key === "fill" || key === "stroke") {
        const slot = /^\{c(\d+)\}$/.exec(value);
        if (slot) used.add(Number(slot[1]));
        else if (value !== "none") problems.push(`paint ${value}`);
      } else if (key === "id") {
        // A number and nothing else: the builder renames the ids of its source, which spell the country.
        if (!/^\{p\}n\d+$/.test(value)) problems.push(`id ${value}`);
      } else if (key === "href") {
        if (!/^#\{p\}n\d+$/.test(value)) problems.push(`href ${value}`);
      } else if (REFERENCES.has(key)) {
        if (!/^url\(#\{p\}n\d+\)$/.test(value)) problems.push(`${key} ${value}`);
      } else if (/[{}<>&\\]/.test(value) || /url\(|:/.test(value)) problems.push(`value of ${key}`);
    }
    if (!selfClosing) open.push(name);
  }
  if (art.slice(last).trim()) problems.push("text after the last tag");
  if (open.length) problems.push("unclosed tags");
  for (const i of used) if (i >= paletteSize) problems.push(`slot ${i} has no palette colour`);
  for (let i = 0; i < paletteSize; i += 1) if (!used.has(i)) problems.push(`palette colour ${i} is never painted`);
  return problems;
}
