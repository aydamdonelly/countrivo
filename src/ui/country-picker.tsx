"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { useCountryName, useLocale, useText } from "@/i18n/context";
import type { Localized } from "@/i18n/locale";
import { flagPlaceByIso3, flagPlaces } from "@/lib/data/flag-places";
import { countryOfLanguages } from "@/lib/device-country";
import { countryMatchEntry, rankCountryMatches } from "@/lib/game-logic/geo-wordle/names";
import type { FlagPlace } from "@/types/country";
import { Flag } from "@/ui/flag";
import { CheckIcon } from "@/ui/icons/check";
import { CloseIcon } from "@/ui/icons/close";
import { LockIcon } from "@/ui/icons/lock";
import { SearchIcon } from "@/ui/icons/search";
import { Sheet } from "@/ui/sheet";
import "./country-picker.css";

/**
 * The device's own country, as far as its languages and its clock tell (src/lib/device-country.ts). Only a
 * suggestion: callers show it and wait for a tap, nothing is saved from it.
 */
export function deviceCountry(): FlagPlace | null {
  if (typeof navigator === "undefined") return null;
  try {
    const tags = navigator.languages?.length ? navigator.languages : [navigator.language];
    return countryOfLanguages(tags, Intl.DateTimeFormat().resolvedOptions().timeZone);
  } catch { /* no Intl.Locale on this browser */ }
  return null;
}

interface PickerWords {
  title: string; sub: string; close: string; search: string; placeholder: (n: number) => string; clear: string;
  count: (n: number) => string; matching: string; none: (query: string) => string;
  suggested: string; last: string; device: string; privacy: string; keep: string; all: string;
}

const TEXT: Localized<PickerWords> = {
  en: {
    title: "Your flag", sub: "Shown next to your name on every board.", close: "Close", search: "Search countries", placeholder: n => `Search ${n} countries`, clear: "Clear search",
    count: n => `${n} ${n === 1 ? "country" : "countries"}`, matching: "Matching countries", none: query => `No country matches ‘${query}’.`,
    suggested: "Suggested", last: "Last used", device: "From your device", privacy: "Privacy", keep: "Keep my flag private", all: "All countries",
  },
  de: {
    title: "Deine Flagge", sub: "Sie steht in jeder Bestenliste neben deinem Namen.", close: "Schließen", search: "Länder durchsuchen", placeholder: n => `${n} Länder durchsuchen`, clear: "Suche leeren",
    count: n => n === 1 ? "1 Land" : `${n} Länder`, matching: "Passende Länder", none: query => `Kein Land passt zu „${query}“.`,
    suggested: "Vorschläge", last: "Zuletzt gewählt", device: "Von deinem Gerät", privacy: "Privat", keep: "Keine Flagge zeigen", all: "Alle Länder",
  },
};

/** Country names in the viewer's language, used for matching ("Deutschland") and as a hint. */
function localNames(): (iso2: string) => string | null {
  try {
    const languages = typeof navigator === "undefined" ? [] : [...(navigator.languages ?? [navigator.language])];
    if (!languages.length || languages.every((tag) => tag.toLowerCase().startsWith("en"))) return () => null;
    const names = new Intl.DisplayNames(languages, { type: "region", fallback: "none" });
    return (iso2) => { try { return names.of(iso2) ?? null; } catch { return null; } };
  } catch {
    return () => null;
  }
}

function fold(text: string): string {
  return Array.from(text, (char) => char.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().charAt(0) || char).join("");
}

/** The matched part of a name in bold, found through accents and case. */
function Highlight({ text, query }: { text: string; query: string }): ReactNode {
  const needle = fold(query.trim());
  const at = needle ? fold(text).indexOf(needle) : -1;
  if (at < 0) return text;
  return <>{text.slice(0, at)}<b>{text.slice(at, at + needle.length)}</b>{text.slice(at + needle.length)}</>;
}

