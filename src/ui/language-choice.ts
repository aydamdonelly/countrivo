/** Set once somebody has chosen a language or closed the offer: the line that offers the other language stays away. */
export const LANGUAGE_CHOICE_COOKIE = "cv_lang";

/** Remembers, in the browser, that it has decided about the language. A year, readable by the server, nothing else in it. */
export function rememberLanguageChoice(): void {
  document.cookie = `${LANGUAGE_CHOICE_COOKIE}=1; path=/; max-age=31536000; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
}
