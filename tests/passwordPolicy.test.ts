import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomInt } from 'node:crypto';
import { PASSWORD_MIN, PASSWORD_SPECIALS, passwordProblem, strongPassword, translatePasswordError } from '../src/config/passwordPolicy';

// The exact refusal the real Supabase project sends (08/12/2026).
const SUPABASE_EACH = 'Password should contain at least one character of each: abcdefghijklmnopqrstuvwxyz, ABCDEFGHIJKLMNOPQRSTUVWXYZ, 0123456789, !@#$%^&*()_+-=[]{};\':"|<>?,./`~';
const SUPABASE_SPECIALS = SUPABASE_EACH.slice(SUPABASE_EACH.lastIndexOf(', ') + 2);

test('the special characters are exactly the ones Supabase lists', () => {
  assert.equal(PASSWORD_SPECIALS, SUPABASE_SPECIALS);
});

test('strongPassword: crypto source, at least 20 characters, every kind, many samples', () => {
  const secure = (max: number) => randomInt(max);
  assert.equal(strongPassword(secure).length, 24);
  assert.equal(strongPassword(secure, 8).length, 20, 'never shorter than 20');
  for (let i = 0; i < 2000; i += 1) {
    const pw = strongPassword(secure, 20 + (i % 10));
    assert.ok(pw.length >= 20);
    assert.match(pw, /[a-z]/);
    assert.match(pw, /[A-Z]/);
    assert.match(pw, /[0-9]/);
    assert.ok([...pw].some((c) => SUPABASE_SPECIALS.includes(c)), 'has a special Supabase accepts');
    assert.ok([...pw].every((c) => /[a-zA-Z0-9]/.test(c) || SUPABASE_SPECIALS.includes(c)), 'no other characters');
    assert.equal(passwordProblem(pw), null);
  }
});

test('strongPassword: even a worst-case source still gives every kind', () => {
  const zero = () => 0;
  const pw = strongPassword(zero);
  assert.equal(passwordProblem(pw), null);
});

test('passwordProblem names what is missing, in Vietnamese', () => {
  assert.equal(passwordProblem('Abcdef1!'), null);
  assert.match(passwordProblem('Ab1!') ?? '', new RegExp(`ít nhất ${PASSWORD_MIN} ký tự`));
  assert.match(passwordProblem('abcdefgh1!') ?? '', /chữ HOA/);
  assert.match(passwordProblem('ABCDEFGH1!') ?? '', /chữ thường/);
  assert.match(passwordProblem('Abcdefgh!') ?? '', /số/);
  const noSpecial = passwordProblem('Abcdefgh1') ?? '';
  assert.match(noSpecial, /ký tự đặc biệt/);
  assert.doesNotMatch(noSpecial, /chữ HOA|chữ thường/);
});

test('translatePasswordError puts Supabase refusals into plain Vietnamese', () => {
  const each = translatePasswordError(SUPABASE_EACH) ?? '';
  assert.match(each, /chưa đủ mạnh/);
  for (const word of ['chữ thường', 'chữ HOA', 'số', 'ký tự đặc biệt']) assert.ok(each.includes(word), word);
  assert.match(translatePasswordError('Password should be at least 8 characters.') ?? '', /ít nhất 8 ký tự/);
  assert.match(translatePasswordError('Password is known to be weak and easy to guess, please choose a different one.') ?? '', /bị lộ hoặc quá dễ đoán/);
  assert.equal(translatePasswordError('New password should be different from the old password.'), 'Mật khẩu mới cần khác mật khẩu cũ.');
  assert.equal(translatePasswordError('Invalid login credentials'), null);
  assert.equal(translatePasswordError('Email rate limit exceeded'), null);
});
