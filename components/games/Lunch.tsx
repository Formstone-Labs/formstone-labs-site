"use client";
import { useState } from "react";
import { Step, type GameProps } from "./parts";

const FOOD = [
  { id: "apple", name: "Apple", label: "Apple.", bad: "" },
  { id: "hummus", name: "Hummus", label: "Chickpeas, tahini (sesame), lemon juice, garlic.", bad: "Tahini is ground sesame." },
  { id: "sandwich", name: "Turkey sandwich", label: "Turkey, mustard, wheat bread. Contains wheat.", bad: "" },
  { id: "nuggets", name: "Chicken nuggets", label: "Chicken, wheat flour, whey (milk), salt. Contains wheat, milk.", bad: "Whey is milk." },
  { id: "carrots", name: "Carrot sticks", label: "Carrots.", bad: "" },
  { id: "bar", name: "Granola bar", label: "Oats, honey, peanut flour, salt. Contains peanuts.", bad: "Peanut flour is still peanuts." },
  { id: "yogurt", name: "Soy yogurt", label: "Soy milk, sugar, live cultures. Contains soy.", bad: "" },
  { id: "cookies", name: "Miss Edna’s cookies", label: "No label. She says they’re fine.", bad: "Bless her heart, but no label means no." },
];
const FACTS = [
  { id: "fax", text: "The allergist’s fax number", top: false },
  { id: "list", text: "Allergic to milk, peanuts and sesame", top: true },
  { id: "story", text: "First reaction, at a cookout in 2021", top: false },
  { id: "pen", text: "Epinephrine is in the front pocket of the red backpack", top: true },
  { id: "crust", text: "Likes the crusts cut off", top: false },
  { id: "act", text: "Trouble breathing or swelling: use it, then call 911", top: true },
];
const flip = (list: string[], id: string) => (list.includes(id) ? list.filter((q) => q !== id) : [...list, id]);

export function Lunch({ onDone, onClose }: GameProps) {
  const [step, setStep] = useState<"pack" | "check" | "pass" | "end">("pack");
  const [packed, setPacked] = useState<string[]>([]);
  const [top, setTop] = useState<string[]>([]);
  const bad = FOOD.filter((f) => f.bad && packed.includes(f.id));

  if (step === "pack")
    return (
      <Step title="Pack four things for Frankie">
        <p>
          Frankie is seven and allergic to <strong>milk, peanuts and sesame</strong>.
        </p>
        <ul className="choices">
          {FOOD.map((f) => (
            <li key={f.id}>
              <label>
                <input type="checkbox" checked={packed.includes(f.id)} onChange={() => setPacked(flip(packed, f.id))} />
                <span>
                  <strong>{f.name}</strong>
                  {f.label}
                </span>
              </label>
            </li>
          ))}
        </ul>
        <button type="button" className="button" disabled={packed.length < 4} onClick={() => setStep("check")}>
          {packed.length < 4 ? `${4 - packed.length} more to go` : "Close the lunchbox"}
        </button>
        <p className="made-up">
          Frankie is made up. In the US, packaged food has to name <a href="https://www.fda.gov/food/buy-store-serve-safe-food/food-allergies-what-you-need-know">nine major allergens</a>, so read the label every time.
        </p>
      </Step>
    );

  if (step === "check")
    return (
      <Step title={bad.length ? "Hold on, hon" : "That’s a safe lunch"}>
        {bad.length ? (
          <ul className="answers">
            {bad.map((f) => (
              <li key={f.id} data-good={false}>
                <strong>{f.name}.</strong> {f.bad}
              </li>
            ))}
          </ul>
        ) : (
          <p>You read every label. Now do that every day, and explain it to a school, a coach, two grandmothers and a birthday party.</p>
        )}
        <button
          type="button"
          className="button"
          onClick={() => {
            if (bad.length) setPacked(packed.filter((q) => !bad.some((f) => f.id === q)));
            setStep(bad.length ? "pack" : "pass");
          }}
        >
          {bad.length ? "Take those out" : "Next"}
        </button>
      </Step>
    );

  if (step === "pass")
    return (
      <Step title="The substitute teacher has ten seconds">
        <p>Everything here is true. Only three things fit at the top of Frankie’s allergy passport. Which three?</p>
        <ul className="choices">
          {FACTS.map((f) => (
            <li key={f.id}>
              <label>
                <input type="checkbox" checked={top.includes(f.id)} disabled={!top.includes(f.id) && top.length === 3} onChange={() => setTop(flip(top, f.id))} />
                <span>{f.text}</span>
              </label>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="button"
          disabled={top.length < 3}
          onClick={() => {
            setStep("end");
            onDone();
          }}
        >
          {top.length < 3 ? `Pick ${3 - top.length} more` : "Print the passport"}
        </button>
      </Step>
    );

  const missing = FACTS.filter((f) => f.top && !top.includes(f.id));
  return (
    <Step title={missing.length ? "Close, but here’s what they need" : "Anybody could use that"}>
      <div className="passport">
        <strong className="script">Frankie</strong>
        {FACTS.filter((f) => f.top).map((f) => (
          <p key={f.id} data-new={missing.includes(f)}>
            {f.text}
          </p>
        ))}
        <small>Sample. The rest is on the back.</small>
      </div>
      <p>
        {missing.length
          ? "What he can’t have, where the medicine is and what to do. The fax number can wait."
          : "What he can’t have, where the medicine is and what to do. Leaving things out was the hard part."}
      </p>
      <p>That’s the idea behind Lunchbox League, a child’s allergy passport for schools, caregivers and everyday life. We’re building it now.</p>
      <div className="actions">
        <button type="button" className="button" onClick={onClose}>
          Put it on the fridge
        </button>
      </div>
      <p className="made-up">A real child’s plan comes from their doctor.</p>
    </Step>
  );
}
