<script setup>
import { computed, ref } from 'vue';
import PlaceCombo from './PlaceCombo.vue';
import { formatChange, formatPercent, formatRupiah } from '../lib/format.js';
import { useUrlState } from '../lib/use-url-state.js';
import { differenceOf, differenceText } from '../lib/versus.js';

const { cities, groups, labels } = defineProps({
  // Each city: { code, slug, name, province, values, minimum, hasFood, foodText, hasLpg, lpg, unusual }. `values` has a number, or null, for
  // each row of the groups. `minimum` says which minimum wage it is: { text, year, isSure }. `lpg` is the area of its LPG price,
  // and `unusual` has the ids of fees that are far from those of other cities.
  cities: { type: Array, required: true },
  // Each group: { title, note, rows }, and each row: { id, name, scope, isPercent, hasDifference, missing }. `missing` is the
  // text for a null, when we know the reason.
  groups: { type: Array, required: true },
  labels: { type: Object, required: true },
});

const CENTRAL_JAKARTA = '31.71';
const SURABAYA = '35.78';
const JAKARTA = '31';
const { locale } = labels;
const rows = groups.flatMap((group) => group.rows);
const first = ref(CENTRAL_JAKARTA);
const second = ref(SURABAYA);
const pair = computed(() => [first, second].map(({ value }) => cities.find(({ code }) => code === value)));

// The text under a number, which says what it is about.
const scopes = {
  minimum: ({ minimum }) => minimum.text,
  food: ({ foodText }) => foodText,
  lpg: ({ lpg }) => lpg,
  province: ({ province }) => province,
  jakarta: ({ code }) => (code.startsWith(JAKARTA) ? labels.allJakarta : ''),
  school: (city, { id }) =>
    [scopes.jakarta(city), city.unusual.includes(id) && labels.unusual].filter(Boolean).join('. '),
};

const read = computed(
  () =>
    new Map(
      rows.map((row, index) => {
        const values = pair.value.map((city) => city.values[index]);

        return [row.id, { values, difference: differenceOf(row, pair.value, values) }];
      }),
    ),
);

function showRow(row) {
  const { values, difference } = read.value.get(row.id);
  const format = row.isPercent ? formatPercent : formatRupiah;

  return {
    ...row,
    cells: values.map((value, index) =>
      value === null
        ? { text: row.missing ?? '–' }
        : { text: format(value, locale), scope: scopes[row.scope]?.(pair.value[index], row) },
    ),
    difference: difference === null ? '' : formatChange(difference, locale),
  };
}

const tables = computed(() => groups.map((group) => ({ ...group, rows: group.rows.map(showRow) })));

const fillNames = (text) =>
  text.replaceAll('{first}', () => pair.value[0].name).replaceAll('{second}', () => pair.value[1].name);

const answer = computed(() => {
  if (first.value === second.value) {
    return labels.choose;
  }

  return ['food', 'minimum']
    .map((id) => fillNames(differenceText(labels.sentences[id], read.value.get(id).difference, locale)))
    .join(' ');
});

useUrlState({
  kota: { state: first, allowed: () => cities.map(({ code }) => code), initial: () => CENTRAL_JAKARTA },
  dengan: {
    state: second,
    allowed: () => cities.map(({ code }) => code),
    initial: () => (first.value === SURABAYA ? CENTRAL_JAKARTA : SURABAYA),
  },
});
</script>

<template>
  <div class="versus">
    <div class="pickers">
      <PlaceCombo
        id="first"
        v-model="first"
        :cities="cities"
        :labels="{ ...labels, place: labels.first }"
        is-required
      />
      <PlaceCombo
        id="second"
        v-model="second"
        :cities="cities"
        :labels="{ ...labels, place: labels.second }"
        is-required
      />
    </div>
    <p class="answer" role="status">{{ answer }}</p>
    <div class="table-scroll">
      <table class="tbl">
        <thead>
          <tr>
            <th scope="col">{{ labels.number }}</th>
            <th v-for="(city, index) in pair" :key="index" scope="col" class="num">{{ city.name }}</th>
            <th scope="col" class="num">{{ labels.difference }}</th>
          </tr>
        </thead>
        <tbody v-for="group in tables" :key="group.title">
          <tr class="group">
            <th scope="rowgroup" colspan="4">
              <strong>{{ group.title }}</strong>
              <small>{{ group.note }}</small>
            </th>
          </tr>
          <tr v-for="row in group.rows" :key="row.id">
            <td>{{ row.name }}</td>
            <td v-for="(cell, index) in row.cells" :key="index" class="num">
              {{ cell.text }}
              <small v-if="cell.scope">{{ cell.scope }}</small>
            </td>
            <td class="num">{{ row.difference }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="difference-note muted small" v-html="fillNames(labels.note)"></p>
    <p class="actions">
      <a v-for="(city, index) in pair" :key="index" class="btn" :href="`${labels.cityHref}${city.slug}/`">{{
        labels.openCity.replace('{name}', city.name)
      }}</a>
    </p>
  </div>
</template>

<style scoped>
.versus {
  max-width: 860px;
  margin-top: var(--s-5);
}
.pickers {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: var(--s-3) var(--s-4);
}
.answer {
  margin: var(--s-4) 0;
  font-size: var(--fs-md);
}
.difference-note {
  margin-top: var(--s-3);
}
.tbl {
  table-layout: fixed;
}
.tbl :is(th, td) {
  white-space: normal;
  overflow-wrap: break-word;
}
.tbl thead th {
  height: auto;
  padding-block: var(--s-2);
}
.tbl thead th:first-child {
  width: 34%;
}
.tbl thead th:last-child {
  width: 16%;
}
.tbl small {
  display: block;
  color: var(--muted);
  font-size: var(--fs-2xs);
}
.tbl .group strong {
  color: var(--ink);
  font-size: var(--fs-md);
}
@media (max-width: 600px) {
  .tbl :is(th, td) {
    padding-inline: var(--s-2);
  }
  .tbl {
    font-size: var(--fs-xs);
  }
}
</style>
