import { Light, Limb, OUT_W, P, Shape, along, torsoBox, type HeroSpec, type Joints, type Paint, type Pt } from './heroRig';

// Thương Đỏ (11/12/2026): tall and long-limbed, a short red jacket with a dark belt, brown trousers
// with cream leg wraps, a red scarf tied round the head with two long tails, a long wooden spear
// with a leaf blade and a red tuft. Blow: a lunge and a thrust forward.

const C = {
  skin: '#e9b98d',
  hair: '#1f1a24',
  jacket: '#c2362f',
  belt: '#4a2a1e',
  trousers: '#6a4630',
  wrap: '#efe3c8',
  scarf: '#d9342b',
  shaft: '#8a5a32',
  blade: '#e6edf7',
  tuft: '#e8453a',
};

function torso(j: Joints, pal: Paint) {
  const b = THUONG_DO.body;
  const t = torsoBox(j, b, 7.5, 8.5, -51);
  const belt = [t.at(-8.6, -58), t.at(8.8, -58), t.at(8.8, -53.5), t.at(-8.6, -53.5)];
  return (
    <g>
      <Shape d={`M${P(t.tl)} L${P(t.tr)} L${P(t.br)} L${P(t.bl)} Z`} fill={C.jacket} pal={pal} />
      <Light d={`M${P(t.at(1.5, -84))} L${P(t.at(5.5, -84))} L${P(t.at(5.5, -60))} L${P(t.at(1.5, -60))} Z`} pal={pal} />
      <path d={`M${P(t.at(4, -86))} L${P(t.at(4, -52))}`} stroke={pal.out} strokeWidth={1.1} />
      <Shape d={`M${P(belt[0])} L${P(belt[1])} L${P(belt[2])} L${P(belt[3])} Z`} fill={C.belt} pal={pal} />
    </g>
  );
}

/** Cream leg wraps on the lower legs. */
function shins(j: Joints, pal: Paint) {
  const part = (k: Pt, f: Pt, a: number, z: number) => [{ x: k.x + (f.x - k.x) * a, y: k.y + (f.y - k.y) * a }, { x: k.x + (f.x - k.x) * z, y: k.y + (f.y - k.y) * z }];
  const w = THUONG_DO.body.legW;
  return (
    <g>
      {[
        [j.kneeB, j.footB],
        [j.kneeF, j.footF],
      ].map(([k, f], i) => (
        <g key={i}>
          <Limb p={part(k, f, 0.25, 0.86)} color={C.wrap} w={w - 0.6} pal={pal} />
          {!pal.lite &&
            [0.4, 0.55, 0.7].map((a) => {
              const [p] = part(k, f, a, a);
              return <line key={a} x1={p.x - w * 0.45} y1={p.y - 0.8} x2={p.x + w * 0.45} y2={p.y + 0.8} stroke={pal.c('#bfae8a')} strokeWidth={0.8} />;
            })}
        </g>
      ))}
    </g>
  );
}

