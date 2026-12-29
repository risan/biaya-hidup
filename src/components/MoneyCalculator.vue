<script setup>
import { computed, ref } from 'vue';
import MoneyInput from './MoneyInput.vue';
import SelectBox from './SelectBox.vue';
import { formatNumber } from '../lib/format.js';

const { cost, labels } = defineProps({
  // How many times more expensive life is now than in January of each year: { 2000: 5.1 }.
  cost: { type: Object, required: true },
  labels: { type: Object, required: true },
});

const { locale } = labels;
const years = Object.keys(cost)
  .toReversed()
  .map((value) => ({ value, label: value }));
const digits = ref('100000');
const year = ref('2000');
const amount = computed(() => (digits.value ? formatNumber(Number(digits.value), locale) : ''));
// Inflation is an average, so the result must not look exact.
const shown = (value) => `Rp${formatNumber(Math.round(Number(value.toPrecision(3))), locale)}`;
const texts = computed(() => ({
  result: shown(Number(digits.value) * cost[year.value]),
  worth: shown(Number(digits.value) / cost[year.value]),
}));
</script>

<template>
  <div class="card calculator">
    <div class="calculator-form">
      <label for="amount">{{ labels.amount }}</label>
      <MoneyInput id="amount" v-model="digits" class="calculator-amount" :locale="locale" />
      <SelectBox id="since" v-model="year" :label="labels.since" :options="years" is-inline />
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
  width: 184px;
}
.calculator-result strong {
  display: block;
  font-size: var(--fs-xl);
  overflow-wrap: anywhere;
}
</style>
