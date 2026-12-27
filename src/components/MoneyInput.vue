<script setup>
import { computed, nextTick, onMounted } from 'vue';
import { formatNumber } from '../lib/format.js';

const { id, locale } = defineProps({
  id: { type: String, required: true },
  locale: { type: String, required: true },
});
// The digits of the amount, without dots or commas.
const digits = defineModel({ type: String, required: true });

// Fifteen digits still fit in a number.
const MAX_DIGITS = 15;
const separator = formatNumber(1000, locale)[1];
const digitsIn = (text) => text.replace(/\D/g, '');
// Zeros in front stay while the reader types: "5.000.000" without the 5 needs only another first digit.
const grouped = computed(() => digits.value.replace(/\B(?=(?:\d{3})+$)/g, separator));

// On a slow phone, a reader can fill in the box before Vue starts, which then puts the first value back.
const early = import.meta.env.SSR ? undefined : document.querySelector(`#${id}`)?.value;

async function input({ target, inputType }) {
  // "Rp5.000.000,00" is a usual way to write an amount.
  const text = inputType === 'insertFromPaste' ? target.value.trim().replace(/[.,]\d{1,2}$/, '') : target.value;
  const after = digitsIn(text.slice(target.selectionStart)).length;

  digits.value = digitsIn(text).slice(0, MAX_DIGITS);
  await nextTick();
  // Vue leaves the box alone when the number is the same, for example after a letter.
  target.value = grouped.value;

  // The cursor stays in front of the same digits, also when a dot has moved.
  let position = target.value.length;

  while (digitsIn(target.value.slice(position)).length < after) {
    position -= 1;
  }

  target.setSelectionRange(position, position);
}

function removeZeros() {
  digits.value = digits.value.replace(/^0+(?=\d)/, '');
}

onMounted(() => {
  if (early !== undefined) {
    digits.value = digitsIn(early).slice(0, MAX_DIGITS);
  }
});
</script>

<template>
  <span class="money"
    ><span>Rp</span
    ><input
      :id="id"
      type="text"
      inputmode="numeric"
      autocomplete="off"
      :value="grouped"
      @input="input"
      @blur="removeZeros"
  /></span>
</template>

<style scoped>
.money {
  display: inline-flex;
  align-items: center;
  gap: var(--s-1);
}
.money input {
  width: 100%;
  min-width: 0;
}
</style>
