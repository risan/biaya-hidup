<script setup>
import { computed, onMounted, ref, shallowRef, watch } from 'vue';
import PlaceCombo from './PlaceCombo.vue';
import { formatPercent } from '../lib/format.js';
import { changeColors, INFLATION_LIMITS, inflationColor } from '../lib/map-colors.js';
import { tipSides, useMap } from '../lib/use-map.js';
import { useUrlState } from '../lib/use-url-state.js';
import '../styles/explorer.css';

const { groups, cities, provinces, country, labels } = defineProps({
  // The kinds of goods and services, with their name.
  groups: { type: Array, required: true },
  cities: { type: Array, required: true },
  // The change in a year by province code.
  provinces: { type: Object, required: true },
  // The numbers of the country, for the first HTML: { yearly, monthly, groups }.
  country: { type: Object, required: true },
  labels: { type: Object, required: true },
});

// All goods and services together.
const ALL = '';
const { locale } = labels;
const group = ref(ALL);
const city = ref('');
const latest = shallowRef(null);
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
const cityByCode = new Map(cities.map((item) => [item.code, item]));
const items = [{ id: ALL, name: labels.allGroups }, ...groups];
const groupName = computed(() => items.find(({ id }) => id === group.value).name);
const selectedCity = computed(() => cityByCode.get(city.value));
const valueOf = (numbers, id) => (id === ALL ? numbers?.yearly : numbers?.groups[id]) ?? null;
const cityValue = (code) => valueOf(latest.value?.places[code], group.value);
const shown = computed(() => (city.value ? latest.value?.places[city.value] : country));

const scene = computed(() => ({
  hasDots: true,
  shapes: borders.value,
  // The site has the numbers of a group only by city. Then a province must not look grey, which has a meaning here.
  colors: Object.fromEntries(
    Object.entries(provinces).map(([code, percent]) => [
      code,
      group.value === ALL ? inflationColor(percent, theme.value) : 'transparent',
    ]),
  ),
  cities: latest.value
    ? cities
        .filter(({ code }) => cityValue(code) !== null)
        .map(({ code, name, point }) => ({
          code,
          point,
          color: inflationColor(cityValue(code), theme.value),
          text: `${name}\n${formatPercent(cityValue(code), locale)}`,
        }))
    : [],
  selected: city.value,
}));
const legend = computed(() =>
  changeColors(theme.value).map((color, index) => ({
    color,
    text: index ? `${INFLATION_LIMITS[index - 1].toLocaleString(locale)}%` : '',
  })),
);

async function load() {
  hasFailed.value = false;

  try {
    const [response, { loadBorders }] = await Promise.all([
      fetch('/api/inflasi/latest.json'),
      import('../lib/borders.js'),
    ]);

    if (!response.ok) {
      throw new Error(`Inflation: ${response.status}`);
    }

    latest.value = await response.json();
    borders.value = await loadBorders('provinces');
  } catch (error) {
    console.warn(error);
    hasFailed.value = true;
  }
}

function hoverMap(code, point) {
  const target = cityByCode.get(code);

  hovered.value = target ? { target, sides: tipSides(point, canvas.value), x: point.x, y: point.y } : null;
}

function pick(code) {
  hovered.value = null;
  city.value = code;
}

useUrlState({
  kelompok: { state: group, allowed: () => groups.map(({ id }) => id), initial: () => ALL },
  kota: { state: city, allowed: () => cities.map(({ code }) => code), initial: () => '' },
});
watch(city, () => {
  if (selectedCity.value) {
    flyTo(selectedCity.value.point);
  }
});
onMounted(load);
</script>

<template>
  <div class="map-page" :style="{ '--map-icon-filter': theme === 'dark' ? 'invert(1)' : 'none' }">
    <section class="map-view" :aria-label="labels.mapLabel">
      <div ref="canvas" class="map-canvas"></div>
      <p v-if="noMap" class="map-message">{{ labels.noMap }}</p>
      <div class="map-card">
        <strong>{{ groupName }}</strong>
      </div>
      <div
        v-if="hovered"
        :class="['map-tip', hovered.sides]"
        :style="{ left: `${hovered.x}px`, top: `${hovered.y}px` }"
      >
        <span>{{ hovered.target.name }}, {{ hovered.target.province }}</span>
        <strong>{{ formatPercent(cityValue(hovered.target.code), locale) }}</strong>
        <span class="muted">{{ labels.inYear }}</span>
      </div>
      <div v-if="latest" class="map-legend">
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
      <PlaceCombo v-model="city" :cities="cities" :labels="labels" />
      <p v-if="hasFailed" role="alert">
        {{ labels.failed }} <button class="btn" type="button" @click="load">{{ labels.retry }}</button>
      </p>
      <div>
        <h2 class="group-title">{{ labels.groupsTitle }}</h2>
        <ul class="food-list group-list">
          <li v-for="item in items" :key="item.id" :class="{ 'is-selected': item.id === group }">
            <button type="button" :aria-pressed="item.id === group" @click="group = item.id">
              <component :is="item.id === ALL ? 'strong' : 'span'">{{ item.name }}</component>
              <span class="food-price">{{ formatPercent(valueOf(shown, item.id), locale) }}</span>
            </button>
          </li>
        </ul>
      </div>
      <p class="muted small">{{ labels.inMonth }} <b>{{ formatPercent(shown?.monthly, locale) }}</b></p>
      <p v-if="selectedCity">
        <a class="btn" :href="`${labels.cityHref}${selectedCity.slug}/`">{{
          labels.openCity.replace('{name}', selectedCity.name)
        }}</a>
      </p>
      <p class="muted small">
        {{ labels.note }} {{ group === ALL ? labels.noteProvinces : labels.noteGroup }}
        <span v-html="labels.links"></span>
      </p>
    </section>
  </div>
</template>

<style scoped>
.group-list button {
  grid-template-columns: minmax(0, 1fr) auto;
}
</style>
