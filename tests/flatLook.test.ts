import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FLAT_LOOKS, DEFAULT_LOOK, flatLookFor, characterIdFromThumb } from '../src/components/games/kit/hero/flatLook';
import { demoCharacters } from '../src/engine/demoCharacters';
import casting from '../content/character_casting.json';

// Moved from tests/anglerRig.test.ts (14/12/2026) when the old Câu cá angler was removed: the flat look
// is still the character of Leo núi's climber.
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
