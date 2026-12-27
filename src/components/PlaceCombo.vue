<script setup>
import { computed, nextTick, onMounted, ref } from 'vue';
import {
  ComboboxAnchor,
  ComboboxContent,
  ComboboxGroup,
  ComboboxInput,
  ComboboxItem,
  ComboboxLabel,
  ComboboxPortal,
  ComboboxRoot,
  ComboboxTrigger,
} from 'reka-ui';
import { icon } from '../lib/icons.js';
import { typedWords } from '../lib/typed-words.js';

const {
  id = 'place',
  cities,
  labels,
  isRequired = false,
} = defineProps({
  id: { type: String, default: 'place' },
  cities: { type: Array, required: true },
  labels: { type: Object, required: true },
  // Without a choice for all cities together.
  isRequired: { type: Boolean, default: false },
});
// The code of the chosen city, or an empty text for all cities together.
const city = defineModel({ type: String, required: true });
// The list accepts no empty value.
const ALL = 'all';
const open = ref(false);
const term = ref('');
// On a slow phone, a reader can type before Vue starts, which then empties the box.
const typed = import.meta.env.SSR ? '' : (document.querySelector(`#${id}`)?.value ?? '');
const selected = computed(() => cities.find(({ code }) => code === city.value)?.name ?? labels.allCities);
// The text that the box had before Vue started.
const first = selected.value;
const groups = computed(() => {
  const words = term.value.toLowerCase().split(/\s+/).filter(Boolean);
  const found = cities.filter(({ name, province }) => {
    const text = `${name} ${province}`.toLowerCase();

    return words.every((word) => text.includes(word));
  });

  return [...Map.groupBy(found, ({ province }) => province)];
});

// A required box always starts with a city, so a part of its name is a search too: "Jakarta" in "Jakarta Pusat".
const wordsIn = (value, text) => typedWords(value, text) || (isRequired && value.trim() !== text ? value.trim() : '');

function setOpen(value) {
  open.value = value;

  if (!value) {
    term.value = '';
  }
}

// A click before Vue starts does not open the list. Then the first letters come with the name that is in the box.
function search(value) {
  term.value = open.value ? value : wordsIn(value, selected.value);
}

onMounted(async () => {
  // The city of the address is there after the page has started. A browser can restore its name after a reload.
  await nextTick();

  const words = wordsIn(typed, first);

  if (words && words !== selected.value) {
    open.value = true;
    term.value = words;
  }
});

function clear() {
  city.value = '';
  setOpen(false);
}
</script>

<template>
  <div class="place-combo">
    <label :for="id">{{ labels.place }}</label>
    <ComboboxRoot
      :model-value="city || ALL"
      :open="open"
      open-on-click
      ignore-filter
      :reset-search-term-on-blur="false"
      :reset-search-term-on-select="false"
      @update:open="setOpen"
      @update:model-value="city = $event === ALL ? '' : $event"
    >
      <ComboboxAnchor class="combo-anchor">
        <ComboboxInput
          :id="id"
          class="combo-pick"
          type="text"
          :model-value="open ? term : selected"
          :placeholder="labels.searchPlace"
          autocomplete="off"
          spellcheck="false"
          @update:model-value="search"
        />
        <button
          v-if="city && !isRequired"
          type="button"
          class="combo-clear"
          :aria-label="labels.clearPlace"
          @mousedown.prevent
          @click="clear"
          v-html="icon('x', { size: 15 })"
        ></button>
        <ComboboxTrigger :aria-label="labels.place">
          <span class="flex" v-html="icon('chevron-down', { size: 16 })"></span>
        </ComboboxTrigger>
      </ComboboxAnchor>
      <ComboboxPortal>
        <ComboboxContent class="combo-menu place-menu" position="popper" :side-offset="5" :collision-padding="8">
          <div v-if="!groups.length" class="combo-empty" role="status">{{ labels.noMatches }}</div>
          <ComboboxItem v-if="!term && !isRequired" class="combo-option" :value="ALL">{{
            labels.allCities
          }}</ComboboxItem>
          <ComboboxGroup v-for="[province, members] in groups" :key="province">
            <ComboboxLabel class="place-province">{{ province }}</ComboboxLabel>
            <ComboboxItem v-for="item in members" :key="item.code" class="combo-option" :value="item.code">
              {{ item.name }}
            </ComboboxItem>
          </ComboboxGroup>
        </ComboboxContent>
      </ComboboxPortal>
    </ComboboxRoot>
  </div>
</template>

<style>
.place-combo label {
  display: block;
  margin-bottom: var(--s-2);
  color: var(--muted);
  font-size: var(--fs-xs);
}
.place-menu {
  width: var(--reka-combobox-trigger-width);
}
.place-province {
  padding: var(--s-3) var(--s-4) var(--s-1);
  color: var(--muted);
  font-size: var(--fs-2xs);
}
</style>
