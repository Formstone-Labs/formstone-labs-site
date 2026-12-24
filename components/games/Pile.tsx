"use client";
import { useState } from "react";
import { Step, Verdict, type GameProps } from "./parts";

type Scrap = { from: string; lines: string[] };
const PAIRS: { a: Scrap; b: Scrap; same: boolean; right: string; wrong: string }[] = [
  {
    a: { from: "Fax", lines: ["SMITH, DOLORES", "DOB 3/4/58", "PH 410 555 0142"] },
    b: { from: "Sticky note", lines: ["Dee Smith called", "555-0142", "out of test strips"] },
    same: true,
    right: "Dee is Dolores. The phone number gives it away.",
    wrong: "It’s one person. Dee is short for Dolores, and the phone number matches. Kept apart, nobody would notice she’s out of test strips.",
  },
  {
    a: { from: "Hospital", lines: ["Earl Kowalski", "Born 1949", "Heart failure, sent home Dec 15"] },
    b: { from: "Urgent care", lines: ["Earl Kowalski", "Born 1979", "Sprained ankle"] },
    same: false,
    right: "Father and son. Same name, same house, thirty years apart.",
    wrong: "Look at the birth years. That’s a father and a son, and you just gave the son his father’s heart.",
  },
  {
    a: { from: "Clinic 1", lines: ["Wanda Price", "06/12/1951", "3 Elm Court"] },
    b: { from: "Clinic 2", lines: ["PRYCE, WANDA", "12/06/1951", "3 Elm Ct."] },
    same: true,
    right: "One of these clinics writes the day first, and one of them can’t spell Price.",
    wrong: "It’s one Wanda. One clinic writes the day before the month, and somebody misspelled Price. Same address, though.",
  },
];

type Call = "use" | "fix" | "ask";
const CALLS: Record<Call, string> = { use: "Use it as is", fix: "Fix it", ask: "Ask a person" };
const ODD: { what: string; why: string; best: Call; say: Record<Call, string> }[] = [
  {
    what: "Dolores’s blood sugar test, the A1c, says 94%.",
    why: "Last year it was 9.1%.",
    best: "ask",
    say: {
      use: "Nobody has an A1c of 94%. Somebody dropped a decimal point.",
      fix: "It probably is 9.4%. But that’s a guess about a lab result, and nobody downstream would know you guessed. Ask the lab.",
      ask: "Right. It’s probably 9.4%, but you don’t guess at a lab result. One call to the lab settles it: 9.4%.",
    },
  },
  {
    what: "Wanda weighs 148. It doesn’t say 148 what.",
    why: "Every other record from that clinic is in pounds.",
    best: "fix",
    say: {
      use: "Leave the unit off and the next computer may read it as kilograms. That’s 326 pounds.",
      fix: "Right. That clinic always means pounds, so write it down as a rule. Now it’s fixed for every record they send.",
      ask: "You could, but there are thousands more like it. That clinic always means pounds. Make it a rule and save your questions.",
    },
  },
  {
    what: "Dolores’s last visit was two years ago.",
    why: "That looks like a typo, but three systems agree.",
    best: "use",
    say: {
      use: "Right. It isn’t bad data. It’s bad news, and it’s the most useful line in the pile.",
      fix: "There’s nothing to fix. Three systems agree. It isn’t bad data, it’s bad news.",
      ask: "Three systems already told you. It isn’t bad data, it’s bad news.",
    },
  },
];

const PEOPLE = [
  { id: "marvin", name: "Marvin T., 59", facts: "A1c 6.9%. Seen last month. Has called four times about the parking.", call: false, because: "He’s the loudest, and he’s fine." },
  { id: "dolores", name: "Dolores S., 68", facts: "A1c 9.4%. Out of test strips. Nobody has seen her in two years.", call: true, because: "Her sugar is high and nobody is watching it." },
  { id: "junior", name: "Earl K. Jr., 47", facts: "Sprained ankle in October. Walking fine.", call: false, because: "It’s an ankle, and it healed." },
  { id: "wanda", name: "Wanda P., 75", facts: "Takes warfarin, a blood thinner. No blood test since June.", call: true, because: "Warfarin needs regular blood tests, and hers stopped." },
  { id: "earl", name: "Earl K. Sr., 77", facts: "Home from the hospital nine days with heart failure. No visit booked.", call: true, because: "The first weeks home are when people end up back in the hospital." },
];

function Paper({ from, lines }: Scrap) {
  return (
    <div className="paper">
      <span>{from}</span>
      {lines.map((l) => (
        <p key={l}>{l}</p>
      ))}
    </div>
  );
}

