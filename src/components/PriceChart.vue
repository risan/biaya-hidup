<script setup>
import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue';
import SegFilter from './SegFilter.vue';
import { formatDate, formatMonth, formatPercent, formatPrice, formatShort } from '../lib/format.js';
import { intlLocale } from '../lib/i18n.js';
import { fillForward } from '../lib/prices.js';

const props = defineProps({
  // One of the two lists has a single item on the page of that item, and then there is no choice for it.
  foods: { type: Array, required: true },
  cities: { type: Array, required: true },
  food: { type: String, required: true },
  city: { type: String, default: '' },
  // The folder of the files under /api/. A page can have a chart for each of two surveys.
  folder: { type: String, default: 'cities' },
  // Inflation by month instead of prices by day: in percent, and with longer ranges.
  isInflation: { type: Boolean, default: false },
  labels: { type: Object, required: true },
});

const DAY = 86_400;
const RANGES = props.isInflation
  ? { '5y': 1826, '20y': 7305, all: Infinity }
  : { '3m': 91, '1y': 365, '5y': 1826, all: Infinity };
const { locale } = props.labels;
const showValue = props.isInflation ? formatPercent : formatPrice;
const showAxis = props.isInflation ? (value) => `${value.toLocaleString(intlLocale(locale))}%` : formatShort;
const showDay = (day) => (props.isInflation ? formatMonth(day.slice(0, 7), locale) : formatDate(day, locale));
const food = ref(props.food);
// The slug of a city, or an empty text for the average alone.
const city = ref(props.city);
// On a slow phone, a reader can choose before Vue starts, which then puts the menus back.
const chosen = (id) => (import.meta.env.SSR ? undefined : document.querySelector(id)?.value);
const early = { food: chosen(`#${props.folder}-food`), city: chosen(`#${props.folder}-city`) };
const range = ref(props.isInflation ? '5y' : '1y');
const box = ref(null);
const tip = ref(null);
const files = shallowRef({});
// The names of the files that did not load, and of those on their way.
const failed = ref([]);
const loading = new Set();
const rangeOptions = Object.keys(RANGES).map((value) => ({ value, label: props.labels.ranges[value] }));
const provinces = [...Map.groupBy(props.cities, ({ province }) => province)];
const cityName = computed(() => props.cities.find(({ slug }) => slug === city.value)?.name);

// One of two files can be older, from a cache, so the days can differ.
function pricesOn(days, file) {
  const prices = props.isInflation ? file.inflation[food.value] : fillForward(file.foods[food.value], file.dates);
  const byDay = new Map(file.dates.map((day, index) => [day, prices[index]]));

  return days.map((day) => byDay.get(day) ?? null);
}

const names = computed(() => ['indonesia', city.value].filter(Boolean));
const hasFailed = computed(() => names.value.some((name) => failed.value.includes(name)));
const lines = computed(() => {
  if (names.value.some((name) => !files.value[name])) {
    return null;
  }

  const { dates } = files.value.indonesia;
  const from = Date.parse(dates.at(-1)) / 1000 - RANGES[range.value] * DAY;
  const times = dates.map((date) => Date.parse(date) / 1000);
  const first = Math.max(
    0,
    times.findIndex((time) => time >= from),
  );

  const columns = names.value.map((name) => pricesOn(dates, files.value[name]));
  // Before 2024, the change in a year is there only for December. Months without a number are not on the line.
  const isShown = (index) => index >= first && (!props.isInflation || columns.some((column) => column[index] !== null));

  return [times, ...columns].map((column) => column.filter((_, index) => isShown(index)));
});
let chart = null;
let Plot = null;
let observer = null;
let tipTimer = null;

async function loadFile(name) {
  if (files.value[name] || loading.has(name)) {
    return;
  }

  loading.add(name);
  failed.value = failed.value.filter((other) => other !== name);

  try {
    const response = await fetch(`/api/${props.folder}/${name}.json`);

    if (!response.ok) {
      throw new Error(`${name}: ${response.status}`);
    }

    // First the file: another one can arrive during the wait.
    const file = await response.json();

    files.value = { ...files.value, [name]: file };
  } catch (error) {
    console.warn(error);
    failed.value = [...failed.value, name];
  } finally {
    loading.delete(name);
  }
}

const load = () => Promise.all(names.value.map(loadFile));

// "2024", "Mar 24" or "5 Mar", by the distance between two labels.
function dayLabel(time, step) {
  const parts =
    step >= 365 * DAY
      ? { year: 'numeric' }
      : step >= 28 * DAY
        ? { month: 'short', year: '2-digit' }
        : { day: 'numeric', month: 'short' };

  return new Intl.DateTimeFormat(intlLocale(locale), { ...parts, timeZone: 'UTC' }).format(new Date(time * 1000));
}

const cssColor = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

function moveTip(plot) {
  const { idx, left } = plot.cursor;

  if (idx === null || idx === undefined || left < 0) {
    tip.value = null;

    return;
  }

  const x = left + plot.over.offsetLeft;

  tip.value = {
    date: new Date(plot.data[0][idx] * 1000).toISOString().slice(0, 10),
    prices: plot.data.slice(1).map((prices) => prices[idx]),
    style: x > box.value.clientWidth / 2 ? { right: `${box.value.clientWidth - x + 12}px` } : { left: `${x + 12}px` },
  };
}

