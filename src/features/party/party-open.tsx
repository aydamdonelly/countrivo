"use client";

/*
 * The two ways into a room from /party: open one (a game, a name, one button) or type the four letters
 * somebody read out. The name field stands filled in the first HTML when this browser has put a name on a
 * leaderboard before; a name this browser only remembers itself comes in after the first paint.
 */
import { useId, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { openPartyRoom } from "@/app/actions/party";
import { useLocalePath, useText } from "@/i18n/context";
import { readPartyCode, typedPartyCode } from "@/lib/party/code";
import { DEFAULT_PARTY_KIND, type PartyKind } from "@/lib/party/games";
import { rememberedLeaderboardFlag, rememberedLeaderboardName, rememberLeaderboardName } from "@/lib/leaderboard-name";
import { trackUsage } from "@/lib/usage-events";
import { Button } from "@/ui/button";
import { GamePicker } from "./game-picker";
import { PARTY_TEXT, partyFormError } from "./text";

/** The flag this browser last chose for its name, if it chose one. */
export function rememberedPlace(fallback: string | null): string | null {
  const flag = rememberedLeaderboardFlag();
  return flag === "private" ? null : flag ?? fallback;
}

/** The name field of a room: what the server knows first, what the browser remembers second. */
export function useRoomName(known: string): [string, (value: string) => void] {
  const [typed, setTyped] = useState<string | null>(null);
  // Readable only in the browser; the server's HTML has the name the database knows, or an empty field.
  const remembered = useSyncExternalStore(subscribeNever, rememberedLeaderboardName, () => "");
  return [typed ?? (known || remembered), setTyped];
}
const subscribeNever = () => () => undefined;

interface PartyOpenProps {
  name: string;
  place: string | null;
}

export function PartyOpen({ name: known, place }: PartyOpenProps) {
  const t = useText(PARTY_TEXT);
  const path = useLocalePath();
  const router = useRouter();
  const id = useId();
  const [game, setGame] = useState<PartyKind>(DEFAULT_PARTY_KIND);
  const [name, setName] = useRoomName(known);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nameWrong, setNameWrong] = useState(false);
  const field = useRef<HTMLInputElement>(null);

  async function open(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setPending(true); setError(null); setNameWrong(false);
    try {
      const reply = await openPartyRoom(game, name, rememberedPlace(place));
      if (!reply.ok) {
        const wrong = reply.error === "name_letters" || reply.error === "name_other";
        setError(partyFormError(t, reply.error)); setNameWrong(wrong); setPending(false);
        // A name that will not do is corrected where it stands: the field has the focus, whatever was pressed.
        if (wrong) field.current?.focus();
        return;
      }
      rememberLeaderboardName(name);
      trackUsage("game_control", { action: "room_open", target: "party" });
      router.push(path(`/party/${reply.code}`));
    } catch {
      setError(partyFormError(t, "offline"));
      setPending(false);
    }
  }

  return <form className="party-open" onSubmit={open} noValidate>
    <GamePicker value={game} onChange={setGame} disabled={pending} />
    <label className="party-label" htmlFor={`${id}-name`}>{t.nameLabel}</label>
    {/* Read-only while the room opens, never disabled: a disabled field would drop the focus to the page. */}
    <input ref={field} id={`${id}-name`} className="party-field" name="displayName" type="text" minLength={2} maxLength={20} autoComplete="nickname" enterKeyHint="go"
      placeholder={t.namePlaceholder} value={name} onChange={event => { setName(event.target.value); setError(null); setNameWrong(false); }}
      aria-invalid={nameWrong ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} readOnly={pending} required />
    <p id={`${id}-error`} className="party-error" role="alert">{error}</p>
    <Button type="submit" block pending={pending} pendingLabel={t.opening}>{t.open}</Button>
  </form>;
}

/** Four letters and Join. The room itself asks for the name, as it does for somebody who came by link. */
export function PartyCodeEntry({ autoFocus }: { autoFocus?: boolean }) {
  const t = useText(PARTY_TEXT);
  const path = useLocalePath();
  const router = useRouter();
  const id = useId();
  const [code, setCode] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);

  function join(event: FormEvent) {
    event.preventDefault();
    const read = readPartyCode(code);
    if (!read) { setError(t.errors.code.title); field.current?.focus(); return; }
    setPending(true);
    trackUsage("game_control", { action: "use_code", target: "party" });
    router.push(path(`/party/${read}`));
  }

  return <form className="party-code-entry" onSubmit={join} noValidate>
    <label className="party-label" htmlFor={`${id}-code`}>{t.haveCode}</label>
    <div className="party-code-row">
      <input ref={field} id={`${id}-code`} className="party-field party-code-field" name="code" type="text" inputMode="text" autoCapitalize="characters" autoCorrect="off" autoComplete="off" spellCheck={false}
        maxLength={40} placeholder={t.codeHint} aria-label={t.codeLabel} value={code} autoFocus={autoFocus}
        onChange={event => { const value = event.target.value; setCode(/[/:.]/.test(value) ? value : typedPartyCode(value)); setError(null); }}
        aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} />
      <Button type="submit" variant="secondary" pending={pending} pendingLabel={t.comingIn}>{t.join}</Button>
    </div>
    <p id={`${id}-error`} className="party-error" role="alert">{error}</p>
  </form>;
}
