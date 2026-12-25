"use client";
import { useState } from "react";
import { studio } from "@/lib/content";
import { BUDGET, guests, jobs } from "@/lib/rooms";
import { Step, type GameProps } from "./parts";

export function FixUp({ onDone, onClose }: GameProps) {
  const [picked, setPicked] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const left = BUDGET - jobs.filter((j) => picked.includes(j.id)).reduce((s, j) => s + j.days, 0);
  const toggle = (id: string) =>
    setPicked(picked.includes(id) ? picked.filter((q) => q !== id && jobs.find((j) => j.id === q)?.needs !== id) : [...picked, id]);
  const came = guests.filter((g) => g.needs.every((n) => picked.includes(n)));

  if (open)
    return (
      <Step title={came.length === guests.length ? "The whole block came" : came.length ? `${came.length} of ${guests.length} came` : "Nobody came"}>
        <ul className="answers">
          {guests.map((g) => (
            <li key={g.id} data-good={came.includes(g)}>
              <strong>{g.name}</strong> {g.because}
            </li>
          ))}
        </ul>
        <p>
          {came.length === guests.length
            ? "Ten days, six people, and you turned down an elevator, a chandelier and a hot tub. That’s product management. The rest is meetings."
            : "Everybody told you what they wanted. The trick is working out what’s keeping them on the sidewalk. All six can come, in exactly ten days."}
        </p>
        <div className="actions">
          <button type="button" className="button" onClick={onClose}>
            {came.length ? "Join the party" : "Look around"}
          </button>
          {came.length < guests.length && (
            <button type="button" className="button quiet" onClick={() => setOpen(false)}>
              Change the list
            </button>
          )}
        </div>
        <p>
          Got a house of your own that needs figuring out? <a href={`mailto:${studio.email}`}>Email Nathaniel</a>.
        </p>
      </Step>
    );

  return (
    <Step title="Ten days until the party">
      <p>There’s more to do than you have days for. Here’s what the neighbors say. What do you build?</p>
      <ul className="asks">
        {guests.map((g) => (
          <li key={g.id}>
            <strong>{g.name}</strong> {g.asks}
          </li>
        ))}
      </ul>
      <p className="budget" aria-live="polite">
        {left === 0 ? "No days left" : `${left} ${left === 1 ? "day" : "days"} left`}
        <span aria-hidden="true">
          {Array.from({ length: BUDGET }, (_, i) => (
            <i key={i} data-spent={i >= left} />
          ))}
        </span>
      </p>
      <ul className="choices">
        {jobs.map((j) => {
          const on = picked.includes(j.id);
          const blocked = !on && ((j.needs && !picked.includes(j.needs)) || j.days > left);
          return (
            <li key={j.id}>
              <label>
                <input type="checkbox" checked={on} disabled={!!blocked} onChange={() => toggle(j.id)} />
                <span>
                  <strong>
                    {j.name}, {j.days} {j.days === 1 ? "day" : "days"}
                  </strong>
                  {j.note}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        className="button"
        disabled={!picked.length}
        onClick={() => {
          onDone([...picked, ...came.map((g) => g.id)]);
          setOpen(true);
        }}
      >
        Open the doors
      </button>
    </Step>
  );
}
