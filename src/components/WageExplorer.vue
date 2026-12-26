<script setup>
import { computed, nextTick, onMounted, ref, shallowRef, watch } from 'vue';
import { formatChange, formatRupiah, formatShort } from '../lib/format.js';
import { priceColor, priceColors } from '../lib/map-colors.js';
import { priceSteps } from '../lib/prices.js';
import { tipSides, useMap } from '../lib/use-map.js';
import { useUrlState } from '../lib/use-url-state.js';
import '../styles/explorer.css';

const { provinces, labels } = defineProps({
  // From the highest wage to the lowest: { code, name, wage, change, history, buys: [{ name, amount }], cities }, where
  // cities is null, or { year, wages: [{ name, href, wage }] }.
  provinces: { type: Array, required: true },
  labels: { type: Object, required: true },
});

const { locale } = labels;
const province = ref('');
const borders = shallowRef([]);
const hasFailed = ref(false);
const hovered = ref(null);
const canvas = ref(null);
const list = ref(null);

const { theme, noMap } = useMap({
  canvas,
  scene: computed(() => scene.value),
  labels,
  onHover: hoverMap,
  onPick: pick,
});
const limits = priceSteps(provinces.map(({ wage }) => wage));
const scene = computed(() => ({
  hasDots: false,
  shapes: borders.value,
  colors: Object.fromEntries(provinces.map(({ code, wage }) => [code, priceColor(wage, limits, theme.value)])),
  cities: [],
  selected: province.value,
}));
const legend = computed(() =>
  priceColors(limits, theme.value).map((color, index) => ({
    color,
    text: index ? formatShort(limits[index - 1], locale) : '',
  })),
);
const highest = Math.max(...provinces.flatMap(({ history }) => history.map(({ wage }) => wage)));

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
  const target = provinces.find((item) => item.code === code);

  hovered.value = target ? { target, sides: tipSides(point, canvas.value), x: point.x, y: point.y } : null;
}

function pick(code) {
  hovered.value = null;
  province.value = code;
}

useUrlState({
  provinsi: { state: province, allowed: () => provinces.map(({ code }) => code), initial: () => '' },
});
// A province that the reader chose on the map can be far down in the list.
watch(province, async () => {
  await nextTick();
  list.value.querySelector('.is-selected')?.scrollIntoView({ block: 'nearest' });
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
        <span>{{ hovered.target.name }}</span>
        <strong>{{ formatRupiah(hovered.target.wage, locale) }}</strong>
        <span>{{ formatChange(hovered.target.change, locale) }} {{ labels.sinceYear }}</span>
      </div>
      <div class="map-legend">
        <p>{{ labels.legend }}</p>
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
      </div>
      <p v-if="hasFailed" role="alert">
        {{ labels.failed }} <button class="btn" type="button" @click="load">{{ labels.retry }}</button>
      </p>
      <p class="muted small">{{ labels.higher }}</p>
      <ul ref="list" class="food-list wage-list">
        <li v-for="item in provinces" :key="item.code" :class="{ 'is-selected': item.code === province }">
          <button
            type="button"
            :aria-expanded="item.code === province"
            @click="province = item.code === province ? '' : item.code"
          >
            <span>{{ item.name }}</span>
            <span class="food-price">{{ formatRupiah(item.wage, locale) }}</span>
            <span class="change">{{ formatChange(item.change, locale) }}</span>
          </button>
          <div v-if="item.code === province" class="wage-details">
            <h2 class="group-title">{{ labels.buys }}</h2>
            <dl class="buys">
              <div v-for="food in item.buys" :key="food.id">
                <dt>{{ food.name }}</dt>
                <dd>{{ food.amount ?? '–' }} {{ food.unit }}</dd>
              </div>
            </dl>
            <h2 class="group-title">{{ labels.history }}</h2>
            <ol class="years">
              <li v-for="{ year, wage } in item.history.toReversed()" :key="year">
                <span>{{ year }}</span>
                <span class="bar" aria-hidden="true"
                  ><span :style="{ width: `${(wage / highest) * 100}%` }"></span
                ></span>
                <span>{{ formatRupiah(wage, locale) }}</span>
              </li>
            </ol>
            <template v-if="item.cities">
              <h2 class="group-title">{{ labels.cities.replace('{year}', item.cities.year) }}</h2>
              <ul class="city-wages">
                <li v-for="city in item.cities.wages" :key="city.href">
                  <a :href="city.href">{{ city.name }}</a>
                  <span>{{ city.wage === null ? labels.noCityWage : formatRupiah(city.wage, locale) }}</span>
                </li>
              </ul>
            </template>
          </div>
        </li>
      </ul>
      <p class="muted small" v-html="labels.note"></p>
    </section>
  </div>
</template>

<style scoped>
.wage-list > li {
  flex-wrap: wrap;
  /* On a phone, the header and the menu cover the ends of the screen. */
  scroll-margin: calc(var(--header-h) + var(--s-2)) 0 80px;
}
.wage-details {
  flex: 0 0 100%;
  padding: var(--s-2) 12px var(--s-4);
  font-size: var(--fs-sm);
}
.buys {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--s-2) var(--s-4);
  margin: 0 0 var(--s-4);
}
.buys dt {
  color: var(--muted);
  font-size: var(--fs-xs);
}
.buys dd {
  margin: 0;
  font-weight: var(--fw-strong);
}
.city-wages {
  margin: 0;
  padding: 0;
  list-style: none;
}
.city-wages li {
  display: flex;
  justify-content: space-between;
  gap: var(--s-3);
  border: 0;
  padding: 3px 0;
}
/* The links of the other lists are icons. */
.city-wages a {
  display: inline;
  width: auto;
  margin: 0;
  color: var(--accent);
}
.city-wages span {
  font-variant-numeric: tabular-nums;
}
.years {
  margin: 0 0 var(--s-4);
  padding: 0;
  list-style: none;
}
.years li {
  display: grid;
  border: 0;
  grid-template-columns: 36px minmax(0, 1fr) 88px;
  align-items: center;
  gap: var(--s-3);
  padding: 2px 0;
  font-variant-numeric: tabular-nums;
}
.years li > :last-child {
  text-align: right;
}
.bar > span {
  display: block;
  height: 8px;
  border-radius: 0 3px 3px 0;
  background: var(--accent);
}
</style>
