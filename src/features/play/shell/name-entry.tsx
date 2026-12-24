"use client";

/*
 * The name on today's boards. It is typed where it will stand: in your own row. No account, no second
 * screen; one name covers everything played today, and the sheet behind "Change" takes it back off again.
 */
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { publishAnonymousRun, withdrawLeaderboardName } from "@/app/actions/anonymous-games";
import { useCountryName, useLocale, useText } from "@/i18n/context";
import type { Localized } from "@/i18n/locale";
import { flagPlaceByIso3 } from "@/lib/data/flag-places";
import { rememberedLeaderboardFlag, rememberedLeaderboardName, rememberLeaderboardFlag, rememberLeaderboardName } from "@/lib/leaderboard-name";
import type { ServerGameRun } from "@/types/server";
import type { FlagPlace } from "@/types/country";
import { CountryPicker, deviceCountry } from "@/ui/country-picker";
import { Flag } from "@/ui/flag";
import { ChevronDownIcon } from "@/ui/icons/chevron-down";
import { GlobeIcon } from "@/ui/icons/globe";
import { Sheet } from "@/ui/sheet";
import { isChosenName } from "./board-words";

interface Words {
  name: string; label: string; add: string; adding: string; save: string; flag: string; flagIs: (country: string) => string; offline: string;
  title: string; note: string; useFlag: (country: string) => string; remove: string; removing: string; keep: string; removeOffline: string;
}

const TEXT: Localized<Words> = {
  en: {
    name: "Your name", label: "Your name on today’s boards", add: "Add", adding: "Adding", save: "Save", flag: "Choose your flag", flagIs: country => `Flag: ${country}`,
    offline: "Connection lost. Your result is safe. Try again.", title: "Your name on the boards", note: "No account. Only your name and your flag are public, on everything you play today and from now on.",
    useFlag: country => `Use the flag of ${country}`, remove: "Remove my name", removing: "Removing", keep: "Keep it", removeOffline: "Connection lost. Your name is still there. Try again.",
  },
  de: {
    name: "Dein Name", label: "Dein Name auf den Bestenlisten von heute", add: "Eintragen", adding: "Moment", save: "Speichern", flag: "Flagge wählen", flagIs: country => `Flagge: ${country}`,
    offline: "Verbindung weg. Dein Ergebnis ist sicher. Versuch es noch einmal.", title: "Dein Name auf den Bestenlisten", note: "Kein Konto. Öffentlich sind nur dein Name und deine Flagge, bei allem, was du heute und ab jetzt spielst.",
    useFlag: country => `Flagge nehmen: ${country}`, remove: "Namen entfernen", removing: "Moment", keep: "Behalten", removeOffline: "Verbindung weg. Dein Name steht noch da. Versuch es noch einmal.",
  },
};

export interface NameEntryProps {
  run: ServerGameRun;
  name: string | null;
  onNamed(run: ServerGameRun, name: string | null): void;
}

function useNameEntry({ run, name: published, onNamed }: NameEntryProps) {
  const locale = useLocale();
  const t = useText(TEXT);
  const named = isChosenName(published);
  const [name, setName] = useState(named ? published : "");
  const [place, setPlace] = useState(named ? run.placeCountry ?? "" : "");
  const [pending, setPending] = useState<"publish" | "remove" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [suggested, setSuggested] = useState<FlagPlace | null>(null);
  const [lastFlag, setLastFlag] = useState<string | null>(null);
  const placeTouched = useRef(false);
  // What this browser remembers can only be read after the first paint; the server's HTML has an empty field.
  useEffect(() => {
    if (!named) setName(previous => previous || rememberedLeaderboardName());
    const flag = rememberedLeaderboardFlag();
    const known = flag && flag !== "private" ? flagPlaceByIso3(flag) : undefined;
    if (known && !known.locked) { setLastFlag(known.iso3); if (!named && !placeTouched.current) setPlace(previous => previous || known.iso3); }
    // The region of the device is offered in the picker and beside it, never set.
    if (!flag) setSuggested(deviceCountry());
  }, [named]);
  const found = flagPlaceByIso3(place);
  const flag = found?.locked ? undefined : found;

  return {
    name, flag, place, pending, error, suggested: flag ? null : suggested, lastFlag, t,
    type(value: string) { setName(value); setError(null); },
    choose(iso3: string) { placeTouched.current = true; setPlace(iso3); setError(null); },
    async publish(): Promise<boolean> {
      if (pending) return false;
      setPending("publish"); setError(null);
      try {
        const reply = await publishAnonymousRun(run.id, name, flag?.iso3 ?? "", locale);
        if (!reply.success || !reply.run) { setError(reply.error ?? t.offline); return false; }
        const saved = reply.publishedName ?? null;
        if (isChosenName(saved)) rememberLeaderboardName(saved);
        if (placeTouched.current) rememberLeaderboardFlag(place);
        onNamed(reply.run, saved);
        return true;
      } catch { setError(t.offline); return false; }
      finally { setPending(null); }
    },
    async remove(): Promise<boolean> {
      if (pending) return false;
      setPending("remove"); setError(null);
      try {
        const reply = await withdrawLeaderboardName(run.id, locale);
        if (!reply.success || !reply.run) { setError(reply.error ?? t.removeOffline); return false; }
        setName(""); setPlace("");
        onNamed(reply.run, reply.run.displayName ?? null);
        return true;
      } catch { setError(t.removeOffline); return false; }
      finally { setPending(null); }
    },
  };
}

