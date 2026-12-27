<script setup>
import { computed, onMounted, ref } from 'vue';
import PlaceCombo from './PlaceCombo.vue';
import { formatList, formatNumber, formatRupiah, formatShare } from '../lib/format.js';
import { countAdults, familyNeed } from '../lib/living-wage-steps.js';
import { useUrlState } from '../lib/use-url-state.js';
import '../styles/explorer.css';

const { cities, labels } = defineProps({
  // Each city: { code, slug, name, province, day, foodNote, rent, minimum, others, feesNote }. `day` is the cost of the food of an
  // adult for a day. `rent` and each of the `others` can be null.
  cities: { type: Array, required: true },
  labels: { type: Object, required: true },
});

const CENTRAL_JAKARTA = '31.71';
const JAKARTA = '31';
// Fifteen digits still fit in a number.
const MAX_DIGITS = 15;
// The need is an estimate, so a smaller difference says nothing.
const SMALLEST = 0.05;
const { locale } = labels;
const digits = ref('5000000');
const adults = ref('2');
const children = ref('2');
const city = ref(CENTRAL_JAKARTA);

const rupiah = (value) => formatRupiah(value, locale);
const typed = computed(() => (digits.value ? formatNumber(Number(digits.value), locale) : ''));
const salary = computed(() => Number(digits.value));
const place = computed(() => cities.find(({ code }) => code === city.value));
const need = computed(() => familyNeed(place.value.day, countAdults(Number(adults.value), Number(children.value))));
const textOf = (texts, wanted) => texts.find(([value]) => value === wanted)[1];
const family = computed(() =>
  formatList(
    [
      textOf(labels.adultTexts, adults.value),
      ...(children.value === '0' ? [] : [textOf(labels.childTexts, children.value)]),
    ],
    locale,
  ),
);

const answer = computed(() => {
  if (!salary.value) {
    return labels.empty;
  }

  const difference = salary.value - need.value.total;
  const isSame = Math.abs(difference) < need.value.total * SMALLEST;
  const text = labels.answers[isSame ? 'same' : difference > 0 ? 'more' : 'less'];

  return text
    .replace('{difference}', rupiah(Math.abs(difference)))
    .replace('{family}', family.value)
    .replace('{place}', () => place.value.name)
    .replace('{need}', rupiah(need.value.total));
});

const compared = computed(() => {
  const rows = [
    { name: labels.yours, wage: salary.value, isOurs: true },
    { name: labels.need, wage: need.value.total },
    place.value.minimum,
  ];
  const highest = Math.max(...rows.map(({ wage }) => wage));

  return rows.map((row) => ({ ...row, width: `${(row.wage / highest) * 100}%` }));
});

const jakartaNote = computed(() => (city.value.startsWith(JAKARTA) ? labels.allJakarta : null));

// What is left after a cost, or that there is not enough.
const leftRow = (name, left) =>
  left < 0
    ? { name, text: labels.notEnough, isTotal: true }
    : { name, text: rupiah(left), share: formatShare(left / salary.value, locale), isTotal: true };
const costs = computed(() => {
  const { rent, foodNote } = place.value;
  const { food } = need.value;
  const costRow = (name, cost, note) => ({
    name,
    text: rupiah(cost),
    share: formatShare(cost / salary.value, locale),
    note,
  });

  return [
    costRow(labels.food, food, foodNote),
    leftRow(labels.afterFood, salary.value - food),
    ...(rent === null
      ? [{ name: labels.rent, text: '–', note: labels.noRent }]
      : [costRow(labels.rent, rent, jakartaNote.value), leftRow(labels.afterRent, salary.value - food - rent)]),
  ];
});
const others = computed(() =>
  place.value.others.map((price, index) => ({
    name: labels.otherNames[index],
    text: price === null ? labels.unknown : rupiah(price),
  })),
);

// On a slow phone, a reader can fill in the form before Vue starts, which then puts the first values back.
const early = import.meta.env.SSR
  ? {}
  : Object.fromEntries(['salary', 'adults', 'children'].map((id) => [id, document.querySelector(`#${id}`)?.value]));

