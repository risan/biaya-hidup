// The minimum wages of the cities and regencies (UMK) of each province, for the pages that show them as a list.
import { provinces, slugOf } from './data.js';
import { places } from './ministry.js';
import { changeOf } from './prices.js';
import { cityRows, cityWage, decisions, isUnknown, ministryRows, umpOf } from './wages.js';

// The newest year with a wage of a city or regency.
export const umkYear = Math.max(...cityRows.map(({ year }) => Number(year)));

// The legal name, because a wage counts in the whole regency: "Kab. Indragiri Hilir (Tembilahan)", "Kota Medan".
export function legalName({ name, region }) {
  const legal = region.replace('Administrasi ', '').replace('Kabupaten ', 'Kab. ');
  const isSame = legal === name || legal === `Kota ${name}`;

  return isSame ? legal : `${legal} (${name})`;
}

// `isOwn`: the place has an UMK. If not, the one of the province counts. Null: nobody says which one counts.
function amountOf({ code }, entry) {
  if (isUnknown(code, entry)) {
    return null;
  }

  const own = cityWage(code, entry);

  return { wage: own ?? entry.ump.wage, isOwn: own !== null };
}

// What we know about each year, the newest first. The ministry can have the wage of a province before we have a decision
// about its cities: then all of them are unknown.
function entriesOf(province, members, allDecisions, official) {
  const ofProvince = allDecisions.filter((decision) => decision.province === province);
  const newest = Math.max(...ofProvince.map(({ year }) => year));
  const later = official
    .filter((row) => Number(row.year) > newest && row[province])
    .map((row) => ({ year: Number(row.year), files: [], unknown: members.map(({ code }) => code) }));

  return [...ofProvince, ...later]
    .sort((a, b) => b.year - a.year)
    .map((entry) => ({
      ...entry,
      ump: umpOf(province, entry.year, official, allDecisions),
      own: members
        .map((place) => ({ place, wage: cityWage(place.code, entry) }))
        .filter(({ wage }) => wage !== null)
        .sort((a, b) => b.wage - a.wage),
      isSure: !entry.unknown?.length,
    }));
}

// `main` is the newest entry that says something about the cities as a whole, `shown` has the newest two entries, and
// `rows` go from the highest wage in `main` to the lowest.
export const createUmkLists = (allDecisions = decisions, official = ministryRows) =>
  provinces.map(({ code, name }) => {
    const members = places.filter(({ provinceCode }) => provinceCode === code);
    const entries = entriesOf(code, members, allDecisions, official);
    const main = entries.find(({ own, isSure }) => own.length || isSure) ?? entries[0];
    const shown = entries.slice(0, 2);
    const wageIn = (place) => amountOf(place, main)?.wage ?? 0;

    return {
      code,
      name,
      slug: slugOf(name),
      entries,
      main,
      shown,
      rows: members
        .toSorted((a, b) => wageIn(b) - wageIn(a))
        .map((place) => {
          const amounts = shown.map((entry) => amountOf(place, entry));
          const [newer, older] = amounts;

          return { place, amounts, change: changeOf(newer?.wage ?? null, older?.wage ?? null) };
        }),
    };
  });

export const umkLists = createUmkLists();

export const umkListOf = (provinceCode, lists = umkLists) => lists.find(({ code }) => code === provinceCode);

// The newest minimum wage of a place that we know: { entry, year, wage, isOwn }, or null. Not the one that counts today:
// a newer year can be unknown, and the wage of the next year is known weeks before.
export function newestWageOf(region, lists = umkLists) {
  const entry = umkListOf(region.provinceCode, lists).entries.find((item) => !isUnknown(region.code, item));

  return entry ? { entry, year: entry.year, ...amountOf(region, entry) } : null;
}
