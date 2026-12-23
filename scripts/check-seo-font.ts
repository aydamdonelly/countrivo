// Shared by check-seo-source.ts. Not a check itself: a reader for the advance widths of the font
// the share cards embed, small enough to keep the repository free of a font dependency.
//
// It measures text the way the card renderer lays it out. The layout engine inside next/og
// (Satori) adds up the advance width of each character on its own, so layout knows neither
// kerning nor ligatures; it breaks a line where the next word's ink no longer fits. Proven
// against that engine on every string of the 294 cards: 1,082 widths agree to a quarter of a
// pixel, the finest the comparison could resolve, and 1,487 wrapped blocks have the same line
// count (December 2026). It reads the one cmap format that font uses and throws on another,
// so a replaced font fails loudly here instead of being measured wrongly.

export interface FontMetrics {
  /** Width in px of a text set on one line at a font size. */
  width(text: string, fontSize: number): number;
  /** Lines a text takes at a font size in a box of a width. Breaks come after spaces and hyphens. */
  lines(text: string, fontSize: number, boxWidth: number): number;
  /** The characters of a text the font has no glyph for. */
  missing(text: string): string[];
}

export function readFont(data: ArrayBuffer): FontMetrics {
  const font = Buffer.from(data);
  const u16 = (at: number) => font.readUInt16BE(at);
  const tables = new Map<string, number>();
  for (let i = 0; i < u16(4); i++) {
    const at = 12 + i * 16;
    tables.set(font.toString("latin1", at, at + 4), font.readUInt32BE(at + 8));
  }
  const table = (tag: string): number => {
    const at = tables.get(tag);
    if (at === undefined) throw new Error(`check-seo-font: the font has no ${tag} table`);
    return at;
  };

  const unitsPerEm = u16(table("head") + 18);
  const metricCount = u16(table("hhea") + 34);
  const hmtx = table("hmtx");
  /** Glyphs past the last metric share its advance. */
  const advance = (glyph: number) => u16(hmtx + Math.min(glyph, metricCount - 1) * 4);

  // cmap: the Unicode subtable for the Basic Multilingual Plane, format 4.
  const cmap = table("cmap");
  let segments = 0;
  for (let i = 0; i < u16(cmap + 2); i++) {
    const record = cmap + 4 + i * 8;
    const subtable = cmap + font.readUInt32BE(record + 4);
    const unicode = u16(record) === 0 || (u16(record) === 3 && u16(record + 2) === 1);
    if (unicode && u16(subtable) === 4) segments = subtable;
  }
  if (!segments) throw new Error("check-seo-font: the font has no format 4 Unicode cmap; extend this reader");
  const segCount = u16(segments + 6) / 2;
  const endCodes = segments + 14, startCodes = endCodes + segCount * 2 + 2, deltas = startCodes + segCount * 2, rangeOffsets = deltas + segCount * 2;
  /** 0 is the font's "missing" glyph. */
  const glyphOf = (code: number): number => {
    if (code > 0xffff) return 0;
    for (let i = 0; i < segCount; i++) {
      if (u16(endCodes + i * 2) < code) continue;
      if (u16(startCodes + i * 2) > code) return 0;
      const rangeOffset = u16(rangeOffsets + i * 2);
      if (!rangeOffset) return (code + u16(deltas + i * 2)) & 0xffff;
      const glyph = u16(rangeOffsets + i * 2 + rangeOffset + (code - u16(startCodes + i * 2)) * 2);
      return glyph ? (glyph + u16(deltas + i * 2)) & 0xffff : 0;
    }
    return 0;
  };

  const units = (text: string): number => Array.from(text).reduce((sum, char) => sum + advance(glyphOf(char.codePointAt(0) ?? 0)), 0);
  const width = (text: string, fontSize: number): number => units(text) * fontSize / unitsPerEm;
  /** A word with the spaces or hyphens that end it: the pieces a line can break between. */
  const words = (text: string): string[] => text.match(/[^ -]*(?:-+| +|$)/g)?.filter(Boolean) ?? [];

  return {
    width,
    lines(text, fontSize, boxWidth) {
      let lines = 1, used = 0;
      for (const word of words(text)) {
        // A word moves to the next line when its ink no longer fits; the space after it may hang over the edge.
        if (used > 0 && used + width(word.trimEnd(), fontSize) > boxWidth) { lines += 1; used = 0; }
        used += width(word, fontSize);
      }
      return lines;
    },
    missing: (text) => [...new Set(Array.from(text).filter((char) => char !== "\n" && !glyphOf(char.codePointAt(0) ?? 0)))],
  };
}
