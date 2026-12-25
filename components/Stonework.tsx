const TONES = ["#c4a67d", "#8b8178", "#a69882", "#9b9b82", "#b8a88a", "#a39a8c", "#d2bd98"];
const ROWS = [
  [58, 84, 46, 96, 62, 74, 52, 88, 40],
  [90, 50, 78, 60, 86, 44, 92, 56, 44],
];

/** A course of Formstone along the top of a panel. */
export function Stonework() {
  return (
    <svg className="stonework" viewBox="0 0 600 56" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="600" height="56" fill="#d9d1c2" />
      {ROWS.flatMap((row, y) => {
        let x = 0;
        return row.map((w, i) => {
          const stone = (
            <g key={`${y}-${i}`} transform={`translate(${x + 1.5} ${y * 28 + 1.5})`}>
              <rect width={w - 3} height="25" rx="5" fill={TONES[(i * 3 + y * 2) % TONES.length]} />
              <rect x="5" y="2" width={w - 13} height="2.5" rx="1" fill="#fff" opacity=".25" />
              <rect x="5" y="20.5" width={w - 13} height="2.5" rx="1" fill="#2b1a2a" opacity=".22" />
            </g>
          );
          x += w;
          return stone;
        });
      })}
    </svg>
  );
}