function setSalary(text) {
  digits.value = text.replace(/\D/g, '').slice(0, MAX_DIGITS);
}

function input({ target }) {
  setSalary(target.value);
  // Vue leaves the box alone when the number is the same, for example after a letter.
  target.value = typed.value;
}

// The salary is private, so it never comes into the address.
useUrlState({
  kota: { state: city, allowed: () => cities.map(({ code }) => code), initial: () => CENTRAL_JAKARTA },
});
onMounted(() => {
  setSalary(early.salary ?? digits.value);
  adults.value = early.adults ?? adults.value;
  children.value = early.children ?? children.value;
});
</script>

<template>
  <div class="salary">
    <div class="card form">
      <div class="field">
        <label for="salary">{{ labels.salary }}</label>
        <span class="amount"
          ><span>Rp</span
          ><input id="salary" type="text" inputmode="numeric" autocomplete="off" :value="typed" @input="input"
        /></span>
      </div>
      <PlaceCombo v-model="city" :cities="cities" :labels="labels" is-required />
      <div class="field">
        <label for="adults">{{ labels.adults }}</label>
        <select id="adults" v-model="adults">
          <option v-for="[value, text] in labels.adultTexts" :key="value" :value="value">{{ text }}</option>
        </select>
      </div>
      <div class="field">
        <label for="children">{{ labels.children }}</label>
        <select id="children" v-model="children">
          <option v-for="[value, text] in labels.childTexts" :key="value" :value="value">{{ text }}</option>
        </select>
      </div>
    </div>
    <p class="answer" role="status">{{ answer }}</p>
    <ul class="compared">
      <li v-for="row in compared" :key="row.name" :class="{ 'is-ours': row.isOurs }">
        <span>{{ row.name }}</span>
        <b>{{ rupiah(row.wage) }}</b>
        <span class="bar" aria-hidden="true"><span :style="{ width: row.width }"></span></span>
        <small v-if="row.note" class="muted">{{ row.note }}</small>
      </li>
    </ul>
    <div v-if="salary" class="table-scroll">
      <table class="tbl">
        <thead>
          <tr>
            <th scope="col">{{ labels.first }}</th>
            <th scope="col" class="num">{{ labels.amount }}</th>
            <th scope="col" class="num">{{ labels.share }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in costs" :key="row.name" :class="{ total: row.isTotal }">
            <td>
              {{ row.name }}
              <small v-if="row.note">{{ row.note }}</small>
            </td>
            <td class="num">{{ row.text }}</td>
            <td class="num">{{ row.share }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <h2>{{ labels.others.replace('{place}', () => place.name) }}</h2>
    <div class="table-scroll">
      <table class="tbl">
        <tbody>
          <tr v-for="row in others" :key="row.name">
            <td>{{ row.name }}</td>
            <td class="num">{{ row.text }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-if="place.feesNote" class="muted small">{{ place.feesNote }}</p>
    <p v-if="jakartaNote" class="muted small">{{ labels.oneJakarta }}</p>
    <p class="actions">
      <a class="btn" :href="`${labels.cityHref}${place.slug}/`">{{ labels.openCity.replace('{name}', place.name) }}</a>
    </p>
  </div>
</template>

<style scoped>
.salary {
  max-width: 860px;
  margin-top: var(--s-5);
}
.form {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 180px), 1fr));
  align-items: end;
  gap: var(--s-4);
}
.field label {
  display: block;
  margin-bottom: var(--s-2);
  color: var(--muted);
  font-size: var(--fs-xs);
}
.amount {
  display: flex;
  align-items: center;
  gap: var(--s-1);
}
.field :is(input, select) {
  width: 100%;
  min-width: 0;
}
.answer {
  margin: var(--s-5) 0;
  font-size: var(--fs-md);
}
.compared {
  margin-bottom: var(--s-5);
}
.tbl :is(th, td) {
  white-space: normal;
}
.tbl small {
  display: block;
  color: var(--muted);
  font-size: var(--fs-2xs);
}
.tbl .total {
  font-weight: var(--fw-strong);
}
</style>
