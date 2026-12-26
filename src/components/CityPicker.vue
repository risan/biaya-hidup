<script setup>
import PlaceCombo from './PlaceCombo.vue';

const { cities, labels } = defineProps({
  cities: { type: Array, required: true },
  labels: { type: Object, required: true },
});

function open(code) {
  if (code) {
    location.assign(`${labels.cityHref}${cities.find((item) => item.code === code).slug}/`);
  }
}
</script>

<template>
  <!-- Always empty: after the Back button, the same city must open again. -->
  <PlaceCombo model-value="" :cities="cities" :labels="labels" @update:model-value="open" />
</template>