type Entry = ReturnType<typeof useNameEntry>;

/**
 * A name that was refused or lost: the field was switched off while it was out and so lost the focus. It gets it
 * back, and the form with its sentence is brought into view (a small window has the next game over its lower edge).
 */
function useErrorInView(error: string | null) {
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!error) return;
    form.current?.querySelector<HTMLInputElement>(".name-field")?.focus({ preventScroll: true });
    form.current?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }, [error]);
  return form;
}

function Fields({ entry, id, submit, autoFocus, labelled }: { entry: Entry; id: string; submit: string; autoFocus?: boolean; labelled?: boolean }) {
  const countryName = useCountryName();
  const [picking, setPicking] = useState(false);
  const { t, flag, pending } = entry;
  return <>
    <button type="button" className="name-flag" aria-label={flag ? t.flagIs(countryName(flag.iso3, flag.name)) : t.flag} aria-haspopup="dialog" disabled={pending !== null} onClick={() => setPicking(true)}>
      {flag ? <Flag iso2={flag.iso2} size="s" alt="" eager /> : <GlobeIcon size={20} />}<ChevronDownIcon size={12} />
    </button>
    {labelled ? null : <label className="sr-only" htmlFor={id}>{t.label}</label>}
    <input id={id} className="name-field" name="displayName" type="text" minLength={2} maxLength={20} autoComplete="nickname" enterKeyHint="done" placeholder={t.name} value={entry.name}
      onChange={event => entry.type(event.target.value)} aria-invalid={entry.error ? true : undefined} aria-describedby={`${id}-error`} disabled={pending !== null} data-autofocus={autoFocus || undefined} required />
    <button type="submit" className="btn btn-secondary name-add" disabled={pending !== null} aria-busy={pending === "publish" || undefined}>{pending === "publish" ? t.adding : submit}</button>
    <CountryPicker open={picking} onClose={() => setPicking(false)} value={entry.place} onChange={entry.choose} lastUsed={entry.lastFlag} />
  </>;
}

/**
 * The form inside your own row: flag, name, Add. `title` says above it, in words, what it is for; it is the label of
 * the field, so a tap on the sentence puts the cursor into it.
 */
export function NameRow({ title, ...props }: NameEntryProps & { title?: string }) {
  const entry = useNameEntry(props);
  const id = useId();
  const form = useErrorInView(entry.error);
  return <form ref={form} className="name-row" onSubmit={(event: FormEvent) => { event.preventDefault(); void entry.publish(); }}>
    {title ? <label className="name-title" htmlFor={id}>{title}</label> : null}
    <Fields entry={entry} id={id} submit={entry.t.add} labelled={!!title} />
    <p id={`${id}-error`} className="name-error" role={entry.error ? "alert" : undefined}>{entry.error}</p>
  </form>;
}

/** Changing the name or taking it off, for everything played today. */
export function NameSheet({ open, onClose, ...props }: NameEntryProps & { open: boolean; onClose(): void }) {
  const title = useId();
  return <Sheet open={open} onClose={onClose} labelledBy={title} className="name-sheet">{open ? <NameSheetBody {...props} title={title} onClose={onClose} /> : null}</Sheet>;
}

function NameSheetBody({ title, onClose, ...props }: NameEntryProps & { title: string; onClose(): void }) {
  const entry = useNameEntry(props);
  const countryName = useCountryName();
  const id = useId();
  const { t, suggested } = entry;
  const form = useErrorInView(entry.error);
  return <>
    <h2 id={title} className="t-h3">{t.title}</h2>
    <p className="t-meta text-mute">{t.note}</p>
    <form ref={form} className="name-row" onSubmit={(event: FormEvent) => { event.preventDefault(); void entry.publish().then(done => { if (done) onClose(); }); }}>
      <Fields entry={entry} id={id} submit={t.save} autoFocus />
      <p id={`${id}-error`} className="name-error" role={entry.error ? "alert" : undefined}>{entry.error}</p>
    </form>
    {suggested ? <button type="button" className="btn btn-tertiary" onClick={() => entry.choose(suggested.iso3)}>{t.useFlag(countryName(suggested.iso3, suggested.name))}</button> : null}
    <div className="name-sheet-foot">
      <button type="button" className="btn btn-tertiary" disabled={entry.pending !== null} onClick={() => void entry.remove().then(done => { if (done) onClose(); })}>{entry.pending === "remove" ? t.removing : t.remove}</button>
      <button type="button" className="btn btn-tertiary" onClick={onClose}>{t.keep}</button>
    </div>
  </>;
}
