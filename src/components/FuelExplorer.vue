<script setup>
import { computed, onMounted, ref, shallowRef } from 'vue';
import { parseCsv } from '../lib/csv.js';
import { formatDate, formatRupiah } from '../lib/format.js';
import { fuelHistory, fuelPrice } from '../lib/fuel-prices.js';
import { priceColors, UNKNOWN } from '../lib/map-colors.js';
import { tipSides, useMap } from '../lib/use-map.js';
import { useUrlState } from '../lib/use-url-state.js';
import '../styles/explorer.css';

const { fuels, regions, labels } = defineProps({
  // Each fuel has `groups` from the lowest price to the highest, as { price, names }, and `csv`: the text of its file,
  // which is much smaller here than its rows.
  fuels: { type: Array, required: true },
  regions: { type: Array, required: true },
  labels: { type: Object, required: true },
});

const { locale } = labels;
const JAKARTA = '31';
const rowsOf = Object.fromEntries(fuels.map(({ id, csv }) => [id, parseCsv(csv)]));
const fuel = ref(fuels[0].id);
const region = ref(JAKARTA);
const borders = shallowRef([]);
const hasFailed = ref(false);
const hovered = ref(null);
const canvas = ref(null);

const { theme, noMap } = useMap({
  canvas,
  scene: computed(() => scene.value),
  labels,
  onHover: hoverMap,
  onPick: pick,
});
const selected = computed(() => fuels.find(({ id }) => id === fuel.value));
const regionName = computed(() => regions.find(({ code }) => code === region.value).name);
const priceOf = (code, id = fuel.value) => fuelPrice(rowsOf[id], code);
const priceText = (price) => (price === null ? labels.notSold : formatRupiah(price, locale));
// Few prices are different, so each one has its own colour, up to the six colours of the map. Then the next prices share
// one. A city has no shape on this map.
const legend = computed(() => {
  const prices = [...new Set(regions.filter(({ code }) => !code.includes('.')).map(({ code }) => priceOf(code)))];
  const known = prices.filter((price) => price !== null).sort((a, b) => a - b);
  const colors = priceColors(known.slice(1, 6), theme.value);

  return [
    ...known.map((price, index) => ({ price, color: colors[Math.floor((index * colors.length) / known.length)] })),
    ...(prices.includes(null) ? [{ price: null, color: UNKNOWN[theme.value] }] : []),
  ];
});
const scene = computed(() => ({
  hasDots: false,
  shapes: borders.value,
  colors: Object.fromEntries(
    regions.map(({ code }) => [code, legend.value.find(({ price }) => price === priceOf(code))?.color]),
  ),
  cities: [],
  selected: region.value,
}));
const history = computed(() => fuelHistory(rowsOf[fuel.value], region.value));
const highest = computed(() => Math.max(...history.value.map(({ price }) => price)));

function daysText(from, until) {
  const [start, end] = [from, until].map((date) => (date ? formatDate(date, locale) : labels.now));

  return start === end ? start : `${start} – ${end}`;
}

async function load() {
  hasFailed.value = false;

  try {
    const { loadBorders } = await import('../lib/borders.js');

    borders.value = await loadBorders('provinces');
  } catch (error) {
    console.warn(error);
    hasFailed.value = true;
  }
}

function hoverMap(code, point) {
  const target = regions.find((item) => item.code === code);

  hovered.value = target ? { target, sides: tipSides(point, canvas.value), x: point.x, y: point.y } : null;
}

function pick(code) {
  hovered.value = null;

  if (code) {
    region.value = code;
  }
}

useUrlState({
  bbm: { state: fuel, allowed: () => fuels.map(({ id }) => id), initial: () => fuels[0].id },
  wilayah: { state: region, allowed: () => regions.map(({ code }) => code), initial: () => JAKARTA },
});
onMounted(load);
</script>