interface CountryPickerProps {
  open: boolean;
  onClose: () => void;
  /** The chosen ISO3, or "" for a private flag. */
  value: string;
  onChange: (iso3: string) => void;
  /** The country the player picked last time, if any. */
  lastUsed?: string | null;
}

/**
 * The flag picker sheet (design pass 25 November 2026, section 5): search with the GeoWordle
 * name matcher, suggestions from the device and the last choice, a private option and an A to Z
 * list with sticky letters and a letter index. The list ships with the page.
 */
export function CountryPicker({ open, onClose, ...rest }: CountryPickerProps) {
  const titleId = useId();
  return <Sheet open={open} onClose={onClose} labelledBy={titleId} className="flag-sheet">
    {open ? <PickerBody titleId={titleId} onClose={onClose} {...rest} /> : null}
  </Sheet>;
}

interface Row { place: FlagPlace | null; note?: string }

function PickerBody({ titleId, onClose, value, onChange, lastUsed }: Omit<CountryPickerProps, "open"> & { titleId: string }) {
  const t = useText(TEXT), locale = useLocale(), nameOf = useCountryName();
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  // A German page lists and sorts the countries in German and still finds them by their English names.
  const places = useMemo(() => {
    if (locale === "en") return flagPlaces;
    const collator = new Intl.Collator(locale);
    return flagPlaces.map(place => ({ ...place, name: nameOf(place.iso3, place.name) })).sort((a, b) => collator.compare(a.name, b.name));
  }, [locale, nameOf]);
  const english = useMemo(() => new Map(flagPlaces.map(place => [place.iso3, place.name])), []);
  const shown = (place: FlagPlace): FlagPlace => locale === "en" ? place : { ...place, name: nameOf(place.iso3, place.name) };
  const list = useRef<HTMLDivElement>(null);
  const local = useMemo(() => localNames(), []);
  const pool = useMemo(() => places.map((place) => {
    const localName = local(place.iso2), other = english.get(place.iso3);
    return countryMatchEntry(place, [...(localName ? [localName] : []), ...(other && other !== place.name ? [other] : [])]);
  }), [local, places, english]);
  const device = useMemo(() => deviceCountry(), []);
  const searching = query.trim().length > 0;
  const results = useMemo(() => searching ? rankCountryMatches(query, pool, { inside: "always" }) : [], [query, pool, searching]);

  const suggested: Row[] = [];
  const lastPlace = flagPlaceByIso3(lastUsed);
  const last = lastPlace?.locked ? undefined : lastPlace;
  if (last) suggested.push({ place: shown(last), note: t.last });
  if (device && device.iso3 !== last?.iso3) suggested.push({ place: shown(device), note: t.device });

  const letters = useMemo(() => {
    const groups = new Map<string, FlagPlace[]>();
    for (const place of places) {
      const letter = fold(place.name).charAt(0).toUpperCase();
      groups.set(letter, [...(groups.get(letter) ?? []), place]);
    }
    return [...groups.entries()];
  }, [places]);

  useEffect(() => { list.current?.scrollTo?.({ top: 0 }); }, [query]);

  function pick(iso3: string) {
    onChange(iso3);
    onClose();
  }

  function rows(): HTMLButtonElement[] {
    return Array.from(list.current?.querySelectorAll<HTMLButtonElement>("button.fp-row:not(:disabled)") ?? []);
  }

  function onInputKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown") { event.preventDefault(); rows()[0]?.focus(); }
    else if (event.key === "Enter") {
      event.preventDefault();
      const first = searching ? results.find((place) => !place.locked) : undefined;
      if (first) pick(first.iso3);
    }
  }

  function onListKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const all = rows();
    const at = all.findIndex((row) => row === document.activeElement);
    if (at < 0) return;
    event.preventDefault();
    if (event.key === "ArrowUp" && at === 0) { input.current?.focus(); return; }
    all[Math.max(0, Math.min(all.length - 1, at + (event.key === "ArrowDown" ? 1 : -1)))]?.focus();
  }

  function jump(letter: string) {
    const group = list.current?.querySelector<HTMLElement>(`[data-letter="${letter}"]`);
    if (group && list.current) list.current.scrollTop = group.offsetTop;
  }

  function scrub(event: PointerEvent<HTMLElement>) {
    if (event.type === "pointermove" && event.buttons === 0) return;
    const target = document.elementFromPoint(event.clientX, event.clientY);
    const letter = target instanceof HTMLElement ? target.dataset.jump : undefined;
    if (letter) jump(letter);
  }

  const row = ({ place, note }: Row, query = "") => {
    if (!place) return null;
    const selected = place.iso3 === value;
    const localName = query ? local(place.iso2) : null;
    const hint = note ?? (localName && localName !== place.name ? localName : null);
    return <li key={`${note ?? "row"}-${place.iso3}`}>
      <button type="button" className="fp-row" aria-pressed={selected} disabled={place.locked} onClick={() => pick(place.iso3)}>
        <Flag iso2={place.iso2} size="s" alt="" />
        <span className="fp-name">{query ? <Highlight text={place.name} query={query} /> : place.name}</span>
        {hint ? <span className="fp-note">{hint}</span> : null}
        {selected ? <CheckIcon size={20} className="fp-check" /> : null}
      </button>
    </li>;
  };

  return <div className="fp">
    <span className="fp-handle" aria-hidden="true" />
    <div className="fp-head">
      <h2 id={titleId} className="fp-title">{t.title}</h2>
      <button type="button" className="btn btn-icon fp-close" aria-label={t.close} onClick={onClose}><CloseIcon size={22} /></button>
    </div>
    <p className="fp-sub">{t.sub}</p>
    <div className="fp-search">
      <SearchIcon size={20} className="fp-search-icon" />
      <label className="sr-only" htmlFor={`${titleId}-search`}>{t.search}</label>
      <input ref={input} id={`${titleId}-search`} data-autofocus type="search" enterKeyHint="search" autoComplete="off" autoCorrect="off" spellCheck={false}
        placeholder={t.placeholder(flagPlaces.length)} value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={onInputKey} />
      {query ? <button type="button" className="fp-clear" aria-label={t.clear} onClick={() => { setQuery(""); input.current?.focus(); }}><CloseIcon size={18} /></button> : null}
    </div>
    <div className="fp-body">
    <div ref={list} className="fp-scroll" onKeyDown={onListKey}>
      {searching ? <>
        <p className="fp-section" role="status">{results.length ? t.count(results.length) : ""}</p>
        {results.length ? <ul className="fp-list" aria-label={t.matching}>{results.map((place) => row({ place }, query))}</ul>
          : <p className="fp-empty">{t.none(query.trim())}</p>}
      </> : <>
        {suggested.length ? <><p className="fp-section">{t.suggested}</p><ul className="fp-list" aria-label={t.suggested}>{suggested.map((item) => row(item))}</ul></> : null}
        <ul className="fp-list fp-private" aria-label={t.privacy}>
          <li><button type="button" className="fp-row" aria-pressed={!value} onClick={() => pick("")}>
            <span className="fp-lock" aria-hidden="true"><LockIcon size={16} /></span>
            <span className="fp-name">{t.keep}</span>
            {!value ? <CheckIcon size={20} className="fp-check" /> : null}
          </button></li>
        </ul>
        <ul className="fp-list fp-az" aria-label={t.all}>
          {letters.map(([letter, places]) => <li key={letter} className="fp-group" data-letter={letter}>
            <p className="fp-letter" aria-hidden="true">{letter}</p>
            <ul>{places.map((place) => row({ place }))}</ul>
          </li>)}
        </ul>
      </>}
    </div>
    {!searching ? <nav className="fp-index" aria-hidden="true" onPointerDown={scrub} onPointerMove={scrub}>
      {letters.map(([letter]) => <span key={letter} data-jump={letter}>{letter}</span>)}
    </nav> : null}
    </div>
  </div>;
}
