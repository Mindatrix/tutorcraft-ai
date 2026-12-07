import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROD_LEN, anglerRig, type AnglerBuild, type AnglerPose } from '../src/components/games/fishing/anglerRig';
import { distToSegment } from '../src/components/games/kit/hero/heroRig';
import { FLAT_LOOKS, DEFAULT_LOOK, flatLookFor, characterIdFromThumb } from '../src/components/games/kit/hero/flatLook';
import { demoCharacters } from '../src/engine/demoCharacters';
import casting from '../content/character_casting.json';

// Câu Cá Trại Hè angler (owner, 03/12/2026): both hands hold the rod's handle in every pose and at
// every size (the figure is only scaled, so units are enough), the line leaves from the rod tip, and
// every character on the entry screen has its own flat look.

const BUILDS: AnglerBuild[] = ['adult', 'child'];
const POSES: AnglerPose[] = ['idle', 'cast', 'reel'];

for (const build of BUILDS) {
  for (const pose of POSES) {
    test(`${build} ${pose}: both hands on the handle, arms reach them, tip at the rod's end`, () => {
      const r = anglerRig(build, pose);
      assert.ok(distToSegment(r.handFront, r.butt, r.gripEnd) < 1e-9, 'front hand on the handle');
      assert.ok(distToSegment(r.handBack, r.butt, r.gripEnd) < 1e-9, 'back hand on the handle');
      // The hands are inside the handle, not at its ends.
      assert.ok(Math.hypot(r.handBack.x - r.butt.x, r.handBack.y - r.butt.y) >= 3);
      assert.ok(Math.hypot(r.handFront.x - r.gripEnd.x, r.handFront.y - r.gripEnd.y) >= 3);
      // Arms: shoulder → elbow → hand, each piece no longer than the arm segment.
      for (const [s, e, h] of [
        [r.shoulderFront, r.elbowFront, r.handFront],
        [r.shoulderBack, r.elbowBack, r.handBack],
      ] as const) {
        assert.ok(Math.hypot(s.x - e.x, s.y - e.y) <= r.armSeg + 0.75, `upper arm ${build} ${pose}`);
        assert.ok(Math.hypot(h.x - e.x, h.y - e.y) <= r.armSeg + 0.75, `forearm ${build} ${pose}`);
      }
      // The rod points up and forward from the handle; the tip is about a rod's length from the butt.
      assert.ok(r.tip.x > r.gripEnd.x && r.tip.y < r.gripEnd.y);
      const len = Math.hypot(r.tip.x - r.butt.x, r.tip.y - r.butt.y);
      assert.ok(len > ROD_LEN * 0.85 && len <= ROD_LEN + 13 + 1e-9, `rod length ${len}`);
      // The hands are in front of the body and below the chin.
      assert.ok(r.handFront.x > 0 && r.handFront.y > r.headCY + r.headR);
    });
  }
}

test('a fish pulling bends the rod: the reel tip droops below the straight line', () => {
  for (const build of BUILDS) {
    const r = anglerRig(build, 'reel');
    const a = (r.angle * Math.PI) / 180;
    const straightTipY = r.gripEnd.y - Math.sin(a) * (ROD_LEN - 4);
    assert.ok(r.tip.y > straightTipY + 5);
  }
});

test('every character on the entry screen has its own look; unknown ones fall back', () => {
  const ids = (casting as { characters: { file: string; proposed_id: string }[] }).characters.filter((c) => c.file.startsWith('_ung_vien/nhan_vat/')).map((c) => c.proposed_id);
  for (const id of ids) assert.ok(FLAT_LOOKS[id], `look for ${id}`);
  for (const c of demoCharacters()) {
    assert.equal(characterIdFromThumb(c.thumb), c.id);
    assert.equal(flatLookFor({ avatar: c.emoji, thumb: c.thumb }), FLAT_LOOKS[c.id]);
  }
  assert.equal(flatLookFor({ avatar: '🦄' }), DEFAULT_LOOK);
  assert.equal(flatLookFor({ avatar: '🐸', thumb: null }).head, 'frog');
  assert.equal(characterIdFromThumb('/elsewhere/x.png'), null);
});