// A finger has no hover: the tip follows it, and goes away by itself.
function followTouch(event) {
  if (event.pointerType === 'touch') {
    chart.setCursor({ left: event.clientX - chart.over.getBoundingClientRect().left, top: 0 });
    clearTimeout(tipTimer);
    tipTimer = setTimeout(() => chart.setCursor({ left: -10, top: -10 }), 4000);
  }
}

function draw() {
  clearTimeout(tipTimer);
  chart?.destroy();
  chart = null;
  tip.value = null;

  if (!Plot || !lines.value) {
    return;
  }

  const axis = {
    stroke: cssColor('--muted'),
    grid: { stroke: cssColor('--rule'), width: 1 },
    ticks: { stroke: cssColor('--rule'), width: 1 },
  };
  const line = (color, width) => ({
    stroke: cssColor(color),
    width,
    points: { show: false },
    spanGaps: props.isInflation,
  });

  chart = new Plot(
    {
      width: box.value.clientWidth,
      height: 320,
      legend: { show: false },
      cursor: { y: false },
      hooks: { setCursor: [moveTip] },
      series: [{}, city.value ? line('--faint', 1.75) : line('--accent', 2), line('--accent', 2)].slice(
        0,
        lines.value.length,
      ),
      axes: [
        { ...axis, space: 70, values: (_, ticks, index, space, step) => ticks.map((tick) => dayLabel(tick, step)) },
        { ...axis, size: 62, values: (_, ticks) => ticks.map((tick) => showAxis(tick, locale)) },
      ],
      tzDate: (time) => Plot.tzDate(new Date(time * 1000), 'UTC'),
    },
    lines.value,
    box.value,
  );

  for (const type of ['pointerdown', 'pointermove']) {
    chart.over.addEventListener(type, followTouch);
  }
}

let darkMode = null;

watch(city, load);
watch(lines, draw);
onMounted(async () => {
  food.value = early.food ?? food.value;
  city.value = early.city ?? city.value;
  darkMode = matchMedia('(prefers-color-scheme: dark)');
  darkMode.addEventListener('change', draw);
  window.addEventListener('themechange', draw);
  observer = new ResizeObserver(() => chart?.setSize({ width: box.value.clientWidth, height: 320 }));
  observer.observe(box.value);

  const [{ default: uPlot }] = await Promise.all([import('uplot'), import('uplot/dist/uPlot.min.css'), load()]);

  Plot = uPlot;
  draw();
});
onUnmounted(() => {
  darkMode.removeEventListener('change', draw);
  window.removeEventListener('themechange', draw);
  observer.disconnect();
  clearTimeout(tipTimer);
  chart?.destroy();
});
</script>

<template>
  <div class="chart-card">
    <div class="chart-controls">
      <label v-if="foods.length > 1">
        {{ labels.food }}
        <select :id="`${folder}-food`" v-model="food">
          <option v-for="item in foods" :key="item.id" :value="item.id">{{ item.name }}</option>
        </select>
      </label>
      <label v-if="cities.length > 1">
        {{ labels.compareWith }}
        <select :id="`${folder}-city`" v-model="city">
          <option value="">{{ labels.noCity }}</option>
          <optgroup v-for="[province, members] in provinces" :key="province" :label="province">
            <option v-for="item in members" :key="item.slug" :value="item.slug">{{ item.name }}</option>
          </optgroup>
        </select>
      </label>
      <SegFilter v-model="range" :options="rangeOptions" :label="labels.rangeLabel" />
    </div>
    <p v-if="cityName" class="chart-legend">
      <span class="is-city">{{ cityName }}</span> <span>{{ labels.average }}</span>
    </p>
    <div class="chart-box">
      <div ref="box" role="img" :aria-label="labels.chartLabel"></div>
      <p v-if="hasFailed" class="chart-message" role="alert">
        {{ labels.failed }} <button class="btn" type="button" @click="load">{{ labels.retry }}</button>
      </p>
      <p v-else-if="!lines" class="chart-message" role="status">{{ labels.loading }}</p>
      <div v-if="tip" class="chart-tip" :style="tip.style">
        <div class="tip-date">{{ showDay(tip.date) }}</div>
        <div v-if="cityName" class="tip-row">
          <span class="tip-label">{{ cityName }}</span><b>{{ showValue(tip.prices[1], locale) }}</b>
        </div>
        <div class="tip-row">
          <span class="tip-label">{{ labels.average }}</span><b>{{ showValue(tip.prices[0], locale) }}</b>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.chart-card {
  padding: var(--s-4);
  border: 1px solid var(--rule);
  border-radius: 8px;
  background: var(--surface);
}
.chart-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--s-3);
  margin-bottom: var(--s-3);
  font-size: var(--fs-sm);
}
.chart-controls label {
  display: flex;
  align-items: center;
  gap: var(--s-3);
  min-width: 0;
  color: var(--ink-2);
}
.chart-controls select {
  min-width: 0;
  max-width: 260px;
}
.chart-legend {
  display: flex;
  gap: var(--s-4);
  margin: 0 0 var(--s-2);
  font-size: var(--fs-xs);
}
.chart-legend span::before {
  display: inline-block;
  width: 14px;
  height: 3px;
  margin-right: 6px;
  background: var(--faint);
  content: '';
  vertical-align: middle;
}
.chart-legend .is-city::before {
  background: var(--accent);
}
.chart-box {
  position: relative;
  min-height: 320px;
}
.chart-message {
  position: absolute;
  inset: 0;
  display: grid;
  place-content: center;
  justify-items: center;
  gap: var(--s-3);
  margin: 0;
  color: var(--muted);
}
.chart-tip {
  top: 8px;
}
</style>
