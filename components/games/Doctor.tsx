"use client";
import { useRef, useState } from "react";
import { Step, Verdict, type GameProps } from "./parts";

const CHART = [
  "66 years old, woman",
  "Smoked a pack a day for 30 years. Quit nine years ago.",
  "Colonoscopy in 2013. Normal.",
  "Mammogram eight months ago. Normal.",
  "Diabetes test last year. Normal.",
  "Bone density: nothing on file",
];
/** US Preventive Services Task Force recommendations, read December 2026. */
const BINDER = [
  { id: "colon", name: "Colon cancer screening", rule: "Adults 45 to 75. A normal colonoscopy is good for ten years.", due: true, why: "She’s 66, and 2013 was more than ten years ago." },
  { id: "breast", name: "Mammogram", rule: "Women 40 to 74, every two years.", due: false, why: "She had one eight months ago." },
  { id: "bone", name: "Bone density scan", rule: "Women 65 and older.", due: true, why: "She’s over 65 and has never had one." },
  { id: "lung", name: "Yearly lung scan", rule: "Ages 50 to 80 who smoked the equivalent of a pack a day for 20 years, and still smoke or quit in the last 15.", due: true, why: "Thirty years of a pack a day, and she quit nine years ago." },
  { id: "aorta", name: "Aortic aneurysm ultrasound", rule: "Men 65 to 75 who have ever smoked.", due: false, why: "This one is for men." },
  { id: "sugar", name: "Diabetes test", rule: "Adults 35 to 70 who are overweight, about every three years.", due: false, why: "She had one last year." },
];
const WAYS = [
  { id: "popup", name: "A pop-up for every guideline", good: false, say: "By Thursday you’d be clicking OK without reading. It has a name, alert fatigue, and it buries the one that mattered." },
  { id: "list", name: "One short list in the chart, with reasons", good: true, say: "That’s the one. You see it while she’s still in the room, you can see why, and you decide." },
  { id: "email", name: "A report every Friday", good: false, say: "It’s a lovely report. Miss Loretta went home Tuesday." },
];

export function Doctor({ onDone, onClose }: GameProps) {
  const [step, setStep] = useState<"hand" | "machine" | "end">("hand");
  const [ticked, setTicked] = useState<string[]>([]);
  const [way, setWay] = useState<string | null>(null);
  const [took, setTook] = useState(0);
  const began = useRef(0);
  const start = () => (began.current ||= performance.now());

  if (step === "hand")
    return (
      <Step title="What is Miss Loretta due for?">
        <p>First, the old way. Here’s her chart, and here’s the binder. Tick what she needs today.</p>
        <div className="papers">
          <div className="paper wide">
            <span>Her chart</span>
            {CHART.map((l) => (
              <p key={l}>{l}</p>
            ))}
          </div>
        </div>
        <ul className="choices">
          {BINDER.map((g) => (
            <li key={g.id}>
              <label>
                <input
                  type="checkbox"
                  checked={ticked.includes(g.id)}
                  onChange={(e) => {
                    start();
                    setTicked(e.target.checked ? [...ticked, g.id] : ticked.filter((q) => q !== g.id));
                  }}
                />
                <span>
                  <strong>{g.name}</strong>
                  {g.rule}
                </span>
              </label>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="button"
          disabled={!ticked.length}
          onClick={() => {
            setTook(Math.max(1, Math.round((performance.now() - start()) / 1000)));
            setStep("machine");
          }}
        >
          That’s everything
        </button>
        <p className="made-up">
          Miss Loretta is made up. The guidelines are real, shortened from the{" "}
          <a href="https://uspstf.ahrq.gov/uspstf/recommendation-topics/uspstf-a-and-b-recommendations">US Preventive Services Task Force</a>. This
          isn’t medical advice.
        </p>
      </Step>
    );

  const right = BINDER.filter((g) => g.due === ticked.includes(g.id)).length;
  if (step === "machine")
    return (
      <Step title={`You got ${right} of ${BINDER.length}`}>
        <ul className="answers">
          {BINDER.filter((g) => g.due || ticked.includes(g.id)).map((g) => (
            <li key={g.id} data-good={g.due === ticked.includes(g.id)}>
              <strong>
                {g.name}: {g.due ? "due" : "not due"}.
              </strong>{" "}
              {g.why}
            </li>
          ))}
        </ul>
        <p>
          {took > 4 ? `You spent ${took} seconds ticking boxes for` : "That was"} one patient and six guidelines. A real binder has a lot more of both. A
          computer can read the chart and work this out before she sits down.
        </p>
        <p>
          <strong>So here’s the product question: how should it tell you?</strong>
        </p>
        <div className="actions stack">
          {WAYS.map((w) => (
            <button type="button" key={w.id} className="button quiet" aria-pressed={way === w.id} onClick={() => setWay(w.id)}>
              {w.name}
            </button>
          ))}
        </div>
        {way && (
          <>
            <Verdict good={WAYS.find((w) => w.id === way)!.good}>{WAYS.find((w) => w.id === way)!.say}</Verdict>
            {way === "list" && (
              <button
                type="button"
                className="button"
                onClick={() => {
                  setStep("end");
                  onDone();
                }}
              >
                Next
              </button>
            )}
          </>
        )}
      </Step>
    );

  return (
    <Step title="You just designed Avhana, more or less">
      <p>
        A clinician clicked a link inside the medical record. Avhana read the chart, worked out which guidelines applied and made a checklist for that
        one patient. The clinician chose what to act on, and the orders went back into the record.
      </p>
      <p>
        Nathaniel Weiner co-founded the company, which started in Baltimore in 2014. Amalgam Rx acquired it in 2021. MedCity News described{" "}
        <a href="https://medcitynews.com/2015/06/clinical-decision-support-connecting-clinical-guidelines-emr/">how it worked</a> in 2015.
      </p>
      <div className="actions">
        <button type="button" className="button" onClick={onClose}>
          Show Miss Loretta
        </button>
      </div>
    </Step>
  );
}
