"use client";
import { useEffect, useRef } from "react";

/** Every game gets these. `onDone` tells the room how it went; it changes once the sheet is closed. */
export type GameProps = { onDone: (result?: string[]) => void; onClose: () => void };

/** One screen of a game. Moves the reader to its top whenever it changes. */
export function Step({ title, children }: { title: string; children: React.ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    ref.current?.closest("dialog")?.scrollTo(0, 0);
  }, [title]);
  return (
    <section className="step">
      <h3 ref={ref} tabIndex={-1}>
        {title}
      </h3>
      {children}
    </section>
  );
}

/** What happened, and why. */
export function Verdict({ good, children }: { good: boolean; children: React.ReactNode }) {
  return (
    <div className="verdict" data-good={good} role="status">
      {children}
    </div>
  );
}
