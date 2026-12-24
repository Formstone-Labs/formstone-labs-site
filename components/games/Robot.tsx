"use client";
import { useState } from "react";
import { LESSONS, MORE, teach, TEST, type Message } from "@/lib/robot";
import { Step, Verdict, type GameProps } from "./parts";

const START = 70;
const LIMIT = 5;

export function Robot({ onDone, onClose }: GameProps) {
  const [step, setStep] = useState<"teach" | "test" | "end">("teach");
  const [lessons, setLessons] = useState<Message[]>([]);
  const [dial, setDial] = useState(START);
  const [shipped, setShipped] = useState(false);
  const queue = lessons.length < LESSONS.length ? LESSONS : [...LESSONS, ...MORE];
  const goal = queue.length;

  if (step === "teach") {
    const m = queue[lessons.length];
    const learn = (urgent: boolean) => {
      const next = [...lessons, { text: m.text, urgent }];
      setLessons(next);
      if (next.length === goal) setStep("test");
    };
    const first = goal === LESSONS.length;
    return (
      <Step title={first ? "Teach HON-410 to sort the messages" : "A few more lessons"}>
        {!lessons.length && <p>People leave messages at the clinic all day. Show the robot which ones need a call back right away. It learns from what you say, and only from what you say.</p>}
        <p className="message">“{m.text}”</p>
        <div className="actions">
          <button type="button" className="button" onClick={() => learn(true)}>
            Call back now
          </button>
          <button type="button" className="button" onClick={() => learn(false)}>
            It can wait
          </button>
        </div>
        <p className="made-up" aria-live="polite">
          Lesson {lessons.length + 1 - (first ? 0 : LESSONS.length)} of {first ? LESSONS.length : MORE.length}. The messages are made up.
        </p>
      </Step>
    );
  }

  const robot = teach(lessons);
  const results = TEST.map((t) => ({ ...t, ...robot.read(t.text), truth: t.urgent })).map((r) => ({ ...r, alone: Math.floor(r.sure * 100) >= dial }));
  const yours = results.filter((r) => !r.alone).length;
  const missed = results.filter((r) => r.alone && r.truth && !r.urgent);
  const fuss = results.filter((r) => r.alone && !r.truth && r.urgent);
  const more = lessons.length === LESSONS.length;

  if (step === "test")
    return (
      <Step title="Twelve messages it has never seen">
        <p>
          Here’s how it did. It isn’t equally sure of everything, so you get a dial: <strong>how sure does it have to be before it acts alone?</strong>{" "}
          Everything else comes to you.
        </p>
        <label className="dial">
          <span>
            At least <output>{dial}%</output> sure
          </span>
          <input type="range" min={50} max={100} step={5} value={dial} onChange={(e) => (setDial(+e.target.value), setShipped(false))} />
        </label>
        <dl className="score" aria-live="polite">
          <div>
            <dt>Sorted alone</dt>
            <dd>{results.length - yours}</dd>
          </div>
          <div>
            <dt>Yours to read</dt>
            <dd>{yours}</dd>
          </div>
          <div data-bad={missed.length > 0}>
            <dt>Emergencies it put off</dt>
            <dd>{missed.length}</dd>
          </div>
        </dl>
        {shipped && (
          <Verdict good={false}>
            {missed.length ? (
              <>
                Not yet. It put off “{missed[0].text}” and it was {Math.floor(missed[0].sure * 100)}% sure.{" "}
                {more ? "Being sure isn’t the same as being right. It needs more lessons." : "Turn the dial up until that one comes to you."}
              </>
            ) : (
              <>That’s safe, but you’re reading {yours} of {results.length} yourself. {more ? "Teach it a little more" : `Turn the dial down`} and get it to {LIMIT} or fewer.</>
            )}
          </Verdict>
        )}
        <div className="actions">
          <button
            type="button"
            className="button"
            onClick={() => {
              if (missed.length || yours > LIMIT) return setShipped(true);
              setStep("end");
              onDone();
            }}
          >
            Put it to work
          </button>
          {more ? (
            <button type="button" className="button quiet" onClick={() => (setShipped(false), setStep("teach"))}>
              Teach it six more
            </button>
          ) : (
            <button type="button" className="button quiet" onClick={() => (setLessons([]), setDial(START), setShipped(false), setStep("teach"))}>
              Start over
            </button>
          )}
        </div>
        <ul className="answers sorted">
          {results.map((r) => (
            <li key={r.text} data-good={!r.alone ? undefined : r.urgent === r.truth}>
              <strong>{!r.alone ? "Yours." : r.urgent ? "Call now." : "Can wait."}</strong> “{r.text}”
              <small>
                {Math.floor(r.sure * 100)}% sure it {r.urgent ? "is urgent" : "can wait"}
                {r.because.length > 0 && `, from: ${r.because.join(", ")}`}
                {r.alone && r.urgent !== r.truth && ". Wrong."}
              </small>
            </li>
          ))}
        </ul>
      </Step>
    );

  return (
    <Step title="HON-410 has a job">
      <p>
        It handles {results.length - yours} of 12 and hands you {yours}. No emergencies got put off
        {fuss.length > 0 && `, though it did raise the alarm over “${fuss[0].text}”. Better that way round`}.
      </p>
      <p>
        That was the work of building with AI, in five minutes. You made the examples, tested it on messages it hadn’t seen, found the one it got wrong
        with a straight face, and decided where a person steps in. None of that is the clever part. All of it is what makes the clever part safe to use.
      </p>
      <p className="made-up">
        HON-410 is a real one, if a small one: a naive Bayes classifier that knows {robot.vocabulary} words. It ran in your browser and sent nothing
        anywhere. Nobody should let it run a clinic.
      </p>
      <div className="actions">
        <button type="button" className="button" onClick={onClose}>
          Let it celebrate
        </button>
      </div>
    </Step>
  );
}
