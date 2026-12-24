"use client";

/* The door of a room for somebody who came by link or code: one field, one button. */
import { useId, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { joinPartyRoom } from "@/app/actions/party";
import { useText } from "@/i18n/context";
import { rememberLeaderboardName } from "@/lib/leaderboard-name";
import { trackUsage } from "@/lib/usage-events";
import { Button } from "@/ui/button";
import { rememberedPlace, useRoomName } from "./party-open";
import { PARTY_TEXT, partyFormError } from "./text";

interface PartyJoinProps {
  code: string;
  name: string;
  place: string | null;
}

export function PartyJoin({ code, name: known, place }: PartyJoinProps) {
  const t = useText(PARTY_TEXT);
  const router = useRouter();
  const id = useId();
  const [name, setName] = useRoomName(known);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nameWrong, setNameWrong] = useState(false);
  const field = useRef<HTMLInputElement>(null);

  async function join(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setPending(true); setError(null); setNameWrong(false);
    try {
      const reply = await joinPartyRoom(code, name, rememberedPlace(place));
      if (!reply.ok) {
        const wrong = reply.error === "name_letters" || reply.error === "name_other";
        setError(partyFormError(t, reply.error)); setNameWrong(wrong); setPending(false);
        if (wrong) field.current?.focus();
        return;
      }
      rememberLeaderboardName(name);
      trackUsage("game_control", { action: "room_join", target: "party" });
      // The same address now shows the room from inside.
      router.refresh();
    } catch {
      setError(partyFormError(t, "offline"));
      setPending(false);
    }
  }

  return <form className="party-open" onSubmit={join} noValidate>
    <label className="party-label" htmlFor={`${id}-name`}>{t.nameLabel}</label>
    <input ref={field} id={`${id}-name`} className="party-field" name="displayName" type="text" minLength={2} maxLength={20} autoComplete="nickname" enterKeyHint="go"
      placeholder={t.namePlaceholder} value={name} onChange={event => { setName(event.target.value); setError(null); setNameWrong(false); }}
      aria-invalid={nameWrong ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} readOnly={pending} required />
    <p id={`${id}-error`} className="party-error" role="alert">{error}</p>
    <Button type="submit" block pending={pending} pendingLabel={t.comingIn}>{t.comeIn}</Button>
  </form>;
}
