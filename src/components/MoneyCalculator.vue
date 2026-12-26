<script setup>
import { computed, onMounted, ref } from 'vue';
import { formatNumber } from '../lib/format.js';

const { cost, labels } = defineProps({
  // How many times more expensive life is now than in January of each year: { 2000: 5.1 }.
  cost: { type: Object, required: true },
  labels: { type: Object, required: true },
});

// Fifteen digits still fit in a number.
const MAX_DIGITS = 15;
const { locale } = labels;
const years = Object.keys(cost).toReversed();
const digits = ref('100000');
const year = ref('2000');
const amount = computed(() => (digits.value ? formatNumber(Number(digits.value), locale) : ''));
// Inflation is an average, so the result must not look exact.
const shown = (value) => `Rp${formatNumber(Math.round(Number(value.toPrecision(3))), locale)}`;
const texts = computed(() => ({
  result: shown(Number(digits.value) * cost[year.value]),
  worth: shown(Number(digits.value) / cost[year.value]),
}));

// On a slow phone, a reader can fill in the form before Vue starts, which then puts the first values back.
const early = import.meta.env.SSR
  ? {}
  : { digits: document.querySelector('#amount')?.value, year: document.querySelector('#since')?.value };

function setAmount(text) {
  digits.value = text.replace(/\D/g, '').slice(0, MAX_DIGITS);
}

function input({ target }) {
  setAmount(target.value);
  // Vue leaves the box alone when the number is the same, for example after a letter.
  target.value = amount.value;
}

onMounted(() => {
  setAmount(early.digits ?? digits.value);
  year.value = early.year ?? year.value;
});
</script>

<template>
  <div class="card calculator">
    <div class="calculator-form">
      <label for="amount">{{ labels.amount }}</label>
      <span class="calculator-amount"
        ><span>Rp</span
        ><input id="amount" type="text" inputmode="numeric" autocomplete="off" :value="amount" @input="input"
      /></span>
      <label for="since">{{ labels.since }}</label>
      <select id="since" v-model="year">
        <option v-for="item in years" :key="item" :value="item">{{ item }}</option>
      </select>
    </div>
    <p class="calculator-result" role="status">{{ labels.now }} <strong>{{ texts.result }}</strong></p>
    <p class="muted small">
      {{
        labels.worth
          .replace('{amount}', `Rp${amount || 0}`)
          .replace('{worth}', texts.worth)
          .replace('{year}', year)
      }}
    </p>
  </div>
</template>

<style scoped>
.calculator p {
  margin: var(--s-3) 0 0;
}
.calculator-form {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--s-3);
}
.calculator-amount {
  display: inline-flex;
  align-items: center;
  gap: var(--s-1);
}
.calculator-amount input {
  width: 160px;
}
.calculator-result strong {
  display: block;
  font-size: var(--fs-xl);
  overflow-wrap: anywhere;
}
</style>