function headwear(j: Joints, pal: Paint) {
  const r = THUONG_DO.body.headR;
  const h = j.head;
  const knot = { x: h.x - r * 0.95, y: h.y - r * 0.35 };
  return (
    <g>
      {/* The two long tails of the scarf, then the scarf over the top of the head. */}
      <Limb p={[knot, { x: knot.x - r * 0.9, y: knot.y + r * 0.2 }, { x: knot.x - r * 1.6, y: knot.y + r * 0.9 }, { x: knot.x - r * 1.9, y: knot.y + r * 1.8 }]} color={C.scarf} w={3.2} pal={pal} />
      <Limb p={[knot, { x: knot.x - r * 1.1, y: knot.y - r * 0.15 }, { x: knot.x - r * 2.1, y: knot.y + r * 0.3 }]} color={C.scarf} w={2.8} pal={pal} />
      <Shape d={`M${h.x - r * 1.08} ${h.y - r * 0.05} Q${h.x - r * 1.15} ${h.y - r * 1.25} ${h.x + r * 0.05} ${h.y - r * 1.2} Q${h.x + r * 1.05} ${h.y - r * 1.05} ${h.x + r * 1.05} ${h.y - r * 0.4} Q${h.x} ${h.y - r * 0.6} ${h.x - r * 1.08} ${h.y - r * 0.05} Z`} fill={C.scarf} pal={pal} />
      <circle cx={knot.x} cy={knot.y} r={2.6} fill={pal.c(C.scarf)} stroke={pal.out} strokeWidth={OUT_W} />
      {!pal.lite && <path d={`M${h.x - r * 0.6} ${h.y - r * 0.9} Q${h.x} ${h.y - r * 1.1} ${h.x + r * 0.6} ${h.y - r * 0.85}`} stroke="rgba(255,255,255,.35)" strokeWidth={1.4} fill="none" />}
    </g>
  );
}

function weapon(j: Joints, pal: Paint) {
  const w = j.weapon;
  const butt = along(j.handF, w + 180, 56);
  const base = along(j.handF, w, 64);
  const tip = along(j.handF, w, 80);
  const side = (d: number, s: number, wid: number) => along(along(j.handF, w, d), w + 90 * s, wid);
  return (
    <g data-weapon="giao">
      <Limb p={[butt, base]} color={C.shaft} w={2.6} pal={pal} />
      <Shape d={`M${P(base)} Q${P(side(70, 1, 4.2))} ${P(tip)} Q${P(side(70, -1, 4.2))} ${P(base)} Z`} fill={C.blade} pal={pal} />
      {!pal.lite && <path d={`M${P(along(j.handF, w, 66))} L${P(along(j.handF, w, 77))}`} stroke="#fff" strokeWidth={0.8} />}
      {/* The red tuft hangs under the blade. */}
      <path d={`M${P(side(62, 1, 1.5))} q-2 6 1 9 q1 -4 3 -1 q0 -6 -2 -8 Z`} fill={pal.c(C.tuft)} stroke={pal.out} strokeWidth={OUT_W * 0.8} strokeLinejoin="round" />
    </g>
  );
}

export const THUONG_DO: HeroSpec = {
  body: { hipY: -58, shoulderY: -86, headY: -99, headR: 10, shoulderF: 3, shoulderB: -4.5, thigh: 29, shin: 29, upper: 17, fore: 16, legW: 6.6, armW: 5.4, skin: C.skin, sleeve: C.jacket, leg: C.trousers, shoe: '#2d2018', hair: C.hair, handR: 3.2 },
  poses: {
    idle: { lean: 2, footF: { x: 10, y: 0 }, footB: { x: -10, y: 0 }, handF: { x: 13, y: -62 }, handB: { x: 13, y: -84 }, face: 'calm', weapon: -90 },
    attack: { lean: 18, crouch: 5, footF: { x: 36, y: 0 }, footB: { x: -30, y: 0 }, handF: { x: 36, y: -70 }, handB: { x: 8, y: -70 }, face: 'fierce', weapon: -2 },
    hit: { lean: -15, footF: { x: 8, y: 0 }, footB: { x: -16, y: 0 }, handF: { x: 2, y: -96 }, handB: { x: -16, y: -80 }, face: 'ouch', weapon: -118 },
    win: { lean: 0, footF: { x: 10, y: 0 }, footB: { x: -10, y: 0 }, handF: { x: 16, y: -114 }, handB: { x: -12, y: -112 }, face: 'joy', weapon: -6 },
    fall: { lean: -8, footF: { x: 10, y: 0 }, footB: { x: -12, y: 0 }, handF: { x: 18, y: -60 }, handB: { x: -14, y: -54 }, face: 'dizzy', weapon: 22 },
  },
  torso,
  headwear,
  weapon,
  shins,
};
