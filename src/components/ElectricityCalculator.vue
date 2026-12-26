<script setup>
import { computed, onMounted, ref } from 'vue';
import { formatRupiah } from '../lib/format.js';

const { powers, labels } = defineProps({
  // { id, name, price, lowest }, with the price of a kWh, and the lowest monthly bill or null.
  powers: { type: Array, required: true },
  labels: { type: Object, required: true },
});

const MAX_DIGITS = 5;
const digits = ref('200');
const power = ref('1300');
const chosen = computed(() => powers.find(({ id }) => id === power.value));
const bill = computed(() => Number(digits.value) * chosen.value.price);

// On a slow phone, a reader can fill in the form before Vue starts, which then puts the first values back.
const early = import.meta.env.SSR
  ? {}
  : { digits: document.querySelector('#kwh')?.value, power: document.querySelector('#power')?.value };

function setDigits(text) {
  digits.value = text.replace(/\D/g, '').slice(0, MAX_DIGITS);
}

function input({ target }) {
  setDigits(target.value);
  // Vue leaves the box alone when the number is the same, for example after a letter.
  target.value = digits.value;
}

onMounted(() => {
  setDigits(early.digits ?? digits.value);
  power.value = early.power ?? power.value;
});
</script>

<template>
  <div class="card calculator">
    <div class="calculator-form">
      <label for="power">{{ labels.power }}</label>
      <select id="power" v-model="power">
        <option v-for="{ id, name } in powers" :key="id" :value="id">{{ name }}</option>
      </select>
      <label for="kwh">{{ labels.use }}</label>
      <span class="calculator-use"
        ><input id="kwh" type="text" inputmode="numeric" autocomplete="off" :value="digits" @input="input" /><span
          >kWh</span
        ></span
      >
    </div>
    <p class="calculator-result" role="status">
      {{ labels.bill }} <strong>{{ formatRupiah(bill, labels.locale) }}</strong>
    </p>
    <p v-if="chosen.lowest > bill" class="lowest">
      {{ labels.lowest.replace('{bill}', formatRupiah(chosen.lowest, labels.locale)) }}
    </p>
    <p class="muted small">{{ labels.billNote }}</p>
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
.calculator-use {
  display: inline-flex;
  align-items: center;
  gap: var(--s-2);
}
.calculator-use input {
  width: 80px;
}
.calculator-result strong {
  display: block;
  font-size: var(--fs-xl);
}
</style>
