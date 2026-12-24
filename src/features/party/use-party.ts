"use client";

/*
 * A room in a browser: what the server last said, a clock set by it, and the one loop that asks again.
 *
 *   The loop     One call at a time. After every answer of the server the next call is planned: every
 *                2 s while the room is open and the tab is visible, every 15 s while it is hidden, every
 *                10 s on a podium nobody has left for ten minutes, and never once the room is gone. Three
 *                moments are asked for on the dot: the start (the first question exists only then), the
 *                end of a pause after a wrong answer, and the moment the server has settled the race.
 *                An answer of the player is such a call too and carries the room back, so a player who
 *                answers faster than every 2 s does not poll at all.
 *   The clock    Every answer carries the server's time. The browser keeps the offset of the call with
 *                the shortest way (the best guess of "now" on the server) and counts with it, so two
 *                phones whose clocks differ by minutes still start and stop together. Before the first
 *                answer the clock stands at the time the page was rendered: the first HTML and the
 *                hydrated page show the same picture.
 *   Trouble      A call that fails is tried again after 2, 4, then 5 s; the board stays as it was and a
 *                line says so. A reload, a second tab or a lost connection all come back into the
 *                running race: the server knows the position of every player.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { answerPartyQuestion, choosePartyRoomGame, leavePartyRoom, startPartyRound, syncPartyRoom } from "@/app/actions/party";
import { juice } from "@/hooks/use-juice";
import { useLocale, useLocalePath } from "@/i18n/context";
import type { PartyKind } from "@/lib/party/games";
import { nextCallIn } from "@/lib/party/calls";
import { phaseOf, type PartyPhase } from "@/lib/party/standing";
import type { PartyError, PartyPlayerView, PartyReply, PartyView } from "@/lib/party/types";
import { deferUsage, trackUsage } from "@/lib/usage-events";

const SLOW_MS = 5000;

type PartyBusy = "start" | "game" | "leave" | "remove" | null;

export interface PartyRoomState {
  view: PartyView;
  me: PartyPlayerView | null;
  hostName: string | null;
  /** Server time, as well as this browser knows it. */
  now: number;
  phase: PartyPhase;
  /** Why the room is closed to this browser; null while it is open. */
  gone: PartyError | null;
  offline: boolean;
  /** The answer on its way to the server. */
  picked: { position: number; choice: number } | null;
  busy: PartyBusy;
  answer(choice: number): void;
  start(game: PartyKind): void;
  choose(game: PartyKind): void;
  remove(member: number): void;
  leave(): void;
}

