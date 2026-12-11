import { Light, Limb, OUT_W, P, Shape, along, torsoBox, type HeroSpec, type Joints, type Paint } from './heroRig';

// Kiếm Chàm (11/12/2026): balanced build, a tunic dyed indigo (chàm) to mid-thigh with a pale blue
// sash, an indigo head band with two tails, a straight sword with a round brass guard and a red
// tassel on the pommel. Blow: an arcing cut.

const C = {
  skin: '#f3c79c',
  hair: '#2b2230',
  tunic: '#2f4b8f',
  tunicDark: '#22386b',
  trousers: '#283456',
  sash: '#9fc0ee',
  band: '#3a5aa6',
  blade: '#e6edf7',
  guard: '#d9a640',
  grip: '#4a3426',
  tassel: '#d64545',
};

function torso(j: Joints, pal: Paint) {
  const b = KIEM_CHAM.body;
  const t = torsoBox(j, b, 9, 11.5, -27);
  const sashT = t.at(-9.8, -51);
  const sashT2 = t.at(10.2, -51);
  const sashB2 = t.at(10.6, -45.5);
  const sashB = t.at(-10.2, -45.5);
  const tailA = t.at(-9, -47);
  return (
    <g>
      <Shape d={`M${P(t.tl)} L${P(t.tr)} Q${P(t.at(12, -50))} ${P(t.br)} Q${P(t.at(0, -24))} ${P(t.bl)} Q${P(t.at(-12, -50))} ${P(t.tl)} Z`} fill={C.tunic} pal={pal} />
      <Light d={`M${P(t.at(2, -70))} L${P(t.at(7, -70))} L${P(t.at(8, -53))} L${P(t.at(3, -53))} Z`} pal={pal} />
      {/* The cross collar */}
      <path d={`M${P(t.at(-4, -71))} L${P(t.at(5, -58))} L${P(t.at(7, -71))}`} fill="none" stroke={pal.c(C.sash)} strokeWidth={1.8} strokeLinejoin="round" />
      <Shape d={`M${P(sashT)} L${P(sashT2)} L${P(sashB2)} L${P(sashB)} Z`} fill={C.sash} pal={pal} />
      {!pal.lite && <Limb p={[tailA, { x: tailA.x - 4, y: tailA.y + 8 }, { x: tailA.x - 3, y: tailA.y + 15 }]} color={C.sash} w={2.6} pal={pal} />}
    </g>
  );
}

function headwear(j: Joints, pal: Paint) {
  const r = KIEM_CHAM.body.headR;
  const h = j.head;
  return (
    <g>
      <Shape d={`M${h.x - r * 1.02} ${h.y + r * 0.1} Q${h.x - r * 1.1} ${h.y - r * 1.15} ${h.x + r * 0.1} ${h.y - r * 1.08} Q${h.x + r * 1.0} ${h.y - r * 0.95} ${h.x + r * 0.98} ${h.y - r * 0.3} Q${h.x + r * 0.4} ${h.y - r * 0.55} ${h.x - r * 0.1} ${h.y - r * 0.4} Q${h.x - r * 0.55} ${h.y - r * 0.1} ${h.x - r * 1.02} ${h.y + r * 0.1} Z`} fill={C.hair} pal={pal} />
      {/* The head band and its two tails */}
      <path d={`M${h.x - r * 1.0} ${h.y - r * 0.35} Q${h.x} ${h.y - r * 0.75} ${h.x + r * 0.98} ${h.y - r * 0.42}`} fill="none" stroke={pal.out} strokeWidth={4.2 + OUT_W * 2} strokeLinecap="round" />
      <path d={`M${h.x - r * 1.0} ${h.y - r * 0.35} Q${h.x} ${h.y - r * 0.75} ${h.x + r * 0.98} ${h.y - r * 0.42}`} fill="none" stroke={pal.c(C.band)} strokeWidth={4.2} strokeLinecap="round" />
      <Limb p={[{ x: h.x - r * 0.95, y: h.y - r * 0.38 }, { x: h.x - r * 1.7, y: h.y - r * 0.1 }, { x: h.x - r * 2.2, y: h.y + r * 0.35 }]} color={C.band} w={2.4} pal={pal} />
      {!pal.lite && <Limb p={[{ x: h.x - r * 0.95, y: h.y - r * 0.32 }, { x: h.x - r * 1.5, y: h.y + r * 0.3 }, { x: h.x - r * 1.75, y: h.y + r * 0.8 }]} color={C.band} w={2} pal={pal} />}
    </g>
  );
}

