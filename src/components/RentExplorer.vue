<script setup>
import { computed, onMounted, ref, shallowRef, watch } from 'vue';
import PlaceCombo from './PlaceCombo.vue';
import SegFilter from './SegFilter.vue';
import { formatRupiah, formatShort } from '../lib/format.js';
import { priceColor, priceColors } from '../lib/map-colors.js';
import { priceSteps } from '../lib/prices.js';
import { tipSides, useMap } from '../lib/use-map.js';
import { useUrlState } from '../lib/use-url-state.js';
import '../styles/explorer.css';

const { places, middle, labels } = defineProps({
  // Each place: { code, name, province, point, page, rent, minimum }. `rent` has the rupiah per month of each kind, and
  // `minimum` is the row of its minimum wage: { name, wage, note }.
  places: { type: Array, required: true },
  // The middle rent of each kind.
  middle: { type: Object, required: true },
  labels: { type: Object, required: true },
});

const { locale } = labels;
const KINDS = Object.keys(middle);
const LISTED = 5;
const kind = ref(KINDS[0]);
const city = ref('');
const borders = shallowRef([]);
const hasFailed = ref(false);
const hovered = ref(null);
const canvas = ref(null);

const { theme, noMap, flyTo } = useMap({
  canvas,
  scene: computed(() => scene.value),
  labels,
  onHover: hoverMap,
  onPick: pick,
});
const rupiah = (value) => formatRupiah(value, locale);
const sorted = computed(() => places.toSorted((a, b) => b.rent[kind.value] - a.rent[kind.value]));
const limits = computed(() => priceSteps(places.map(({ rent }) => rent[kind.value])));
const colorOf = ({ rent }) => priceColor(rent[kind.value], limits.value, theme.value);
const place = computed(() => places.find(({ code }) => code === city.value));
const scene = computed(() => ({
  hasDots: true,
  shapes: borders.value,
  // BPS has no rent of a province. Grey would mean that it is not known.
  colors: Object.fromEntries(borders.value.map(({ properties }) => [properties.code, 'transparent'])),
  cities: places.map((item) => ({
    code: item.code,
    point: item.point,
    color: colorOf(item),
    text: `${item.name}\n${rupiah(item.rent[kind.value])}`,
  })),
  selected: city.value,
}));
const legend = computed(() =>
  priceColors(limits.value, theme.value).map((color, index) => ({
    color,
    text: index ? formatShort(limits.value[index - 1], locale) : '',
  })),
);
const compared = computed(() => {
  const rent = place.value?.rent ?? middle;
  const rows = [
    ...KINDS.map((id) => ({ name: labels.names[id], wage: rent[id], isOurs: id === kind.value })),
    ...(place.value ? [place.value.minimum] : []),
  ];
  const highest = Math.max(...rows.map(({ wage }) => wage));

  return rows.map((row) => ({ ...row, width: `${(row.wage / highest) * 100}%` }));
});
const lists = computed(() => [
  { title: labels.highest, items: sorted.value.slice(0, LISTED) },
  { title: labels.lowest, items: sorted.value.slice(-LISTED).toReversed() },
]);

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
  const target = places.find((item) => item.code === code);

  hovered.value = target ? { target, sides: tipSides(point, canvas.value), x: point.x, y: point.y } : null;
}

function pick(code) {
  hovered.value = null;
  city.value = code;
}

useUrlState({
  jenis: { state: kind, allowed: () => KINDS, initial: () => KINDS[0] },
  kota: { state: city, allowed: () => places.map(({ code }) => code), initial: () => '' },
});
watch(city, () => {
  if (place.value) {
    flyTo(place.value.point);
  }
});
onMounted(load);
</script>

<template>
  <div class="map-page" :style="{ '--map-icon-filter': theme === 'dark' ? 'invert(1)' : 'none' }">
    <section class="map-view" :aria-label="labels.mapLabel">
      <div ref="canvas" class="map-canvas"></div>
      <p v-if="noMap" class="map-message">{{ labels.noMap }}</p>
      <div
        v-if="hovered"
        :class="['map-tip', hovered.sides]"
        :style="{ left: `${hovered.x}px`, top: `${hovered.y}px` }"
      >
        <span>{{ hovered.target.name }}, {{ hovered.target.province }}</span>
        <strong>{{ rupiah(hovered.target.rent[kind]) }}</strong>
        <span class="muted">{{ labels.perMonth }}</span>
      </div>
      <div class="map-legend">
        <p>{{ labels.legends[kind] }}</p>
        <ol>
          <li v-for="step in legend" :key="step.color">
            <span class="swatch" :style="{ background: step.color }"></span>{{ step.text }}
          </li>
        </ol>
      </div>
    </section>
    <section class="map-panel" :aria-label="labels.title">
      <div>
        <h1 class="page-title">{{ labels.title }}</h1>
        <p class="lede">{{ labels.lede }}</p>
        <p>{{ labels.size }}</p>
      </div>
      <div>
        <SegFilter
          v-model="kind"
          :options="KINDS.map((id) => ({ value: id, label: labels.kinds[id] }))"
          :label="labels.kindLabel"
        />
        <p class="kind-note muted small">{{ labels.kindNotes[kind] }}</p>
      </div>
      <PlaceCombo v-model="city" :cities="places" :labels="labels" />
      <p v-if="hasFailed" role="alert">
        {{ labels.failed }} <button class="btn" type="button" @click="load">{{ labels.retry }}</button>
      </p>
      <div role="status">
        <h2 class="group-title">{{ place ? place.name : labels.middle }}, {{ labels.perMonth }}</h2>
        <ul class="compared">
          <li v-for="row in compared" :key="row.name" :class="{ 'is-ours': row.isOurs }">
            <span>{{ row.name }}</span>
            <b>{{ rupiah(row.wage) }}</b>
            <span class="bar" aria-hidden="true"><span :style="{ width: row.width }"></span></span>
            <small v-if="row.note" class="muted">{{ row.note }}</small>
          </li>
        </ul>
      </div>
      <p v-if="place">
        <a class="btn" :href="`${labels.cityHref}${place.page}/`">{{
          labels.openCity.replace('{name}', place.name)
        }}</a>
      </p>
      <div v-for="list in lists" :key="list.title">
        <h2 class="group-title">{{ list.title }}</h2>
        <ul class="food-list rent-list">
          <li v-for="item in list.items" :key="item.code" :class="{ 'is-selected': item.code === city }">
            <button type="button" :aria-pressed="item.code === city" @click="city = item.code">
              <span>{{ item.name }}</span>
              <span class="food-price">{{ rupiah(item.rent[kind]) }}</span>
            </button>
          </li>
        </ul>
      </div>
      <p class="muted small" v-html="labels.note"></p>
    </section>
  </div>
</template>

<style scoped>
.kind-note {
  margin: var(--s-2) 0 0;
}
.rent-list button {
  grid-template-columns: minmax(0, 1fr) auto;
}
</style>