<template>
  <div class="map-page" :style="{ '--map-icon-filter': theme === 'dark' ? 'invert(1)' : 'none' }">
    <section class="map-view" :aria-label="labels.mapLabel">
      <div ref="canvas" class="map-canvas"></div>
      <p v-if="noMap" class="map-message">{{ labels.noMap }}</p>
      <div class="map-card">
        <strong>{{ selected.name }}</strong>
      </div>
      <div
        v-if="hovered"
        :class="['map-tip', hovered.sides]"
        :style="{ left: `${hovered.x}px`, top: `${hovered.y}px` }"
      >
        <span>{{ hovered.target.name }}</span>
        <strong>{{ priceText(priceOf(hovered.target.code)) }}</strong>
      </div>
      <div class="map-legend">
        <p>{{ labels.legend }}</p>
        <ul class="exact">
          <li v-for="{ price, color } in legend" :key="price">
            <span class="swatch" :style="{ background: color }"></span>{{ priceText(price) }}
          </li>
        </ul>
      </div>
    </section>
    <section class="map-panel" :aria-label="labels.title">
      <div>
        <h1 class="page-title">{{ labels.title }}</h1>
        <p class="lede">{{ labels.lede }}</p>
      </div>
      <label class="region">
        <span>{{ labels.region }}</span>
        <select v-model="region" class="input">
          <option v-for="{ code, name } in regions" :key="code" :value="code">{{ name }}</option>
        </select>
      </label>
      <p v-if="hasFailed" role="alert">
        {{ labels.failed }} <button class="btn" type="button" @click="load">{{ labels.retry }}</button>
      </p>
      <ul class="food-list fuel-list">
        <li v-for="item in fuels" :key="item.id" :class="{ 'is-selected': item.id === fuel }">
          <button type="button" :aria-pressed="item.id === fuel" @click="fuel = item.id">
            <span>{{ item.name }}</span>
            <span :class="priceOf(region, item.id) === null ? 'muted' : 'food-price'">{{
              priceText(priceOf(region, item.id))
            }}</span>
          </button>
        </li>
      </ul>
      <div v-if="history.length">
        <h2 class="group-title">
          {{ labels.history.replace('{name}', selected.name).replace('{region}', regionName) }}
        </h2>
        <ol class="periods">
          <li v-for="{ from, until, price, isNotSold } in history" :key="from" :class="{ muted: price === null }">
            <span>{{ daysText(from, until) }}</span>
            <span v-if="price !== null" class="bar" aria-hidden="true"
              ><span :style="{ width: `${(price / highest) * 100}%` }"></span
            ></span>
            <span>{{ price === null && !isNotSold ? labels.noData : priceText(price) }}</span>
          </li>
        </ol>
      </div>
      <div class="by-region">
        <h2 class="group-title">{{ labels.byRegion.replace('{name}', selected.name) }}</h2>
        <dl>
          <div v-for="{ price, names } in selected.groups" :key="price">
            <dt>{{ formatRupiah(price, locale) }}</dt>
            <dd>{{ names }}</dd>
          </div>
        </dl>
      </div>
      <p class="muted small" v-html="labels.note"></p>
    </section>
  </div>
</template>

<style scoped>
.periods .muted {
  grid-template-columns: minmax(0, 1fr) auto;
}
.region span {
  display: block;
  margin-bottom: var(--s-2);
  color: var(--muted);
  font-size: var(--fs-xs);
}
.region select {
  width: 100%;
}
.fuel-list button {
  grid-template-columns: minmax(0, 1fr) auto;
}
.map-legend .exact {
  display: grid;
  gap: var(--s-1);
  margin: 0;
  padding: 0;
  list-style: none;
}
.map-legend .exact li {
  display: flex;
  align-items: center;
  gap: var(--s-2);
  width: auto;
  text-indent: 0;
}
.map-legend .exact .swatch {
  width: 18px;
  height: 10px;
}
.by-region dl {
  display: grid;
  gap: var(--s-2);
  margin: 0;
  font-size: var(--fs-sm);
}
.by-region dl > div {
  display: grid;
  grid-template-columns: 72px minmax(0, 1fr);
  gap: var(--s-3);
}
.by-region dt {
  font-weight: var(--fw-strong);
}
.by-region dd {
  margin: 0;
  color: var(--ink-2);
}
.periods {
  margin: 0;
  padding: 0;
  font-size: var(--fs-sm);
  list-style: none;
}
.periods li {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 64px 80px;
  align-items: center;
  gap: var(--s-3);
  padding: 2px 0;
  font-variant-numeric: tabular-nums;
}
.periods li > :last-child {
  text-align: right;
}
.bar > span {
  display: block;
  height: 8px;
  border-radius: 0 3px 3px 0;
  background: var(--accent);
}
</style>
