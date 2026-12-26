import assert from 'node:assert/strict';
import { test } from 'node:test';
import { localizeHref, unlocalizedPath } from './i18n.js';

test('page links get the locale prefix and file links do not', () => {
  assert.equal(localizeHref('/harga/beras-medium-1/', 'en'), '/en/harga/beras-medium-1/');
  assert.equal(localizeHref('/kota/', 'en'), '/en/kota/');
  assert.equal(localizeHref('/kota/kab-cirebon/', 'en'), '/en/kota/kab-cirebon/');
  assert.equal(localizeHref('/perbandingan/', 'en'), '/en/perbandingan/');
  assert.equal(localizeHref('/?kota=bandung', 'en'), '/en/?kota=bandung');
  assert.equal(localizeHref('/api/cities/bandung.json', 'en'), '/api/cities/bandung.json');
  assert.equal(localizeHref('/kota/bandung/', 'id'), '/kota/bandung/');
  assert.equal(unlocalizedPath('/en/kota/'), '/kota/');
});
