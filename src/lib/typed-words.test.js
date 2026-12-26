import assert from 'node:assert/strict';
import test from 'node:test';
import { typedWords } from './typed-words.js';

const TEXT = 'Semua kota (rata-rata)';

test('the words typed at any place of the text are found', () => {
  assert.equal(typedWords(`${TEXT}nabire`, TEXT), 'nabire');
  assert.equal(typedWords('Semua kota nabire(rata-rata)', TEXT), 'nabire');
  assert.equal(typedWords(`nabire${TEXT}`, TEXT), 'nabire');
});

test('words in place of the text stay whole', () => {
  assert.equal(typedWords('Semarang', TEXT), 'Semarang');
  assert.equal(typedWords(' bandung', TEXT), 'bandung');
});

test('an untouched, shorter or empty text is no search', () => {
  for (const value of [TEXT, 'Semua kota (rata', 'kota (rata-rata)', 'Semua (rata-rata)', '']) {
    assert.equal(typedWords(value, TEXT), '', value);
  }
});
