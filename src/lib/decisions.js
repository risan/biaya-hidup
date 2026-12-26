// Every place of a province has a row from one of the files of this decision, or the decision says that it has no wage of its
// own, or it is one of the `unknown` ones that no file names. With more files, each decision of
// a governor has a row. The regulation of the ministry can have only wages that the governors have too.
export function isRead({ province, year, files, without, unknown = [] }, cityRows, regencies) {
  const isOfProvince = ({ code }) => code.startsWith(`${province}.`);
  const hasRow = ({ number }) => found.some((row) => row.decision === number);
  const found = cityRows.filter(
    (row) => Number(row.year) === year && isOfProvince(row) && files.some(({ number }) => row.decision === number),
  );
  const codesOf = (places) => places.map(({ code }) => code);

  return (
    (files.length === 1 || files.every((file) => file.isMinistry || hasRow(file))) &&
    String([...codesOf(found), ...without, ...unknown].sort()) ===
      String(codesOf(regencies.filter(isOfProvince)).sort())
  );
}
