"use client";

/*
 * The two places a game fills while it runs: the stage and, below it, the dock with the one button of the
 * moment. On a phone the dock is the bottom edge of the screen, under the thumb, whatever the stage holds.
 * Both read the frame they stand in, so no game repeats a notice, an error or a closed day.
 */
import { createContext, useContext, type ComponentPropsWithRef, type ReactNode } from "react";
import { TOLD, type Telling } from "@/features/play/use-telling";
import { cn } from "@/lib/utils";

export interface FrameState {
  /** Above the stage: the score to beat, a practice that was dealt again. */
  above: ReactNode;
  /** Above the button: a move that takes long, one that failed. */
  status: ReactNode;
  /** The board of this page is over (midnight): this button takes the place of the game's own. */
  closed: ReactNode;
  /** Where the reveal on screen stands. */
  telling: Telling;
}

const FrameContext = createContext<FrameState>({ above: null, status: null, closed: null, telling: TOLD });
export const FrameProvider = FrameContext.Provider;

/** The reveal a board is in the middle of: whether its verdict is out, and whether the way on is open. */
export function useFrameTelling(): Telling {
  return useContext(FrameContext).telling;
}

export function PlayStage({ className, children, ...rest }: ComponentPropsWithRef<"div">) {
  const { above, telling } = useContext(FrameContext);
  // A tap on the stage while a round is told ends the telling: nobody has to watch it.
  return <div className={cn("play-stage", className)} onPointerDownCapture={telling.told ? undefined : telling.skip} {...rest}>{above}{children}</div>;
}

export interface PlayDockProps extends ComponentPropsWithRef<"div"> {
  /** A grey line in place of a button: what to do first. A button that cannot be pressed yet is never shown. */
  hint?: ReactNode;
}

export function PlayDock({ hint, className, children, ...rest }: PlayDockProps) {
  const { status, closed } = useContext(FrameContext);
  return <div className={cn("play-dock", className)} {...rest}>{status}{closed ?? children ?? (hint ? <p className="play-hint">{hint}</p> : null)}</div>;
}
