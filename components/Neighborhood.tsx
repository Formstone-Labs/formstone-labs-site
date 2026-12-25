"use client";
import Link from "next/link";
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { projects, studio, vacancy } from "@/lib/content";
import { rooms } from "@/lib/rooms";
import type { Game, Prompt } from "./world/game";
import { FLAMINGOS } from "./world/flamingos";
import { Directory } from "./Directory";
import { games } from "./games";
import { Sheet } from "./Sheet";
import { TouchStick } from "./TouchStick";

// The street data is big, so it arrives with the street instead of the page.
const HampdenMap = lazy(() => import("./HampdenMap").then((m) => ({ default: m.HampdenMap })));

type Stage = "loading" | "ready" | "arriving" | "walking" | "unsupported";
type Open = { kind: "house" | "play"; id: string } | { kind: "map" } | { kind: "projects" } | null;
type Whereabouts = ReturnType<Game["where"]> & { rides: ReturnType<Game["rides"]> };
type Speech = { who: string; text: string } | null;

const TOTAL = FLAMINGOS.length;
/** The order "Next house" walks you through. */
const ROUTE = [...projects.map((p) => p.id), studio.id, vacancy.id];

export function Neighborhood() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const game = useRef<Game | null>(null);
  const [stage, setStage] = useState<Stage>("loading");
  const [prompt, setPrompt] = useState<Prompt>(null);
  const [open, setOpen] = useState<Open>(null);
  const [speech, setSpeech] = useState<Speech>(null);
  const [found, setFound] = useState(0);
  const [sound, setSound] = useState(false);
  const [help, setHelp] = useState(false);
  const [fade, setFade] = useState(false);
  /** The house you're standing in. */
  const [inside, setInside] = useState<string | null>(null);
  /** How the game went. The room shows it once the sheet is out of the way. */
  const outcome = useRef<{ id: string; result?: string[] } | null>(null);
  const [you, setYou] = useState<Whereabouts>({ x: 0, z: 0, heading: 0, rides: [] });

  useEffect(() => {
    let gone = false;
    (async () => {
      const css = getComputedStyle(document.documentElement);
      const font = (name: string) => css.getPropertyValue(`--font-${name}`).trim();
      const fonts = { script: font("script"), sans: font("sans"), deco: font("deco"), block: font("block") };
      // The signs are painted with these, so they have to be here first.
      const [{ createGame }] = await Promise.all([
        import("./world/game"),
        ...Object.entries(fonts).map(([k, f]) => document.fonts.load(`${k === "sans" ? 700 : 400} 40px ${f}`).catch(() => null)),
      ]);
      if (gone || !canvas.current) return;
      const g = createGame(canvas.current, {
        fonts,
        reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
        onPrompt: setPrompt,
        onBowl: setBowling,
        onEnter: (id) => enterRef.current(id),
        onLeave: () => leaveRef.current(),
        onPlay: (id) => {
          setSpeech(null);
          setOpen({ kind: "play", id });
        },
        onSay: (who, text) => setSpeech({ who, text }),
        onFlamingo: (n) => {
          setFound(n);
          setSpeech({
            who: n === TOTAL ? "That’s all of them!" : "Flamingo!",
            text:
              n === TOTAL
                ? "Your hair is now the tallest thing on the block, so we put lights on it."
                : n === 1
                  ? `One down, ${TOTAL - 1} to go. Every one you find makes your hair a little higher.`
                  : `${n} of ${TOTAL}. Look at that hair.`,
          });
        },
        onArrive: () => {
          setStage("walking");
          setHelp(true);
        },
      });
      game.current = g;
      await g.ready;
      if (gone) return;
      if (new URLSearchParams(location.search).has("debug")) (window as unknown as { hampden?: Game }).hampden = g;
      setStage("ready");
    })().catch((error) => {
      console.error(error);
      if (!gone) setStage("unsupported");
    });
    return () => {
      gone = true;
      game.current?.dispose();
      game.current = null;
    };
  }, []);

  useEffect(() => game.current?.setPaused(open !== null), [open]);
  useEffect(() => {
    if (!speech) return;
    const t = window.setTimeout(() => setSpeech(null), 3500 + speech.text.length * 55);
    return () => window.clearTimeout(t);
  }, [speech]);
  useEffect(() => {
    if (!help) return;
    const t = window.setTimeout(() => setHelp(false), 9000);
    return () => window.clearTimeout(t);
  }, [help]);

  const close = useCallback(() => {
    setOpen(null);
    if (outcome.current) game.current?.finish(outcome.current.id, outcome.current.result);
    outcome.current = null;
  }, []);
  /** Goes dark, moves you, and comes back up. */
  const cut = (move: () => void) => {
    setOpen(null);
    setSpeech(null);
    setHelp(false);
    setFade(true);
    window.setTimeout(() => {
      move();
      setInside(game.current?.inside() ?? null);
      setFade(false);
    }, 260);
  };
  const go = (id: string) => cut(() => game.current?.travel(id));
  const enter = (id: string) =>
    cut(() => {
      if (game.current?.enter(id)) setSpeech(rooms[id].welcome);
    });
  const leave = () => cut(() => game.current?.leave());
  // The game is built once, so it reaches these through a ref.
  const enterRef = useRef(enter);
  const leaveRef = useRef(leave);
  useEffect(() => {
    enterRef.current = enter;
    leaveRef.current = leave;
  });

  const walking = stage === "walking";
  const [bowling, setBowling] = useState(false);

  return (
    <main className="world" data-stage={stage}>
      <canvas ref={canvas} aria-label="A 3D street in Hampden, Baltimore. Every project is also listed under Projects." role="img" />
      <div className={fade ? "fade on" : "fade"} aria-hidden="true" />

      {!walking && (
        <section className="title" aria-hidden={stage === "arriving"} inert={stage === "arriving"}>
          <h1 className="script">{studio.name}</h1>
          <p className="lede">{studio.headline}</p>
          {stage === "unsupported" ? (
            <>
              <p>The 3D street needs WebGL, and this browser has it turned off. Everything is in the directory too.</p>
              <Link className="button" href="/directory">
                See the projects
              </Link>
            </>
          ) : (
            <>
              <p>
                It’s Christmas on 34th Street in Hampden, Baltimore. Some of these houses are our projects, and somebody forgot to plug in the
                lights.
              </p>
              <div className="actions">
                <button
                  type="button"
                  className="button"
                  disabled={stage !== "ready"}
                  onClick={() => {
                    setStage("arriving");
                    game.current?.start();
                  }}
                >
                  {stage === "loading" ? "Hanging the lights…" : "Turn on the lights, hon"}
                </button>
                <Link className="button quiet on-dark" href="/directory">
                  Skip to the projects
                </Link>
              </div>
              <p className="credit">
                Real streets and shops from <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>.
              </p>
            </>
          )}
        </section>
      )}

      {walking && (
        <>
          <nav className="bar" aria-label="Site">
            <span className="script brand">{studio.name}</span>
            <div className="tools">
              <button type="button" onClick={() => setOpen({ kind: "projects" })}>
                Projects
              </button>
              <button
                type="button"
                onClick={() => {
                  if (game.current) setYou({ ...game.current.where(), rides: game.current.rides() });
                  setOpen({ kind: "map" });
                }}
              >
                Map
              </button>
              <button
                type="button"
                aria-pressed={sound}
                aria-label="Sound"
                onClick={() => {
                  setSound(!sound);
                  game.current?.setSound(!sound);
                }}
              >
                <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" strokeLinejoin="round" />
                  <path d={sound ? "M15.5 9a4.5 4.5 0 010 6M18 6.5a8 8 0 010 11" : "M16 9.5l5 5M21 9.5l-5 5"} />
                </svg>
                <span className="wide-only">{sound ? "Sound on" : "Sound off"}</span>
              </button>
            </div>
          </nav>
          {inside ? (
            <div className="tools here">
              <button type="button" onClick={() => setOpen({ kind: "house", id: inside })}>
                About {nameOf(inside)}
              </button>
              <button type="button" onClick={leave}>
                Go outside
              </button>
            </div>
          ) : (
            <p className="tally" aria-label={`${found} of ${TOTAL} flamingos found`}>
              <svg viewBox="0 0 24 30" width="20" height="25" aria-hidden="true">
                <path d="M17 4.5c-1.6-2.6-5.4-1.6-5 1.6.3 2.4 3.4 3.8 2.6 7" fill="none" stroke="#ff7fb4" strokeWidth="2.4" strokeLinecap="round" />
                <path d="M16.4 3.4l4 2.6-1.4 1.6-3-1.6z" fill="#fff6e4" />
                <ellipse cx="9.8" cy="15" rx="6.8" ry="4.4" fill="#ff7fb4" />
                <path d="M9 19v10M11.6 19v10" stroke="#ff7fb4" strokeWidth="1.3" />
              </svg>
              {found} of {TOTAL}
            </p>
          )}

          <div className="lower">
            <div aria-live="polite">
              {speech ? (
                <div className="speech" key={speech.text}>
                  <strong>{speech.who}</strong>
                  <p>{speech.text}</p>
                </div>
              ) : (
                help && (
                  <div className="speech">
                    <strong>Walk around, hon</strong>
                    <p className="for-touch">Use the stick, or tap where you want to go. Drag to look around.</p>
                    <p className="for-mouse">Arrow keys or WASD to walk, Shift to hurry, drag to look. Or click where you want to go.</p>
                  </div>
                )
              )}
            </div>
            {(prompt || bowling) && (
              <div className="actions">
                {prompt && (
                  <button type="button" className="button act" onClick={() => game.current?.interact()}>
                    {prompt.label}
                    <kbd className="for-mouse">E</kbd>
                  </button>
                )}
                {bowling && (
                  <button type="button" className="button quiet on-dark" onClick={() => game.current?.leaveLane()}>
                    Quit
                  </button>
                )}
              </div>
            )}
          </div>
          {!bowling && <TouchStick onChange={(x, y) => game.current?.setStick(x, y)} />}
        </>
      )}

      <House id={open?.kind === "house" ? open.id : null} inside={inside} onClose={close} onGo={go} onEnter={enter} />
      <Toy id={open?.kind === "play" ? open.id : null} onClose={close} onDone={(id, result) => (outcome.current = { id, result })} />
      <Sheet open={open?.kind === "projects"} onClose={close} title="Projects">
        <Directory onWalk={go} onEnter={enter} />
      </Sheet>
      <Sheet open={open?.kind === "map"} onClose={close} title="Hampden" wide>
        <Suspense>{open?.kind === "map" && <HampdenMap you={you} onGo={go} />}</Suspense>
      </Sheet>
      <noscript>
        <p className="noscript">
          The 3D street needs JavaScript. <a href="/directory">See the projects</a> instead.
        </p>
      </noscript>
    </main>
  );
}

