import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { HEROES, HERO_IDS, HERO_POSES, LAST_HERO_KEY, heroById, heroHitWord, isHeroId, pickFoeHero, readLastHero, saveLastHero, type HeroId } from '../src/components/games/kit/fight/heroes/heroData';

/** A Storage stand-in (Map), or one that throws like a blocked storage. */
function store(fail = false) {
  const m = new Map<string, string>();
  return {
    m,
    getItem: (k: string) => {
      if (fail) throw new Error('blocked');
      return m.get(k) ?? null;
    },
    setItem: (k: string, v: string) => {
      if (fail) throw new Error('blocked');
      m.set(k, v);
    },
  };
}

describe('the four characters: data', () => {
  it('four characters, ids unique, names and weapons not empty', () => {
    assert.equal(HEROES.length, 4);
    assert.equal(new Set(HERO_IDS).size, 4);
    for (const h of HEROES) {
      assert.ok(h.name.trim().length > 0, h.id);
      assert.ok(h.weapon.trim().length > 0, h.id);
      assert.ok(h.blurb.trim().length > 0, h.id);
      assert.ok(h.hitWords.length > 0, h.id);
    }
    assert.equal(new Set(HEROES.map((h) => h.name)).size, 4);
  });

  it('each has the five states', () => {
    assert.deepEqual([...HERO_POSES], ['idle', 'attack', 'hit', 'win', 'fall']);
    for (const h of HEROES) assert.deepEqual([...h.poses].sort(), [...HERO_POSES].sort(), h.id);
  });

  it('each has its own weapon, blow, colour and build', () => {
    assert.equal(new Set(HEROES.map((h) => h.weapon)).size, 4);
    assert.equal(new Set(HEROES.map((h) => h.blow)).size, 4);
    assert.equal(new Set(HEROES.map((h) => h.color)).size, 4);
    assert.equal(new Set(HEROES.map((h) => h.tall)).size, 4);
  });

  it('lookups', () => {
    assert.equal(heroById('cung-xanh')?.name, 'Cung Xanh');
    assert.equal(heroById('samurai'), null);
    assert.equal(heroById(null), null);
    assert.equal(isHeroId('quyen-vang'), true);
    assert.equal(isHeroId('Quyen-vang'), false);
    assert.equal(isHeroId(3), false);
    assert.equal(heroHitWord('kiem-cham', 0), 'XOẸT!');
    assert.equal(heroHitWord('kiem-cham', 3), 'CHÁT!');
  });
});

describe('the opponent is never the same character', () => {
  it('for every pick and many matches', () => {
    for (const mine of HERO_IDS)
      for (let turn = -3; turn < 20; turn++) {
        const foe = pickFoeHero(mine, turn);
        assert.notEqual(foe, mine);
        assert.ok(isHeroId(foe));
      }
  });

  it('walks through the other three', () => {
    const seen = new Set([0, 1, 2].map((t) => pickFoeHero('thuong-do', t)));
    assert.deepEqual([...seen].sort(), HERO_IDS.filter((id) => id !== 'thuong-do').sort());
  });

  it('with no pick (or an unknown one) any character may come', () => {
    assert.ok(isHeroId(pickFoeHero(null, 0)));
    assert.ok(isHeroId(pickFoeHero('xyz', 5)));
  });
});

describe('the last pick is kept on the device', () => {
  it('save then read', () => {
    const s = store();
    assert.equal(readLastHero(s), null);
    assert.equal(saveLastHero(s, 'cung-xanh'), true);
    assert.equal(s.m.get(LAST_HERO_KEY), 'cung-xanh');
    assert.equal(readLastHero(s), 'cung-xanh');
  });

  it('an unknown value reads as none', () => {
    const s = store();
    s.m.set(LAST_HERO_KEY, 'char_ranger_boy');
    assert.equal(readLastHero(s), null);
  });

  it('a blocked storage never throws', () => {
    const s = store(true);
    assert.equal(readLastHero(s), null);
    assert.equal(saveLastHero(s, 'kiem-cham'), false);
    assert.equal(readLastHero(null), null);
    assert.equal(saveLastHero(undefined, 'kiem-cham'), false);
    assert.equal(saveLastHero(store(), 'nope' as HeroId), false);
  });
});
