import { AVENUE_Z, CROSS, STOPS, STREETS, TOWER } from "./world/layout";

type Props = { you: { x: number; z: number; heading: number }; onGo: (id: string) => void };

/** The whole neighborhood, with everything you can visit. */
export function HampdenMap({ you, onGo }: Props) {
  return (
    <>
      <svg className="map" viewBox="-256 -166 336 196" role="img" aria-label="Map of Hampden from Falls Road to Keswick Road">
        <rect x="-256" y="-166" width="336" height="196" fill="#24513f" />
        <rect x="-234" y="-145" width="292" height="170" fill="#c9bda6" />
        {STREETS.map((s) => (
          <g key={s.name}>
            <line x1="-238" x2="62" y1={s.z} y2={s.z} stroke="#fff6e4" strokeWidth={s.z === AVENUE_Z ? 14 : 12} />
            <text x="-194" y={s.z + 3.2} textAnchor="middle">
              {s.name}
            </text>
          </g>
        ))}
        {CROSS.map((c) => (
          <g key={c.name}>
            <line x1={c.x} x2={c.x} y1="-146" y2="26" stroke="#fff6e4" strokeWidth="12" />
            <text transform={`translate(${c.x + 3.2} -22) rotate(-90)`} textAnchor="middle">
              {c.name}
            </text>
          </g>
        ))}
        <line x1="-56" x2="56" y1="0" y2="0" stroke="#ffc93c" strokeWidth="12" />
        <line x1="-56" x2="56" y1="0" y2="0" stroke="#c2313f" strokeWidth="2.4" strokeDasharray="0 6" strokeLinecap="round" />
        <circle cx={TOWER.x} cy={TOWER.z} r="5" fill="#a8443a" />
        {STOPS.map((s) => (
          <circle key={s.id} cx={s.x} cy={s.z} r="4" fill={s.kind === "project" ? "#d8528c" : "#1b6b66"} stroke="#fff" strokeWidth="1.2" />
        ))}
        <g transform={`translate(${you.x} ${you.z}) rotate(${180 - (you.heading * 180) / Math.PI})`}>
          <path d="M0 -8 L5.5 6 L0 3 L-5.5 6 Z" fill="#26408f" stroke="#fff" strokeWidth="1.4" />
        </g>
      </svg>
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
      </div>
    </>
  );
}
