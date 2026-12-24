import { RACE_URL, RIDES } from "@/lib/race";
import { map } from "./world/map";
import { STOPS } from "./world/layout";

type Props = { you: { x: number; z: number; heading: number; rides: { id: string; x: number; z: number }[] }; onGo: (id: string) => void };

const [X0, Z0, X1, Z1] = map.bounds;
const ring = (p: number[]) => `M${p.join(" ")}Z`;
const inside = (p: number[]) => p[0] > X0 && p[0] < X1 && p[1] > Z0 && p[1] < Z1;
const roads = map.streets.map((s) => ({ ...s, d: `M${s.p.join(" ")}` }));
const houses = map.buildings.filter((b) => inside(b.p) && !b.s).map((b) => ring(b.p)).join("");
const shops = map.buildings.filter((b) => b.s).map((b) => ring(b.p)).join("");
const lit = [...map.lots.north, ...map.lots.south].map((i) => ring(map.buildings[i].p)).join("");

/** Real positions, in decimetres, with the text turned to follow each street. */
const LABELS: [text: string, x: number, z: number, turn: number][] = [
  ["The Avenue (W 36th St)", -2200, -2745, -2],
  ["W 34th St", -1750, 85, -3],
  ["Falls Rd", -5290, -1330, 77],
  ["Roland Ave", -3470, -1300, 87],
  ["Chestnut Ave", -648, -1120, 87],
  ["Keswick Rd", 535, -1500, 87],
  ["W 33rd St", -1750, 1560, 0],
  ["W 37th St", -2100, -4610, -3],
];

/** The whole neighborhood, with everything you can visit. */
export function HampdenMap({ you, onGo }: Props) {
  return (
    <>
      <svg className="map" viewBox={`${X0} ${Z0} ${X1 - X0} ${Z1 - Z0}`} role="img" aria-label="Map of Hampden from Falls Road to Beech Avenue">
        <rect x={X0} y={Z0} width={X1 - X0} height={Z1 - Z0} fill="#e6d9c0" />
        {roads.map((s, i) => (
          <path key={i} d={s.d} fill="none" stroke="#fffaf0" strokeWidth={s.w + 34} strokeLinejoin="round" />
        ))}
        <path d={houses} fill="#c39a86" />
        <path d={shops} fill="#1b8a82" />
        <path d={lit} fill="#c2313f" />
        {LABELS.map(([text, x, z, turn]) => (
          <text key={text} transform={`translate(${x} ${z}) rotate(${turn})`} textAnchor="middle" dy="42">
            {text}
          </text>
        ))}
        {STOPS.map((s) => (
          <circle key={s.id} cx={s.x * 10} cy={s.z * 10} r={s.kind === "project" ? 52 : 80} fill={s.kind === "project" ? "#ffc93c" : "#1b6b66"} stroke="#fff" strokeWidth="18" />
        ))}
        {you.rides.map((r) => (
          <circle key={r.id} cx={r.x * 10} cy={r.z * 10} r="62" fill="#ff5fa2" stroke="#fff" strokeWidth="18" />
        ))}
        <g transform={`translate(${you.x * 10} ${you.z * 10}) rotate(${180 - (you.heading * 180) / Math.PI})`}>
          <path d="M0 -190 L130 140 L0 66 L-130 140 Z" fill="#26408f" stroke="#fff" strokeWidth="30" strokeLinejoin="round" />
        </g>
      </svg>
      <p className="credit">
        Map data © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>, via{" "}
        <a href="https://docs.overturemaps.org/attribution/">Overture Maps</a>. Hair, lights and flamingos added.
      </p>
      <div className="stops">
        {(["project", "place"] as const).map((kind) => (
          <section key={kind}>
            <h3>{kind === "project" ? "Houses on 34th Street" : "Around Hampden"}</h3>
            <ul>
              {STOPS.filter((s) => s.kind === kind).map((s) => (
                <li key={s.id}>
                  <button type="button" className={`stop ${kind}`} onClick={() => onGo(s.id)}>
                    {s.label}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <section>
          <h3>Out for a ride</h3>
          <ul>
            {RIDES.map((r) => (
              <li key={r.id}>
                <button type="button" className="stop ride" onClick={() => onGo(r.id)}>
                  Hop on {r.name}
                </button>
              </li>
            ))}
          </ul>
          <p className="credit">
            Our salute to the sculptures of the <a href={RACE_URL}>Baltimore Kinetic Sculpture Race</a>, which the American Visionary Art Museum
            holds every May. They’re drawn from descriptions, and the rowhouse is our own.
          </p>
        </section>
      </div>
    </>
  );
}
