// The minimum wages of the cities and regencies (UMK) of each province, for the pages that show them as a list.
import { provinces, slugOf } from './data.js';
import { places } from './ministry.js';
import { changeOf } from './prices.js';
import { cityWage, decisions, decisionsOf, hasCities, isUnknown, umpOf } from './wages.js';

// `isOwn`: the place has an UMK. If not, the one of the province counts. Null: nobody says which one counts.
function amountOf({ code, provinceCode }, decision) {
  const own = cityWage(code, decision);

  if (own === null && isUnknown(code, decision)) {
    return null;
  }

  return { wage: own ?? umpOf(provinceCode, decision.year).wage, isOwn: own !== null };
}

// `decisions` has the newest two that we know, `year` is the newest one that says something about a place, or else the newest
// one, and `rows` go
// from the highest wage in that year to the lowest.
export const umkLists = provinces.map(({ code, name }) => {
  const { current, next } = decisionsOf(code);
  const before = decisions.findLast(({ province, year }) => province === code && year < (current ?? next).year);
  const shown = [next, current, before].filter(Boolean).slice(0, 2);
  const main = shown.find(hasCities) ?? shown[0];
  const rows = places
    .filter(({ provinceCode }) => provinceCode === code)
    .map((place) => {
      const amounts = shown.map((decision) => amountOf(place, decision));
      const [newer, older] = amounts;

      return { place, amounts, change: changeOf(newer?.wage ?? null, older?.wage ?? null) };
    });
  const wageIn = ({ amounts }) => amounts[shown.indexOf(main)]?.wage ?? 0;

  return {
    code,
    name,
    slug: slugOf(name),
    decisions: shown,
    year: main.year,
    rows: rows.toSorted((a, b) => wageIn(b) - wageIn(a)),
    // The places with an UMK in `year`, and whether we know that the others have none.
    own: rows
      .map(({ place }) => ({ place, wage: cityWage(place.code, main) }))
      .filter(({ wage }) => wage !== null)
      .sort((a, b) => b.wage - a.wage),
    isSure: !main.unknown?.length,
  };
});

export const umkYear = Math.max(...umkLists.map(({ year }) => year));

export const umkListOf = (provinceCode) => umkLists.find(({ code }) => code === provinceCode);

// The newest year of which we know the minimum wage of a place: { year, wage, isOwn }, or null.
export function newestWageOf(region) {
  const { current, next } = decisionsOf(region.provinceCode);
  const newest = [next, current].find((decision) => decision && !isUnknown(region.code, decision));

  return newest ? { year: newest.year, ...amountOf(region, newest) } : null;
}
