import type { FishSpecies } from '../fishCatalog';
import { useSvgId } from '../stageKit';

// The game's own fish (03/12/2026), drawn in SVG: one body shape, each species with its own colours
// and pattern. Faces right, centred on (0, 0); `len` is half the body length.

export function FishArt({ species, len, shadow }: { species: Pick<FishSpecies, 'body' | 'fin' | 'belly' | 'pattern'>; len: number; shadow?: boolean }) {
  const h = len * 0.55;
  const clip = useSvgId('fa');
  const body = `M${len} 0 C${len * 0.7} ${-h * 1.15} ${-len * 0.55} ${-h * 1.05} ${-len * 0.8} 0 C${-len * 0.55} ${h * 1.05} ${len * 0.7} ${h * 1.15} ${len} 0 Z`;
  if (shadow) {
    return (
      <g opacity=".55">
        <path d={`M${-len * 0.7} 0 L${-len * 1.3} ${-h * 0.85} L${-len * 1.15} 0 L${-len * 1.3} ${h * 0.85} Z`} fill="#082f49" />
        <path d={body} fill="#082f49" />
      </g>
    );
  }
  return (
    <g>
      {/* tail and fins */}
      <path d={`M${-len * 0.7} 0 L${-len * 1.32} ${-h * 0.95} Q${-len * 1.12} 0 ${-len * 1.32} ${h * 0.95} Z`} fill={species.fin} />
      <path d={`M${-len * 0.25} ${-h * 0.9} Q${len * 0.05} ${-h * 1.75} ${len * 0.35} ${-h * 0.92} Z`} fill={species.fin} />
      <path d={`M${-len * 0.05} ${h * 0.85} Q${len * 0.15} ${h * 1.45} ${len * 0.35} ${h * 0.82} Z`} fill={species.fin} opacity=".85" />
      <clipPath id={clip}>
        <path d={body} />
      </clipPath>
      <path d={body} fill={species.body} />
      <g clipPath={`url(#${clip})`}>
        <ellipse cx={len * 0.05} cy={h * 0.75} rx={len * 0.95} ry={h * 0.55} fill={species.belly} opacity=".9" />
        {species.pattern === 'stripes' &&
          [-0.45, -0.1, 0.25].map((x) => <rect key={x} x={len * x} y={-h * 1.2} width={len * 0.12} height={h * 2.4} fill={species.fin} opacity=".55" transform={`rotate(12 ${len * x} 0)`} />)}
        {species.pattern === 'spots' &&
          [
            [-0.4, -0.35],
            [-0.05, -0.55],
            [0.25, -0.3],
            [-0.2, 0.05],
          ].map(([x, y]) => <circle key={`${x}${y}`} cx={len * x} cy={h * y} r={len * 0.08} fill={species.fin} opacity=".6" />)}
        {species.pattern === 'scales' &&
          [-0.5, -0.25, 0, 0.25].flatMap((x) =>
            [-0.45, -0.05].map((y) => <path key={`${x}${y}`} d={`M${len * x} ${h * y} q${len * 0.1} ${h * 0.3} ${len * 0.2} 0`} fill="none" stroke={species.fin} strokeWidth={Math.max(0.8, len * 0.025)} opacity=".6" />),
          )}
        {species.pattern === 'stars' &&
          [
            [-0.45, -0.3],
            [-0.1, -0.6],
            [0.2, -0.25],
            [-0.25, 0.15],
          ].map(([x, y]) => <path key={`${x}${y}`} d={star(len * x, h * y, len * 0.09)} fill="#fde68a" />)}
      </g>
      {/* gill and eye */}
      <path d={`M${len * 0.48} ${-h * 0.55} Q${len * 0.36} 0 ${len * 0.48} ${h * 0.55}`} fill="none" stroke={species.fin} strokeWidth={Math.max(0.8, len * 0.03)} opacity=".7" />
      <circle cx={len * 0.68} cy={-h * 0.22} r={Math.max(1.4, len * 0.1)} fill="#f8fafc" />
      <circle cx={len * 0.7} cy={-h * 0.22} r={Math.max(0.9, len * 0.055)} fill="#0f172a" />
    </g>
  );
}

function star(cx: number, cy: number, r: number) {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const rr = i % 2 ? r * 0.45 : r;
    pts.push(`${(cx + Math.cos(a) * rr).toFixed(2)} ${(cy + Math.sin(a) * rr).toFixed(2)}`);
  }
  return `M${pts.join(' L')} Z`;
}
