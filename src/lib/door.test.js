// The data changes every day, so these tests compare the texts with the data of today.
import assert from 'node:assert/strict';
import test from 'node:test';
import { provinces } from './data.js';
import { doorJson, doorRegions } from './door.js';
import { formatPrice, formatRupiah } from './format.js';
import { inflationPlaceOf } from './inflation.js';
import { ministry, places } from './ministry.js';
import { cityWage, decisionsOf, provinceWageIn, wageOf } from './wages.js';

const cities = doorRegions.slice(provinces.length);
const figureOf = (region, wanted, locale = 'id') =>
  doorJson(region).figures.find(({ label }) => wanted.test(label[locale]));

test('every province and every place with a page has a file', () => {
  assert.deepEqual(
    doorRegions.map(({ code }) => code),
    [...provinces, ...places].map(({ code }) => code),
  );
});

test('the wage of a province is the one on the map that its link opens', () => {
  for (const region of doorRegions.slice(0, provinces.length)) {
    const { year, wage } = wageOf(region).history.at(-1);
    const { label, value } = doorJson(region).figures[0];

    assert.equal(label.id, `UMP Provinsi ${region.province} ${year}`);
    assert.equal(value.id, formatRupiah(wage, 'id'));
  }
});

test('the wage of a city is its own, or says that it is the one of the province', () => {
  for (const region of cities) {
    const { current } = decisionsOf(region.provinceCode);
    const own = current ? cityWage(region.code, current) : null;
    const { label, value } = doorJson(region).figures[0];

    if (own === null) {
      const { year, wage } = provinceWageIn(region.provinceCode);

      assert.equal(label.en, `Minimum wage of ${region.province} province, ${year}`);
      assert.equal(value.en, formatRupiah(wage, 'en'));
    } else {
      assert.equal(label.en, `Minimum wage ${current.year}`);
      assert.equal(value.en, formatRupiah(own, 'en'));
    }
  }
});

test('the inflation of a province says so on the page of a city', () => {
  for (const region of cities) {
    const isOwn = inflationPlaceOf(region)?.code === region.code;
    const { label } = figureOf(region, /^Inflasi 1 tahun/);

    assert.equal(label.id.includes(`Provinsi ${region.province}`), !isOwn, region.name);
    assert.equal(label.en.includes(`in ${region.province} province`), !isOwn, region.name);
  }
});

test('a price that is not known is left out', () => {
  for (const region of cities) {
    const price = ministry.foodSeries('beras-medium').filled.get(region.code).at(-1);

    assert.equal(figureOf(region, /^Beras/)?.value.id, price === null ? undefined : formatPrice(price, 'id'));
  }

  const [city] = cities;

  assert.deepEqual(doorJson({ ...city, figuresOf: [() => [() => 'x', null, String]] }).figures, []);
});

test('the texts are ready in both languages, and the link is too', () => {
  for (const region of doorRegions) {
    assert.doesNotMatch(JSON.stringify(doorJson(region)), /–|null|undefined|NaN|Invalid/, region.code);
  }

  assert.deepEqual(doorJson(doorRegions.find(({ code }) => code === '35.78')).url, {
    id: 'https://biayahidup.datatins.com/kota/surabaya/',
    en: 'https://biayahidup.datatins.com/en/kota/surabaya/',
  });
  assert.equal(doorJson(doorRegions[0]).url.en, 'https://biayahidup.datatins.com/en/upah/?provinsi=11');
});
