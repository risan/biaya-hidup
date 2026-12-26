<script setup>
import { ref } from 'vue';
import PlaceCombo from './PlaceCombo.vue';

const { cities, labels } = defineProps({
  cities: { type: Array, required: true },
  labels: { type: Object, required: true },
});
const city = ref('');

function open(code) {
  city.value = code;

  if (code) {
    location.assign(`${labels.cityHref}${cities.find((item) => item.code === code).slug}/`);
  }
}
</script>

<template>
  <PlaceCombo :model-value="city" :cities="cities" :labels="labels" @update:model-value="open" />
</template>
