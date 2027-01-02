import { Light, Limb, OUT_W, P, Shape, along, torsoBox, turn, type HeroSpec, type Joints, type Paint } from './heroRig';
import { round2 } from '../../svgNum';

// Cung Xanh (11/12/2026): short and quick, a green tunic with a leather strap, khaki trousers rolled
// at the shin, a conical leaf hat (nón lá) with a red chin cord, a quiver on the back, a wooden bow.
// Blow: an arrow that flies with a trail.

const C = {
  skin: '#f1c08f',
  hair: '#2b2230',
  tunic: '#2f8a4c',
  strap: '#7a4b2a',
  trousers: '#a88757',
  hat: '#f0dc9c',
  hatRib: '#c7ab62',
  cord: '#c2362f',
  quiver: '#8a5a32',
  feather: '#f6f1e4',
  featherTip: '#d64545',
  bow: '#8a5a32',
  string: '#f5f0e0',
};

function torso(j: Joints, pal: Paint) {
  const b = CUNG_XANH.body;
  const t = torsoBox(j, b, 7.5, 9, -29);
  return (
    <g>
      <Shape d={`M${P(t.tl)} L${P(t.tr)} Q${P(t.at(9.5, -40))} ${P(t.br)} L${P(t.bl)} Q${P(t.at(-9.5, -40))} ${P(t.tl)} Z`} fill={C.tunic} pal={pal} />
      <Light d={`M${P(t.at(1.5, -55))} L${P(t.at(5, -55))} L${P(t.at(5.5, -40))} L${P(t.at(2, -40))} Z`} pal={pal} />
      {/* The quiver strap across the chest, and the belt. */}
      <Limb p={[t.at(5.5, -56), t.at(-7, -36)]} color={C.strap} w={2.4} pal={pal} />
      <Limb p={[t.at(-8.8, -35.5), t.at(9, -35.5)]} color={C.strap} w={2.2} pal={pal} />
    </g>
  );
}

function back(j: Joints, pal: Paint) {
  const b = CUNG_XANH.body;
  const t = torsoBox(j, b, 7.5, 9, -29);
  const top = t.at(-4, -62);
  const bottom = t.at(-11, -38);
  // round2: atan2 is not the same to the last bit in every browser (hydration, kit/svgNum.ts).
  const ang = round2((Math.atan2(top.y - bottom.y, top.x - bottom.x) * 180) / Math.PI);
  return (
    <g data-quiver>
      {!pal.lite &&
        [-2.2, 0, 2.2].map((dx) => {
          const base = along(top, ang + 90, dx);
          const end = along(base, ang, 7);
          return (
            <g key={dx}>
              <line x1={base.x} y1={base.y} x2={end.x} y2={end.y} stroke={pal.out} strokeWidth={1} />
              <path d={`M${P(end)} l-1.6 -3.2 l1.6 -2 l1.6 2 Z`} transform={`rotate(${ang + 90} ${end.x} ${end.y})`} fill={pal.c(dx === 0 ? C.featherTip : C.feather)} stroke={pal.out} strokeWidth={0.7} />
            </g>
          );
        })}
      <Limb p={[top, bottom]} color={C.quiver} w={6.5} pal={pal} />
    </g>
  );
}

/** Trousers rolled at the shin: a skin band above each shoe. */
function shins(j: Joints, pal: Paint) {
  const w = CUNG_XANH.body.legW;
  return (
    <g>
      {[
        [j.kneeB, j.footB],
        [j.kneeF, j.footF],
      ].map(([k, f], i) => (
        <Limb key={i} p={[{ x: k.x + (f.x - k.x) * 0.62, y: k.y + (f.y - k.y) * 0.62 }, { x: k.x + (f.x - k.x) * 0.88, y: k.y + (f.y - k.y) * 0.88 }]} color={C.skin} w={w - 1.6} pal={pal} />
      ))}
    </g>
  );
}

