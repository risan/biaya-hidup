// The rules for the entries of data/wages/decisions.json, for the site and the scrapers.

// No minimum wage of a month was ever outside this range since 2016.
export const isWage = (wage) => Number.isFinite(wage) && wage >= 1_000_000 && wage <= 20_000_000;

// Whether a file can say that a place has no wage of its own, although the province has more files.
export const namesOthers = (file) => Boolean(file.isMinistry || file.namesOthers);

// What an entry says about the places of its province. It `isComplete` when each place is in it once: with a row from one
// of its files in cities.csv, `without` a wage of its own, or `unknown`, because no file names it. It `hasCities` when it
// is complete and its files say something about a place: an entry without files has only the wage of the province.
export function coverageOf({ province, year, files, without, unknown = [] }, cityRows, regencies) {
  const isOfProvince = ({ code }) => code.startsWith(`${province}.`);
  const places = regencies.filter(isOfProvince);
  const rows = cityRows.filter((row) => Number(row.year) === year && isOfProvince(row));
  const named = [...rows.map(({ code }) => code), ...without];
  const listed = [...named, ...unknown];
  const hasFile = (row) => files.some(({ number }) => number === row.decision);
  const hasRow = ({ number }) => rows.some((row) => row.decision === number);
  const isComplete =
    listed.length === places.length &&
    places.every(({ code }) => listed.includes(code)) &&
    rows.every(hasFile) &&
    named.length > 0 === files.length > 0 &&
    // With more files, each decision of a governor has a row. The regulation of the ministry can have only wages that the
    // governors have too, and news can name only the places without a wage.
    (files.length < 2 || files.every((file) => namesOthers(file) || hasRow(file)));

  return { isComplete, hasCities: isComplete && files.length > 0 };
}
