<script setup>
import { computed } from 'vue';
import ComboBox from './ComboBox.vue';

const {
  id = 'place',
  cities,
  labels,
  isRequired = false,
} = defineProps({
  id: { type: String, default: 'place' },
  // Each city: { code, name, province }.
  cities: { type: Array, required: true },
  labels: { type: Object, required: true },
  // Without a choice for all cities together.
  isRequired: { type: Boolean, default: false },
});
// The code of the chosen city, or an empty text for all cities together.
const city = defineModel({ type: String, required: true });

// The other survey has other cities.
const options = computed(() =>
  cities.map(({ code, name, province }) => ({ value: code, label: name, group: province })),
);
const texts = { search: labels.searchPlace, noMatches: labels.noMatches, clear: labels.clearPlace };
</script>

<template>
  <ComboBox
    :id="id"
    v-model="city"
    :label="labels.place"
    :options="options"
    :any-label="isRequired ? '' : labels.allCities"
    :texts="texts"
  />
</template>
