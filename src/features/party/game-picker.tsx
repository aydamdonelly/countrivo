"use client";

import { useText } from "@/i18n/context";
import { PARTY_KINDS, PARTY_RULES, type PartyKind } from "@/lib/party/games";
import { Clay } from "@/ui/clay";
import { CheckIcon } from "@/ui/icons/check";
import { PARTY_TEXT } from "./text";

/** The clay of a party game, in the colour frame where the object has one. */
export function PartyClay({ kind, size, className }: { kind: PartyKind; size: number; className?: string }) {
  const rules = PARTY_RULES[kind];
  return <Clay object={rules.clay} state={rules.frame} tone="color" sizes={`${size}px`} loading="eager" className={className} />;
}

interface GamePickerProps {
  value: PartyKind;
  onChange(kind: PartyKind): void;
  disabled?: boolean;
  name?: string;
}

/** Three games, one of them chosen: tiles in the colours the games have everywhere else on the site. */
export function GamePicker({ value, onChange, disabled, name = "party-game" }: GamePickerProps) {
  const t = useText(PARTY_TEXT);
  return <fieldset className="party-pick" disabled={disabled}>
    <legend className="party-label">{t.chooser}</legend>
    <div className="party-pick-row">
      {PARTY_KINDS.map(kind => <label key={kind} className="party-pick-tile" data-game={PARTY_RULES[kind].game} data-on={value === kind || undefined}>
        <input type="radio" className="sr-only" name={name} value={kind} checked={value === kind} onChange={() => onChange(kind)} />
        <span className="party-pick-mark" aria-hidden="true"><CheckIcon size={14} /></span>
        <PartyClay kind={kind} size={56} />
        <b>{t.games[kind].name}</b>
      </label>)}
    </div>
    <p className="party-pick-line" aria-live="polite">{t.games[value].line}</p>
  </fieldset>;
}