export function Pile({ onDone, onClose }: GameProps) {
  const [step, setStep] = useState<"match" | "odd" | "pick" | "end">("match");
  const [i, setI] = useState(0);
  const [answer, setAnswer] = useState<boolean | Call | null>(null);
  const [score, setScore] = useState(0);
  const [picked, setPicked] = useState<string[]>([]);

  const say = (a: boolean | Call, good: boolean) => {
    setAnswer(a);
    if (good) setScore(score + 1);
  };
  const next = (last: boolean, then: typeof step) => {
    setAnswer(null);
    setI(last ? 0 : i + 1);
    if (last) setStep(then);
  };

  if (step === "match") {
    const p = PAIRS[i];
    const good = answer === p.same;
    return (
      <Step title={["Is this one person, or two?", "How about these?", "And these?"][i]}>
        {i === 0 && <p>Four clinics sent Miss Dot their records, and every clinic does it differently. Start by working out who’s who.</p>}
        <div className="papers">
          <Paper {...p.a} />
          <Paper {...p.b} />
        </div>
        {answer === null ? (
          <div className="actions">
            <button type="button" className="button" onClick={() => say(true, p.same)}>
              One person
            </button>
            <button type="button" className="button" onClick={() => say(false, !p.same)}>
              Two people
            </button>
          </div>
        ) : (
          <>
            <Verdict good={good}>{good ? p.right : p.wrong}</Verdict>
            <button type="button" className="button" onClick={() => next(i === PAIRS.length - 1, "odd")}>
              Next
            </button>
          </>
        )}
        <p className="made-up">Everybody in this pile is made up.</p>
      </Step>
    );
  }

  if (step === "odd") {
    const o = ODD[i];
    return (
      <Step title={["Something’s off here", "And here", "One more"][i]}>
        <div className="papers">
          <div className="paper wide">
            <p>
              <strong>{o.what}</strong>
            </p>
            <p>{o.why}</p>
          </div>
        </div>
        {answer === null ? (
          <div className="actions">
            {(Object.keys(CALLS) as Call[]).map((c) => (
              <button type="button" className="button" key={c} onClick={() => say(c, c === o.best)}>
                {CALLS[c]}
              </button>
            ))}
          </div>
        ) : (
          <>
            <Verdict good={answer === o.best}>{o.say[answer as Call]}</Verdict>
            <button type="button" className="button" onClick={() => next(i === ODD.length - 1, "pick")}>
              Next
            </button>
          </>
        )}
      </Step>
    );
  }

  if (step === "pick")
    return (
      <Step title="The nurse has time for three calls">
        <p>The pile is five real people now, or as real as anybody gets in here. Who gets a call today?</p>
        <ul className="choices">
          {PEOPLE.map((p) => (
            <li key={p.id}>
              <label>
                <input
                  type="checkbox"
                  checked={picked.includes(p.id)}
                  disabled={!picked.includes(p.id) && picked.length === 3}
                  onChange={(e) => setPicked(e.target.checked ? [...picked, p.id] : picked.filter((q) => q !== p.id))}
                />
                <span>
                  <strong>{p.name}</strong>
                  {p.facts}
                </span>
              </label>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="button"
          disabled={picked.length < 3}
          onClick={() => {
            setScore(score + PEOPLE.filter((p) => p.call && picked.includes(p.id)).length);
            setStep("end");
            onDone();
          }}
        >
          {picked.length < 3 ? `Pick ${3 - picked.length} more` : "Make the calls"}
        </button>
      </Step>
    );

  const missed = PEOPLE.filter((p) => p.call && !picked.includes(p.id));
  return (
    <Step title={missed.length ? `You missed ${missed.length === 1 ? "one" : missed.length}` : "Those are the three"}>
      <ul className="answers">
        {PEOPLE.filter((p) => p.call || picked.includes(p.id)).map((p) => (
          <li key={p.id} data-good={p.call && picked.includes(p.id)}>
            <strong>{p.name}</strong> {p.because}
            {p.call && !picked.includes(p.id) && " You didn’t call."}
          </li>
        ))}
      </ul>
      <p>
        You made {score} of 9 calls the way we would. The pile was never the point. Miss Dot needed three names and a reason for each.
      </p>
      <p>
        Turning messy healthcare data into something a person can act on is the product work Nathaniel is proudest of. Indicator Health is where
        he’s doing it now.
      </p>
      <div className="actions">
        <button type="button" className="button" onClick={onClose}>
          See the board light up
        </button>
      </div>
      <p className="made-up">Everybody here is made up, and this isn’t medical advice.</p>
    </Step>
  );
}
