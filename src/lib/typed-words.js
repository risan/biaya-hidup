// What a reader typed into a box that already had a text, wherever the cursor was. Deleting a part of the text is no search.
export function typedWords(value, text) {
  let start = 0;

  while (start < Math.min(value.length, text.length) && value[start] === text[start]) {
    start += 1;
  }

  let end = 0;

  while (end < Math.min(value.length, text.length) - start && value.at(-1 - end) === text.at(-1 - end)) {
    end += 1;
  }

  const words = value.slice(start, value.length - end).trim();

  // Without the whole text around them, the first letters can be the same by chance: "Semarang" and "Semua kota".
  return words && start + end < text.length ? value.trim() : words;
}
