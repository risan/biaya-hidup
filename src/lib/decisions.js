// Every place of a province has a row from this decision, or the decision says that it has no wage of its own, or it is one
// of the `unknown` ones that the decision does not name.
export function isRead({ province, year, number, without, unknown = [] }, cityRows, regencies) {
  const isOfProvince = ({ code }) => code.startsWith(`${province}.`);
  const found = cityRows.filter((row) => Number(row.year) === year && row.decision === number && isOfProvince(row));
  const codesOf = (places) => places.map(({ code }) => code);

  return (
    String([...codesOf(found), ...without, ...unknown].sort()) ===
    String(codesOf(regencies.filter(isOfProvince)).sort())
  );
}
