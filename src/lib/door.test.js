import assert from 'node:assert/strict';
import test from 'node:test';
import { doorJson, doorRegions } from './door.js';

const doorOf = (code) => doorJson(doorRegions.find((region) => region.code === code));
const labelsOf = ({ figures }) => figures.map(({ label }) => label.id);

test('a city has its own minimum wage, and a link in each language', () => {
  const surabaya = doorOf('35.78');

  assert.deepEqual(surabaya.url, {
    id: 'https://biayahidup.risanb.com/kota/surabaya/',
    en: 'https://biayahidup.risanb.com/en/kota/surabaya/',
  });
  assert.match(labelsOf(surabaya)[0], /^UMK \d{4}$/);
  assert.match(surabaya.figures[0].value.id, /^Rp\d\.\d{3}\.\d{3}$/);
});

test('numbers of the province say so on the page of a regency', () => {
  // Ogan Ilir has no minimum wage of its own, and BPS does not measure its inflation.
  const labels = labelsOf(doorOf('16.10'));

  assert.match(labels[0], /^UMP Sumatera Selatan \d{4}$/);
  assert.ok(labels.some((label) => label.startsWith('Inflasi Sumatera Selatan')));
  // BPS has one number for all of Jakarta.
  assert.ok(labelsOf(doorOf('31.74')).some((label) => label.startsWith('Inflasi DKI Jakarta')));
});

test('a province opens the map of the wages', () => {
  assert.equal(doorOf('32').url.en, 'https://biayahidup.risanb.com/en/upah/?provinsi=32');
});

test('every region has numbers, and none is empty', () => {
  assert.equal(new Set(doorRegions.map(({ code }) => code)).size, doorRegions.length);

  for (const region of doorRegions) {
    const { figures } = doorJson(region);

    assert.ok(figures.length >= 3, region.code);
    assert.doesNotMatch(JSON.stringify(figures), /–|null|undefined|NaN|Invalid/, region.code);
  }
});
