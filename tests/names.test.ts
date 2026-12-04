import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanName, nameProblem } from '../src/engine/names';

// Class match names (owner, 04/12/2026): given names pass, rude ones are refused on the server.

test('ordinary Vietnamese and English given names pass', () => {
  for (const n of ['An', 'Bình', 'Đức', 'Di', 'Dì Ba', 'Lồng Đèn Bé', 'Lan Anh', 'Vân', 'Dũng', 'Cúc', 'Mai 2', 'Sussex', 'Dickson', 'Essex', 'Đào', 'Khôi', 'Long', 'Lợi', 'Đạt', 'Buội', 'Cát', 'Vy']) {
    assert.equal(nameProblem(n), null, n);
  }
});

test('rude words are refused, whole words with accents, English inside longer words', () => {
  for (const n of ['đụ', 'Địt Con', 'con đĩ', 'ĐMM', 'dm nó', 'vcl', 'Lồn', 'thằng cặc', 'buồi', 'Fuckboy', 'Shitty', 'bitch99', 'xx porn', 'sexy', 'Sex Boy', 'dick']) {
    assert.match(nameProblem(n) ?? '', /chưa phù hợp/, n);
  }
});

test('empty or no letters: asked again; long names are cut to 24, spaces folded', () => {
  assert.match(nameProblem('   ') ?? '', /nhập tên/);
  assert.match(nameProblem('12345') ?? '', /chữ cái/);
  assert.equal(cleanName('  Bé   Na  '), 'Bé Na');
  assert.equal(cleanName('a'.repeat(40)).length, 24);
});
