// Functions that our components use and that older phones do not have: Map.groupBy came to iPhones with iOS 17.4, and
// the other two with iOS 16.
const missing = [
  [
    Map,
    'groupBy',
    (items, keyOf) => {
      const groups = new Map();
      let index = 0;

      for (const item of items) {
        const key = keyOf(item, index);

        index += 1;

        if (groups.has(key)) {
          groups.get(key).push(item);
        } else {
          groups.set(key, [item]);
        }
      }

      return groups;
    },
  ],
  [
    Array.prototype,
    'toSorted',
    function toSorted(compare) {
      return [...this].sort(compare);
    },
  ],
  [
    Array.prototype,
    'toReversed',
    function toReversed() {
      return [...this].reverse();
    },
  ],
];

for (const [target, name, value] of missing) {
  if (!target[name]) {
    // Not a plain assignment, which a `for…in` over an array would find.
    Object.defineProperty(target, name, { value, writable: true, configurable: true });
  }
}
