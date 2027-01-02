// Cắm Cờ Đồng Làng's card on the home page (Chiếm Ô PR 3): the village field drawn small and still,
// as one hand-written SVG: the bamboo hedge, the communal house's roof, a 6 × 6 field of paddies
// with the two teams' flags and a watch tower, the canal. Nothing is loaded from outside; no text
// inside the picture (the card's words are below it).

const BLUE = { flag: '#2f4b8f', rice: '#a5b4fc', edge: '#1e3a8a' };
const RED = { flag: '#c2362f', rice: '#fca5a5', edge: '#991b1b' };
/** Who owns each paddy on the card: 0 the student's team, 1 Bạn Máy's, null water. */
const OWNERS: (0 | 1 | null)[] = [
  0, 0, 0, null, null, null,
  0, 0, null, null, 1, null,
  0, null, null, null, 1, 1,
  null, 0, null, null, 1, 1,
  null, null, null, 1, 1, 1,
  null, null, 1, 1, 1, 1,
];
const CELL = 30;
const GAP = 3;
const LEFT = 200 - (6 * CELL + 5 * GAP) / 2;
const TOP = 92;

export default function FieldClaimCardArt() {
  return (
    <div className="absolute inset-0 overflow-hidden bg-[#6fa35a]" aria-hidden data-field-claim-card-art>
      <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full">
        <rect width="400" height="300" fill="#6fa35a" />
        <g fill="#80b46a" opacity=".7">
          <ellipse cx="60" cy="170" rx="70" ry="30" />
          <ellipse cx="350" cy="120" rx="70" ry="30" />
        </g>
        <rect x="0" y="0" width="400" height="44" fill="#3f7a3c" />
        {Array.from({ length: 22 }, (_, i) => (
          <ellipse key={i} cx={i * 19 + 6} cy={40 + (i % 3) * 3} rx="16" ry="11" fill={i % 2 ? '#4f8f45' : '#2f6b33'} />
        ))}
        <g transform="translate(22 52)">
          <rect x="0" y="0" width="70" height="34" rx="4" fill="#b45d3c" />
          <path d="M0 17 H70" stroke="#8a3f26" strokeWidth="3" />
          <rect x="27" y="12" width="16" height="10" fill="#f2d38b" />
        </g>
        <rect x={LEFT - 6} y={TOP - 6} width={6 * CELL + 5 * GAP + 12} height={6 * CELL + 5 * GAP + 12} rx="8" fill="#8a6a3f" />
        {OWNERS.map((o, i) => {
          const x = LEFT + (i % 6) * (CELL + GAP);
          const y = TOP + Math.floor(i / 6) * (CELL + GAP);
          const look = o === 0 ? BLUE : o === 1 ? RED : null;
          return (
            <g key={i} transform={`translate(${x} ${y})`}>
              <rect width={CELL} height={CELL} rx="4" fill={look ? look.edge : '#8a6a3f'} />
              <rect x="2" y="2" width={CELL - 4} height={CELL - 4} rx="3" fill={look ? look.rice : '#7cc4d8'} />
              {look && (i === 0 || i === 35) && <path d="M8 26 V10 M22 26 V10 M6 11 Q15 4 24 11" stroke="#78350f" strokeWidth="2.4" fill="none" />}
              {look && i !== 0 && i !== 35 && i % 4 === 1 && (
                <g>
                  <path d="M12 27 V7" stroke="#1f2937" strokeWidth="1.6" />
                  <path d="M13 7 H24 L21 11 L24 15 H13 Z" fill={look.flag} stroke="#1f2937" strokeWidth="1" />
                </g>
              )}
            </g>
          );
        })}
        <g transform={`translate(${LEFT + 2 * (CELL + GAP)} ${TOP + CELL + GAP})`}>
          <path d="M8 28 L11 12 M22 28 L19 12" stroke="#78350f" strokeWidth="2.4" />
          <path d="M6 13 L15 4 L24 13 Z" fill="#e8c26b" stroke="#92400e" strokeWidth="1.6" />
        </g>
        <rect x="0" y="282" width="400" height="18" fill="#4b9fb8" />
        <path d="M0 284 Q100 278 200 284 T400 284" stroke="#c9e7ef" strokeWidth="2" fill="none" opacity=".7" />
        <g transform="translate(350 70)">
          <path d="M0 -14 L11 0 L0 14 L-11 0 Z" fill="#f97316" stroke="#7c2d12" strokeWidth="1.5" />
          <path d="M0 14 q-8 12 3 22" stroke="#7c2d12" strokeWidth="1.2" fill="none" />
        </g>
      </svg>
    </div>
  );
}
