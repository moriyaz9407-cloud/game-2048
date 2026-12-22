import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateNickname } from '../public/js/nickname.js';
import { VALID, INVALID } from './fixtures/nicknames.js';

test('כינויים חוקיים', () => {
  for (const nick of ['ab', 'דני', 'Player_1', 'אבי-כהן', 'שם עם רווח', 'ץףךםן', '123456789012']) {
    assert.deepEqual(validateNickname(nick), { ok: true, nickname: nick }, nick);
  }
});

test('trim ורווחים כפולים', () => {
  assert.deepEqual(validateNickname('  דני   כהן  '), { ok: true, nickname: 'דני כהן' });
});

test('אורך 2–12 אחרי trim', () => {
  assert.equal(validateNickname('a').ok, false);
  assert.equal(validateNickname('  a  ').ok, false);
  assert.equal(validateNickname('').ok, false);
  assert.equal(validateNickname('1234567890123').ok, false);
});

test('תווים אסורים', () => {
  for (const nick of ['<b>x</b>', 'דני!', 'ab😀', 'שָׁלוֹם', 'a.b', 'ab\tc', 'Éric', 'אבי׳']) {
    assert.equal(validateNickname(nick).ok, false, nick);
  }
});

test('רשימת הדוגמאות המשותפת לכללי Firestore', () => {
  for (const nick of VALID) assert.equal(validateNickname(nick).ok, true, nick);
  for (const nick of INVALID) assert.equal(validateNickname(nick).ok, false, nick);
});
