import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parseCsv } from './csv.js';
import {
  costSinceJanuary,
  COUNTRY,
  groups,
  inflationHistory,
  inflationPlaceOf,
  inflationPlaces,
  inflationSeries,
  latestInflation,
  linked,
  month,
  months,
} from './inflation.js';
import { provinces, regencies } from './data.js';
import { places } from './ministry.js';

test('no month is missing since 1979', () => {
  const next = (date) => (date.endsWith('12') ? `${Number(date.slice(0, 4)) + 1}-01` : null);

  assert.equal(months[0], '1979-01');
  months.slice(1).forEach((date, index) => {
    const before = months[index];

    assert.equal(date, next(before) ?? `${before.slice(0, 5)}${String(Number(before.slice(5)) + 1).padStart(2, '0')}`);
  });
  assert.ok(!inflationSeries(COUNTRY).monthly.includes(null));
});

test('the change in a year is only a number of BPS: each month since 2024, and each December before', () => {
  const { yearly } = inflationSeries(COUNTRY);

  months.forEach((date, index) => {
    assert.equal(yearly[index] !== null, date >= '2024' || date.endsWith('-12'), date);
  });
  // The months of these years do not add up to the official number.
  assert.deepEqual(
    ['1998-12', '2008-12', '2010-12', '2022-12'].map((date) => yearly[months.indexOf(date)]),
    [77.63, 11.06, 6.96, 5.51],
  );
});

test('every file has the newest month, with a number for each place and province', () => {
  const codes = [COUNTRY, ...inflationPlaces.map(({ code }) => code)];
  const everywhere = [...codes, ...provinces.map(({ code }) => code)];

  for (const [file, expected] of [
    ['monthly', everywhere],
    ['yearly', everywhere],
    ...groups.map(({ id }) => [`groups/${id}`, codes]),
  ]) {
    const last = parseCsv(readFileSync(`data/inflation/${file}.csv`, 'utf8')).at(-1);

    assert.equal(last.date, month, file);
    assert.deepEqual(
      expected.filter((code) => !last[code]),
      [],
      file,
    );
  }
});

test('all 150 places have a page on this site, and Jakarta is one place', () => {
  assert.equal(inflationPlaces.length, 150);

  for (const place of inflationPlaces) {
    assert.ok(
      places.some(({ slug }) => slug === place.page),
      place.name,
    );
  }

  const place = (name) => inflationPlaceOf(regencies.find((region) => region.name === name));

  assert.equal(place('Jakarta Selatan').name, 'Jakarta');
  assert.equal(place('Bandung').code, '32.73');
  assert.equal(place('Kab. Asmat'), undefined);
  assert.equal(Object.values(latestInflation('32.73').groups).filter(Number.isFinite).length, groups.length);
});

test('a history starts at the first number', () => {
  assert.equal(inflationHistory(COUNTRY).dates[0], '1979-01');
  assert.notEqual(inflationHistory('11.04').inflation.monthly[0], null);
});

test('the cost since January has the later months of that year, and then the official whole years', () => {
  const { monthly, yearly } = inflationSeries(COUNTRY);
  const cost = costSinceJanuary();
  const at = (date) => months.indexOf(date);
  const afterJanuary = (year) => 1 + linked(monthly.slice(at(`${year}-02`), at(`${year}-12`) + 1)) / 100;
  const during2008 = 1 + yearly[at('2008-12')] / 100;

  assert.equal(linked([10, 10]).toFixed(2), '21.00');
  // The years after 2008 are in both, so they fall away.
  assert.ok(Math.abs(cost[2007] / cost[2008] - (afterJanuary(2007) * during2008) / afterJanuary(2008)) < 0.001);
});