const nameOf = (id: string) => [...projects, studio].find((p) => p.id === id)?.name ?? "this house";

/** Whatever there is to play with in the room. It starts fresh every time. */
function Toy({ id, onClose, onDone }: { id: string | null; onClose: () => void; onDone: (id: string, result?: string[]) => void }) {
  const [shown, setShown] = useState(id);
  const [round, setRound] = useState(0);
  if (id !== shown) {
    setShown(id);
    if (id) setRound(round + 1);
  }
  const toy = shown ? games[shown] : null;
  return (
    <Sheet open={id !== null} onClose={onClose} title={toy?.title ?? ""}>
      {toy && shown && <toy.Game key={round} onClose={onClose} onDone={(result) => onDone(shown, result)} />}
    </Sheet>
  );
}

function House({
  id,
  inside,
  onClose,
  onGo,
  onEnter,
}: {
  id: string | null;
  inside: string | null;
  onClose: () => void;
  onGo: (id: string) => void;
  onEnter: (id: string) => void;
}) {
  // Keep the last house on screen while the sheet closes.
  const [shown, setShown] = useState(id);
  if (id && id !== shown) setShown(id);
  const project = projects.find((p) => p.id === shown);
  const next = ROUTE[(ROUTE.indexOf(shown ?? "") + 1) % ROUTE.length];
  const title = project?.name ?? (shown === studio.id ? studio.name : vacancy.name);

  return (
    <Sheet open={id !== null} onClose={onClose} title={title}>
      {project && (
        <>
          <p className="status">{project.status}</p>
          <p className="lede">{project.description}</p>
        </>
      )}
      {shown === studio.id && (
        <>
          <p className="lede">{studio.description}</p>
          <p>
            {studio.about} <a href={studio.founderUrl}>More about Nathaniel</a>
          </p>
          <p>{studio.formstone}</p>
        </>
      )}
      {shown === vacancy.id && <p className="lede">{vacancy.description}</p>}
      <div className="actions">
        {project?.link && (
          <a className="button" href={project.link.href}>
            {project.link.label}
          </a>
        )}
        {(shown === studio.id || shown === vacancy.id) && (
          <a className="button" href={`mailto:${studio.email}`}>
            Email {studio.email}
          </a>
        )}
        <button type="button" className={project && !project.link ? "button" : "button quiet"} onClick={() => (inside ? onEnter : onGo)(next)}>
          Next house
        </button>
        <button type="button" className="button quiet" onClick={onClose}>
          {inside ? "Stay a while" : "Keep walking"}
        </button>
      </div>
    </Sheet>
  );
}
