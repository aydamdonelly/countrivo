"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { NameRow, NameSheet } from "@/features/play/shell/name-entry";
import type { ServerGameRun } from "@/types/server";
import "@/features/play/shell/today-board.css";

interface OwnNameProps {
  /** One of this device's finished dailies of today: a name on it stands on all of today's boards. */
  run: ServerGameRun;
  name: string | null;
}

/** The name field inside your own row of a page: the same form and the same action as on a result. The page is read again once it is saved. */
export function OwnNameRow({ run, name }: OwnNameProps) {
  const router = useRouter();
  return <NameRow run={run} name={name} onNamed={() => router.refresh()} />;
}

/** "Change my name" behind a quiet button: the sheet of the result screen. */
export function OwnNameChange({ run, name, label, className = "btn btn-tertiary" }: OwnNameProps & { label: string; className?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className={className} onClick={() => setOpen(true)}>{label}</button>
    <NameSheet run={run} name={name} open={open} onClose={() => setOpen(false)} onNamed={() => router.refresh()} />
  </>;
}
