import { Light, Limb, OUT_W, P, Shape, torsoBox, type HeroSpec, type Joints, type Paint } from './heroRig';

// Quyền Vàng (11/12/2026): strong and broad-shouldered, bare arms, an open yellow vest over the
// chest, a red sash with a knot, dark trousers, a small hair bun with a yellow head band, white wraps
// on the fists. Blow: a heavy straight punch.

const C = {
  skin: '#e0a878',
  skinDark: '#c98d5e',
  hair: '#1f1a24',
  vest: '#e3a21a',
  vestDark: '#b97f0f',
  sash: '#c2362f',
  trousers: '#3b3550',
  wrap: '#f4efe2',
  band: '#f0b429',
};

function torso(j: Joints, pal: Paint) {
  const b = QUYEN_VANG.body;
  const t = torsoBox(j, b, 13, 9.5, -42);
  const sash = [t.at(-10.2, -48), t.at(10.4, -48), t.at(10.2, -41), t.at(-10, -41)];
  return (
    <g>
      <Shape d={`M${P(t.tl)} L${P(t.tr)} Q${P(t.at(13, -60))} ${P(t.br)} L${P(t.bl)} Q${P(t.at(-13, -60))} ${P(t.tl)} Z`} fill={C.skin} pal={pal} />
      {!pal.lite && <path d={`M${P(t.at(-6, -64))} Q${P(t.at(-1, -60))} ${P(t.at(0, -64))} M${P(t.at(1, -64))} Q${P(t.at(6, -60))} ${P(t.at(9, -64))}`} fill="none" stroke={pal.c(C.skinDark)} strokeWidth={1} />}
      {/* The open vest: a panel on each side. */}
      <Shape d={`M${P(t.tl)} L${P(t.at(-5, -72))} L${P(t.at(-6, -48))} L${P(t.at(-10, -48))} Q${P(t.at(-13, -60))} ${P(t.tl)} Z`} fill={C.vestDark} pal={pal} />
      <Shape d={`M${P(t.tr)} L${P(t.at(7.5, -72))} L${P(t.at(6, -48))} L${P(t.at(10.4, -48))} Q${P(t.at(13, -60))} ${P(t.tr)} Z`} fill={C.vest} pal={pal} />
      <Light d={`M${P(t.at(9, -70))} L${P(t.at(11.5, -70))} L${P(t.at(10, -52))} L${P(t.at(8, -52))} Z`} pal={pal} />
      <Shape d={`M${P(sash[0])} L${P(sash[1])} L${P(sash[2])} L${P(sash[3])} Z`} fill={C.sash} pal={pal} />
      {!pal.lite && <Limb p={[t.at(7, -44), t.at(9, -36), t.at(8, -31)]} color={C.sash} w={2.6} pal={pal} />}
    </g>
  );
}

function headwear(j: Joints, pal: Paint) {
  const r = QUYEN_VANG.body.headR;
  const h = j.head;
  const ink = pal.c('#1d1724');
  return (
    <g>
      <circle cx={h.x - r * 0.35} cy={h.y - r * 1.15} r={r * 0.38} fill={pal.c(C.hair)} stroke={pal.out} strokeWidth={OUT_W} />
      <Shape d={`M${h.x - r * 1.02} ${h.y + r * 0.05} Q${h.x - r * 1.05} ${h.y - r * 1.1} ${h.x + r * 0.1} ${h.y - r * 1.05} Q${h.x + r * 0.95} ${h.y - r * 0.9} ${h.x + r * 0.98} ${h.y - r * 0.35} Q${h.x} ${h.y - r * 0.5} ${h.x - r * 1.02} ${h.y + r * 0.05} Z`} fill={C.hair} pal={pal} />
      <path d={`M${h.x - r * 1.02} ${h.y - r * 0.28} Q${h.x} ${h.y - r * 0.62} ${h.x + r * 1.0} ${h.y - r * 0.38}`} fill="none" stroke={pal.out} strokeWidth={3.4 + OUT_W * 2} strokeLinecap="round" />
      <path d={`M${h.x - r * 1.02} ${h.y - r * 0.28} Q${h.x} ${h.y - r * 0.62} ${h.x + r * 1.0} ${h.y - r * 0.38}`} fill="none" stroke={pal.c(C.band)} strokeWidth={3.4} strokeLinecap="round" />
      {/* Thick brows: a strong, friendly face. */}
      {j.face !== 'dizzy' && <path d={`M${h.x + r * 0.0} ${h.y - r * 0.22} l${r * 0.3} ${-r * 0.06} M${h.x + r * 0.42} ${h.y - r * 0.24} l${r * 0.32} ${r * 0.02}`} stroke={ink} strokeWidth={1.8} strokeLinecap="round" />}
    </g>
  );
}

/** White wraps on the fists. */
function front(j: Joints, pal: Paint) {
  const r = QUYEN_VANG.body.handR;
  return (
    <g>
      {[j.handF, j.handB].map((h, i) => (
        <path key={i} d={`M${h.x - r * 0.95} ${h.y + r * 0.2} A${r} ${r} 0 0 0 ${h.x + r * 0.95} ${h.y + r * 0.2}`} fill="none" stroke={pal.c(C.wrap)} strokeWidth={2.2} opacity={i ? 0.85 : 1} />
      ))}
    </g>
  );
}

export const QUYEN_VANG: HeroSpec = {
  body: { hipY: -44, shoulderY: -72, headY: -86, headR: 11, shoulderF: 9, shoulderB: -10, thigh: 22.5, shin: 22, upper: 15, fore: 15, legW: 9.6, armW: 8.6, skin: C.skin, sleeve: C.skin, leg: C.trousers, shoe: '#2a2030', hair: C.hair, handR: 5 },
  poses: {
    idle: { lean: 6, crouch: 3, footF: { x: 16, y: 0 }, footB: { x: -16, y: 0 }, handF: { x: 22, y: -72 }, handB: { x: 10, y: -66 }, face: 'calm', weapon: 0 },
    attack: { lean: 14, crouch: 4, footF: { x: 24, y: 0 }, footB: { x: -22, y: 0 }, handF: { x: 46, y: -72 }, handB: { x: 2, y: -62 }, face: 'fierce', weapon: 0 },
    hit: { lean: -14, footF: { x: 8, y: 0 }, footB: { x: -16, y: 0 }, handF: { x: 8, y: -92 }, handB: { x: -22, y: -80 }, face: 'ouch', weapon: 0 },
    win: { lean: 0, footF: { x: 14, y: 0 }, footB: { x: -14, y: 0 }, handF: { x: 22, y: -100 }, handB: { x: -20, y: -100 }, face: 'joy', weapon: 0 },
    fall: { lean: -8, footF: { x: 12, y: 0 }, footB: { x: -14, y: 0 }, handF: { x: 22, y: -50 }, handB: { x: -20, y: -46 }, face: 'dizzy', weapon: 0 },
  },
  torso,
  headwear,
  front,
};