export function useParty(initial: PartyView): PartyRoomState {
  const locale = useLocale();
  const path = useLocalePath();
  const router = useRouter();
  const [view, setView] = useState(initial);
  const [now, setNow] = useState(initial.now);
  const [gone, setGone] = useState<PartyError | null>(null);
  const [failures, setFailures] = useState(0);
  const [visible, setVisible] = useState(true);
  const [picked, setPicked] = useState<{ position: number; choice: number } | null>(null);
  const [busy, setBusy] = useState<PartyBusy>(null);
  /** The clock: server time minus this browser's time, from the call with the shortest way. Null before the first answer. */
  const clock = useRef<{ offset: number; way: number; at: number } | null>(null);
  const calling = useRef<Promise<void> | null>(null);
  /** A call that has had no answer for five seconds (a tunnel, a closed lid): the room says so instead of standing still. */
  const [slow, setSlow] = useState(false);
  const watch = useCallback(<T,>(flight: Promise<T>): Promise<T> => {
    const timer = window.setTimeout(() => setSlow(true), SLOW_MS);
    return flight.finally(() => { window.clearTimeout(timer); setSlow(false); });
  }, []);
  const answering = useRef(false);
  const latest = useRef(view);
  useEffect(() => { latest.current = view; }, [view]);

  const serverNow = useCallback(() => (clock.current ? Date.now() + clock.current.offset : latest.current.now), []);

  const take = useCallback((reply: PartyReply, sent: number) => {
    const back = Date.now();
    if (!reply.ok) {
      if (reply.error === "offline") setFailures(count => count + 1);
      else if (reply.error === "stale" || reply.error === "not_host") setFailures(0);
      else setGone(reply.error);
      return;
    }
    const way = back - sent;
    if (!clock.current || way <= clock.current.way || back - clock.current.at > 30000) {
      clock.current = { offset: reply.view.now + way / 2 - back, way, at: back };
    }
    setFailures(0);
    setView(previous => (reply.view.now >= previous.now ? reply.view : previous));
    setNow(Date.now() + clock.current.offset);
  }, []);

  /** A poll: skipped while another call is on its way (its answer plans the next one). */
  const call = useCallback(async (work: () => Promise<PartyReply>): Promise<void> => {
    if (calling.current) return;
    const sent = Date.now();
    const flight = watch(work()).then(reply => take(reply, sent)).catch(() => setFailures(count => count + 1)).finally(() => { if (calling.current === flight) calling.current = null; });
    calling.current = flight;
    await flight;
  }, [take, watch]);

  const me = view.players.find(player => player.id === view.meId) ?? null;
  const phase = phaseOf(view, now);
  const needsQuestion = phase === "race" && !!me?.playing && !view.question && !view.reveal && me.position < view.total;

  // The loop. Every new answer of the server (a new `view`) plans the next call.
  useEffect(() => {
    if (gone) return;
    const delay = clock.current ? nextCallIn(view, serverNow(), visible, failures, needsQuestion) : 0;
    const timer = window.setTimeout(() => void call(() => syncPartyRoom(view.code, locale)), delay);
    return () => window.clearTimeout(timer);
  }, [view, visible, failures, gone, needsQuestion, call, locale, serverNow]);

  // The clock on screen ticks only while something counts.
  useEffect(() => {
    if (view.status !== "running" || gone) return;
    const timer = window.setInterval(() => setNow(serverNow()), 200);
    return () => window.clearInterval(timer);
  }, [view.status, gone, serverNow]);

  useEffect(() => {
    const see = () => setVisible(document.visibilityState === "visible");
    see();
    document.addEventListener("visibilitychange", see);
    return () => document.removeEventListener("visibilitychange", see);
  }, []);

  const answer = useCallback((choice: number) => {
    const current = latest.current;
    const mine = current.players.find(player => player.id === current.meId);
    if (!current.question || !mine || answering.current || current.endsAt === null || serverNow() >= current.endsAt) return;
    const position = mine.position;
    answering.current = true;
    deferUsage();
    juice.haptic("selection");
    setPicked({ position, choice });
    // A tap is never lost: it waits for a poll that is on its way, then goes out itself.
    const send = async () => {
      const sent = Date.now();
      try { take(await watch(answerPartyQuestion(current.code, current.round, position, choice, locale)), sent); }
      catch { setFailures(count => count + 1); }
    };
    const flight = (calling.current ?? Promise.resolve()).then(send).finally(() => {
      if (calling.current === flight) calling.current = null;
      answering.current = false;
      setPicked(null);
    });
    calling.current = flight;
  }, [locale, serverNow, take, watch]);

  // One haptic per verdict: a right answer moves the count, a wrong one opens the pause.
  const verdict = useRef({ round: view.round, correct: me?.correct ?? 0, wrong: me?.wrong ?? 0 });
  useEffect(() => {
    const before = verdict.current, correct = me?.correct ?? 0, wrong = me?.wrong ?? 0;
    if (before.round === view.round) {
      if (correct > before.correct) juice.haptic("success");
      else if (wrong > before.wrong) juice.haptic("error");
    }
    verdict.current = { round: view.round, correct, wrong };
  }, [view.round, me?.correct, me?.wrong]);

  const act = useCallback((kind: Exclude<PartyBusy, null>, work: () => Promise<PartyReply>) => {
    if (busy) return;
    setBusy(kind);
    const sent = Date.now();
    void work().then(reply => take(reply, sent)).catch(() => setFailures(count => count + 1)).finally(() => setBusy(null));
  }, [busy, take]);

  const start = useCallback((game: PartyKind) => {
    const current = latest.current;
    trackUsage("game_control", { action: current.round === 0 ? "room_start" : "room_again", target: "party" });
    act("start", () => startPartyRound(current.code, current.round + 1, game, locale));
  }, [act, locale]);

  const choose = useCallback((game: PartyKind) => {
    act("game", () => choosePartyRoomGame(latest.current.code, game, locale));
  }, [act, locale]);

  const remove = useCallback((member: number) => {
    act("remove", async () => {
      const reply = await leavePartyRoom(latest.current.code, member, locale);
      return "left" in reply ? { ok: false, error: "left" } : reply;
    });
  }, [act, locale]);

  const leave = useCallback(() => {
    if (busy) return;
    setBusy("leave");
    void leavePartyRoom(latest.current.code, null, locale)
      .then(reply => { if (reply.ok) router.push(path("/party")); else setBusy(null); })
      .catch(() => { setBusy(null); setFailures(count => count + 1); });
  }, [busy, locale, path, router]);

  return {
    view, me, now, phase, gone, picked, busy, answer, start, choose, remove, leave,
    hostName: view.players.find(player => player.host)?.name ?? null,
    offline: failures > 1 || slow,
  };
}