function headwear(j: Joints, pal: Paint) {
  const r = CUNG_XANH.body.headR;
  const h = j.head;
  // The hat tilts a little with the body.
  const tilt = (x: number, y: number) => turn({ x: h.x + x, y: h.y + y }, h, j.lean * 0.4);
  const apex = tilt(r * 0.15, -r * 2.15);
  const left = tilt(-r * 1.85, -r * 0.5);
  const right = tilt(r * 1.85, -r * 0.5);
  const rimLow = tilt(0, -r * 0.18);
  return (
    <g data-hat>
      <Shape d={`M${h.x - r} ${h.y + r * 0.2} Q${h.x - r * 1.1} ${h.y - r * 0.8} ${h.x} ${h.y - r * 0.9} L${h.x + r * 0.2} ${h.y - r * 0.4} Q${h.x - r * 0.5} ${h.y - r * 0.2} ${h.x - r} ${h.y + r * 0.2} Z`} fill={C.hair} pal={pal} />
      <path d={`M${P(tilt(r * 0.95, -r * 0.45))} Q${h.x + r * 0.9} ${h.y + r * 0.6} ${h.x + r * 0.45} ${h.y + r * 0.95}`} fill="none" stroke={pal.c(C.cord)} strokeWidth={1.1} />
      <Shape d={`M${P(left)} L${P(apex)} L${P(right)} Q${P(rimLow)} ${P(left)} Z`} fill={C.hat} pal={pal} />
      {!pal.lite && [0.33, 0.66].map((k) => <path key={k} d={`M${P(apex)} L${P({ x: left.x + (right.x - left.x) * k, y: left.y + (right.y - left.y) * k + r * 0.18 })}`} stroke={pal.c(C.hatRib)} strokeWidth={0.9} />)}
    </g>
  );
}

function weapon(j: Joints, pal: Paint) {
  const w = j.weapon;
  const top = along(j.handF, w, 25);
  const bottom = along(j.handF, w + 180, 25);
  const bulge = along(j.handF, w + 90, 13);
  return (
    <g data-weapon="cung">
      <line x1={top.x} y1={top.y} x2={bottom.x} y2={bottom.y} stroke={pal.c(C.string)} strokeWidth={0.9} />
      <path d={`M${P(top)} Q${P(bulge)} ${P(bottom)}`} fill="none" stroke={pal.out} strokeWidth={3.2 + OUT_W * 2} strokeLinecap="round" />
      <path d={`M${P(top)} Q${P(bulge)} ${P(bottom)}`} fill="none" stroke={pal.c(C.bow)} strokeWidth={3.2} strokeLinecap="round" />
    </g>
  );
}

export const CUNG_XANH: HeroSpec = {
  body: { hipY: -36, shoulderY: -56, headY: -69, headR: 12, shoulderF: 3, shoulderB: -4, thigh: 18.5, shin: 18, upper: 12, fore: 11.5, legW: 6.6, armW: 5, skin: C.skin, sleeve: C.tunic, leg: C.trousers, shoe: '#3a2a22', hair: C.hair, handR: 3 },
  poses: {
    idle: { lean: 5, crouch: 3, footF: { x: 11, y: 0 }, footB: { x: -10, y: 0 }, handF: { x: 15, y: -42 }, handB: { x: -3, y: -36 }, face: 'calm', weapon: -84 },
    attack: { lean: 6, crouch: 4, footF: { x: 18, y: 0 }, footB: { x: -16, y: 0 }, handF: { x: 28, y: -55 }, handB: { x: 1, y: -62 }, face: 'fierce', weapon: -90 },
    hit: { lean: -16, footF: { x: 6, y: 0 }, footB: { x: -12, y: 0 }, handF: { x: 5, y: -74 }, handB: { x: -15, y: -62 }, face: 'ouch', weapon: -130 },
    win: { lean: 0, footF: { x: 8, y: 0 }, footB: { x: -8, y: 0 }, handF: { x: 9, y: -84 }, handB: { x: -11, y: -70 }, face: 'joy', weapon: -100 },
    fall: { lean: -8, footF: { x: 9, y: 0 }, footB: { x: -10, y: 0 }, handF: { x: 15, y: -34 }, handB: { x: -10, y: -30 }, face: 'dizzy', weapon: -40 },
  },
  torso,
  headwear,
  back,
  weapon,
  shins,
};
