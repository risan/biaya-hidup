// Scrolls a row of choices sideways, never the page, until the selected one is in view.
export function showSelected(list) {
  const selected = list.querySelector('[aria-pressed="true"]');

  if (!selected) {
    return;
  }

  const left = selected.offsetLeft - list.scrollLeft;
  const right = left + selected.offsetWidth - list.clientWidth;

  if (left < 0) {
    list.scrollLeft += left;
  } else if (right > 0) {
    list.scrollLeft += right;
  }
}
