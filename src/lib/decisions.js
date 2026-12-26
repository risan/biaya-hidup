// Every place of a province has a row from this decision, or the decision says that it has no wage of its own.
export function isRead({ province, year, number, without }, cityRows, regencies) {
  const isOfProvince = ({ code }) => code.startsWith(`${province}.`);
  const found = cityRows.filter((row) => Number(row.year) === year && row.decision === number && isOfProvince(row));
  const codesOf = (places) => places.map(({ code }) => code);

  return String([...codesOf(found), ...without].sort()) === String(codesOf(regencies.filter(isOfProvince)).sort());
}
