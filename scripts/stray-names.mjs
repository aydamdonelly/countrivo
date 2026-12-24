// Runs in a page: the names of games that do not look like the text they stand in. A German page marks a game's name
// as English with a span of its own (src/ui/game-name.tsx), and a rule such as `.tile span` hits that span too: on
// 24 December 2026 the names on the German practice tiles stood small and grey that way.
export function strayNames() {
  // In English a name has no span; what is marked as English there is a long country name that may be hyphenated.
  if (document.documentElement.lang !== 'de') return [];
  const like = ['fontSize', 'fontWeight', 'fontFamily', 'color', 'lineHeight', 'letterSpacing', 'textTransform'];
  return [...document.querySelectorAll('main span[lang="en"], footer span[lang="en"]')].flatMap(name => {
    const around = name.parentElement;
    if (!name.textContent.trim() || name.className || !around) return [];
    const own = getComputedStyle(name), text = getComputedStyle(around), off = like.filter(key => own[key] !== text[key]);
    const where = around.className || around.parentElement?.className || around.tagName;
    return off.length ? [`"${name.textContent.trim()}" is set in another ${off.join(', ')} than the text around it (.${String(where).split(' ')[0]})`] : [];
  });
}
