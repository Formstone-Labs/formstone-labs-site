/**
 * HON-410: a real, very small language model. It's a naive Bayes classifier
 * that counts which words show up in urgent messages and which don't.
 * It learns from the visitor's own answers and runs in their browser.
 */
export type Message = { text: string; urgent: boolean };

export const LESSONS: Message[] = [
  { text: "My chest feels tight and I can’t catch my breath.", urgent: true },
  { text: "Can you mail me a copy of my bill?", urgent: false },
  { text: "Mom fell this morning and she’s confused.", urgent: true },
  { text: "I need a school form signed by Friday.", urgent: false },
  { text: "The bleeding won’t stop since this morning.", urgent: true },
  { text: "What time do you open on Friday?", urgent: false },
  { text: "I took too many pills by mistake.", urgent: true },
  { text: "Calling to move my appointment to next week.", urgent: false },
];
export const MORE: Message[] = [
  { text: "I’m out of insulin and feel shaky.", urgent: true },
  { text: "Is there parking? I can’t find the form for it.", urgent: false },
  { text: "Her face is swelling and it’s hard to swallow.", urgent: true },
  { text: "Tell the nurse the cookies were a hit.", urgent: false },
  { text: "I feel dizzy and one arm is numb.", urgent: true },
  { text: "My knee feels better. Can I stop the pills?", urgent: false },
];
export const TEST: Message[] = [
  { text: "I can’t catch my breath on the stairs since this morning.", urgent: true },
  { text: "Can you mail the form to my school?", urgent: false },
  { text: "Dad fell and the bleeding won’t stop.", urgent: true },
  { text: "What time is my appointment on Friday?", urgent: false },
  { text: "I can’t find my bill from this morning.", urgent: false },
  { text: "Face is numb and I feel confused.", urgent: true },
  { text: "Do you still have that chest of drawers in the waiting room?", urgent: false },
  { text: "Please move my appointment. My arm feels numb.", urgent: true },
  { text: "Is parking open next week?", urgent: false },
  { text: "Out of insulin until Friday. Can you mail some?", urgent: true },
  { text: "The nurse signed my form. Thank you!", urgent: false },
  { text: "Too many pills in the bottle, is that a mistake?", urgent: false },
];

const SKIP = new Set("a an and the i my me you your is are was were it its it’s to of on in at by for from that this she he her his do does have has be s".split(" "));
const words = (text: string) => [
  ...new Set(
    text
      .toLowerCase()
      .replace(/[^a-z’ ]/g, " ")
      .split(/\s+/)
      .filter((w) => w && !SKIP.has(w))
      .map((w) => w.replace(/(ing|s)$/, "")),
  ),
];

export type Robot = { vocabulary: number; read(text: string): { urgent: boolean; sure: number; because: string[] } };

export function teach(lessons: Message[]): Robot {
  const seen = [new Map<string, number>(), new Map<string, number>()];
  const total = [0, 0];
  const known = new Set<string>();
  for (const { text, urgent } of lessons) {
    const k = +urgent;
    total[k]++;
    for (const w of words(text)) {
      known.add(w);
      seen[k].set(w, (seen[k].get(w) ?? 0) + 1);
    }
  }
  /** How much a word leans towards urgent. Every word starts with half a vote each way. */
  const lean = (w: string) => Math.log(((seen[1].get(w) ?? 0) + 0.5) / (total[1] + 1)) - Math.log(((seen[0].get(w) ?? 0) + 0.5) / (total[0] + 1));
  return {
    vocabulary: known.size,
    read(text) {
      const found = words(text).filter((w) => known.has(w)).map((w) => [w, lean(w)] as const);
      const sum = found.reduce((s, [, l]) => s + l, Math.log((total[1] + 0.5) / (total[0] + 0.5)));
      const p = 1 / (1 + Math.exp(-sum));
      const urgent = p >= 0.5;
      const because = found
        .filter(([, l]) => (urgent ? l > 0.1 : l < -0.1))
        .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
        .slice(0, 3)
        .map(([w]) => w);
      return { urgent, sure: Math.max(p, 1 - p), because };
    },
  };
}