function weapon(j: Joints, pal: Paint) {
  const w = j.weapon;
  const pommel = along(j.handF, w + 180, 5.5);
  const guard = along(j.handF, w, 4);
  const tip = along(j.handF, w, 46);
  const edge = (d: number, side: number) => along(along(j.handF, w, d), w + 90 * side, 1.9);
  return (
    <g data-weapon="kiem">
      <Limb p={[pommel, guard]} color={C.grip} w={2.6} pal={pal} />
      <Shape d={`M${P(edge(4.5, 1))} L${P(along(j.handF, w, 41))} L${P(tip)} L${P(edge(41, -1))} L${P(edge(4.5, -1))} Z`} fill={C.blade} pal={pal} />
      {!pal.lite && <path d={`M${P(along(j.handF, w, 7))} L${P(along(j.handF, w, 39))}`} stroke="#ffffff" strokeWidth={0.9} opacity={0.9} />}
      <ellipse cx={guard.x} cy={guard.y} rx={2} ry={4.6} transform={`rotate(${w} ${guard.x} ${guard.y})`} fill={pal.c(C.guard)} stroke={pal.out} strokeWidth={OUT_W} />
      <circle cx={pommel.x} cy={pommel.y} r={1.8} fill={pal.c(C.guard)} stroke={pal.out} strokeWidth={OUT_W * 0.8} />
      {!pal.lite && <Limb p={[pommel, { x: pommel.x - 1.2, y: pommel.y + 5 }, { x: pommel.x - 0.4, y: pommel.y + 9 }]} color={C.tassel} w={2.2} pal={pal} />}
    </g>
  );
}

export const KIEM_CHAM: HeroSpec = {
  body: { hipY: -46, shoulderY: -71, headY: -85, headR: 11, shoulderF: 3, shoulderB: -5, thigh: 23.5, shin: 23, upper: 15, fore: 14, legW: 7.5, armW: 6, skin: C.skin, sleeve: C.tunic, leg: C.trousers, shoe: '#3a2a22', hair: C.hair, handR: 3.4 },
  poses: {
    idle: { lean: 4, crouch: 1, footF: { x: 12, y: 0 }, footB: { x: -11, y: 0 }, handF: { x: 15, y: -57 }, handB: { x: 3, y: -52 }, face: 'calm', weapon: -58 },
    attack: { lean: 14, crouch: 3, footF: { x: 24, y: 0 }, footB: { x: -20, y: 0 }, handF: { x: 34, y: -62 }, handB: { x: -16, y: -66 }, face: 'fierce', weapon: 14 },
    hit: { lean: -16, footF: { x: 8, y: 0 }, footB: { x: -14, y: 0 }, handF: { x: 4, y: -84 }, handB: { x: -20, y: -72 }, face: 'ouch', weapon: -135 },
    win: { lean: 0, footF: { x: 10, y: 0 }, footB: { x: -9, y: 0 }, handF: { x: 10, y: -100 }, handB: { x: -9, y: -48 }, face: 'joy', weapon: -86 },
    fall: { lean: -10, footF: { x: 10, y: 0 }, footB: { x: -12, y: 0 }, handF: { x: 18, y: -50 }, handB: { x: -15, y: -46 }, face: 'dizzy', weapon: 30 },
  },
  torso,
  headwear,
  weapon,
};
