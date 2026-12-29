import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';
import { localizeHref, unlocalizedPath } from './i18n.js';

test('page links get the locale prefix and file links do not', () => {
  assert.equal(localizeHref('/harga/beras-medium-1/', 'en'), '/en/harga/beras-medium-1/');
  assert.equal(localizeHref('/kota/', 'en'), '/en/kota/');
  assert.equal(localizeHref('/kota/kab-cirebon/', 'en'), '/en/kota/kab-cirebon/');
  assert.equal(localizeHref('/perbandingan/', 'en'), '/en/perbandingan/');
  assert.equal(localizeHref('/bbm/spbu/', 'en'), '/en/bbm/spbu/');
  assert.equal(localizeHref('/upah/layak/?kota=31.71', 'en'), '/en/upah/layak/?kota=31.71');
  assert.equal(localizeHref('/upah/umk/', 'en'), '/en/upah/umk/');
  assert.equal(localizeHref('/upah/umk/jawa-barat/', 'en'), '/en/upah/umk/jawa-barat/');
  assert.equal(localizeHref('/kota/bandingkan/?kota=32.73', 'en'), '/en/kota/bandingkan/?kota=32.73');
  assert.equal(localizeHref('/sewa/?kota=31', 'en'), '/en/sewa/?kota=31');
  assert.equal(localizeHref('/bbm/lpg/', 'en'), '/en/bbm/lpg/');
  assert.equal(localizeHref('/?kota=bandung', 'en'), '/en/?kota=bandung');
  assert.equal(localizeHref('/api/cities/bandung.json', 'en'), '/api/cities/bandung.json');
  assert.equal(localizeHref('/kota/bandung/', 'id'), '/kota/bandung/');
  assert.equal(unlocalizedPath('/en/kota/'), '/kota/');
});

test('each page has an address in the other language', () => {
  const pages = readdirSync('src/pages/[...lang]', { withFileTypes: true }).filter((entry) => entry.isDirectory());

  for (const { name } of pages) {
    const href = name === 'harga' ? '/harga/telur-ayam/' : `/${name}/`;

    assert.equal(localizeHref(href, 'en'), `/en${href}`);
  }
});
