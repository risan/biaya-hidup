<script setup>
// A long list of choices with a search. This file is the same in wilayah-id, biaya-hidup, apbd and bencana.
import { computed, nextTick, onMounted, ref } from 'vue';
import {
  ComboboxAnchor,
  ComboboxContent,
  ComboboxGroup,
  ComboboxInput,
  ComboboxItem,
  ComboboxItemIndicator,
  ComboboxLabel,
  ComboboxPortal,
  ComboboxRoot,
  ComboboxTrigger,
} from 'reka-ui';
import { icon } from '../lib/icons.js';
import { typedWords } from '../lib/typed-words.js';
import '../styles/pickers.css';

const { id, label, options, anyLabel, texts } = defineProps({
  id: { type: String, required: true },
  label: { type: String, required: true },
  // { value, label, group }. Without a `group`, the list has no headings.
  options: { type: Array, required: true },
  // The text of the choice for no option in particular, whose value is empty. Without it, there is always an option.
  anyLabel: { type: String, default: '' },
  // { search, noMatches, clear }
  texts: { type: Object, required: true },
});
const value = defineModel({ type: String, required: true });
// The list accepts no empty value.
const ANY = 'any';
const open = ref(false);
const term = ref('');
// On a slow phone, a reader can type before Vue starts, which then empties the box.
const typed = import.meta.env.SSR ? '' : (document.querySelector(`#${id}`)?.value ?? '');
const selected = computed(() => options.find((option) => option.value === value.value)?.label ?? anyLabel);
// The text that the box had before Vue started.
const first = selected.value;
const groups = computed(() => {
  const words = term.value.toLowerCase().split(/\s+/).filter(Boolean);
  // Not Map.groupBy, which older phones do not have.
  const found = new Map();

  for (const option of options) {
    const text = `${option.label} ${option.group ?? ''}`.toLowerCase();

    if (words.every((word) => text.includes(word))) {
      found.set(option.group, [...(found.get(option.group) ?? []), option]);
    }
  }

  return [...found];
});

// A box that always has an option starts with its name, so a part of it is a search too: "Bandung" in "Kota Bandung".
const wordsIn = (words, text) => typedWords(words, text) || (anyLabel || words.trim() === text ? '' : words.trim());

function setOpen(isOpen) {
  open.value = isOpen;

  if (!isOpen) {
    term.value = '';
  }
}

// A click before Vue starts does not open the list. Then the first letters come with the name that is in the box.
function search(words) {
  term.value = open.value ? words : wordsIn(words, selected.value);
}

function clear() {
  value.value = '';
  setOpen(false);
}

onMounted(async () => {
  // The option of the address is there after the page has started. A browser can restore its name after a reload.
  await nextTick();

  const words = wordsIn(typed, first);

  if (words && words !== selected.value) {
    open.value = true;
    term.value = words;
  }
});
</script>

<template>
  <div class="picker">
    <label :for="id" class="picker-label">{{ label }}</label>
    <ComboboxRoot
      :model-value="value || ANY"
      :open="open"
      open-on-click
      ignore-filter
      :reset-search-term-on-blur="false"
      :reset-search-term-on-select="false"
      @update:open="setOpen"
      @update:model-value="value = $event === ANY ? '' : $event"
    >
      <ComboboxAnchor :class="['picker-field', { 'has-clear': anyLabel && value }]">
        <ComboboxInput
          :id="id"
          type="text"
          :model-value="open ? term : selected"
          :placeholder="texts.search"
          autocomplete="off"
          spellcheck="false"
          @update:model-value="search"
        />
        <button
          v-if="anyLabel && value"
          type="button"
          class="picker-clear"
          :aria-label="texts.clear"
          @mousedown.prevent
          @click="clear"
          v-html="icon('x', { size: 14 })"
        ></button>
        <ComboboxTrigger :aria-label="label">
          <span class="picker-chevron" v-html="icon('chevron-down', { size: 16 })"></span>
        </ComboboxTrigger>
      </ComboboxAnchor>
      <ComboboxPortal>
        <ComboboxContent
          class="picker-list is-combo"
          :aria-label="label"
          position="popper"
          :side-offset="4"
          :collision-padding="8"
        >
          <div v-if="!groups.length" class="picker-empty" role="status">{{ texts.noMatches }}</div>
          <ComboboxItem v-if="anyLabel && !term" class="picker-option" :value="ANY">
            {{ anyLabel }}
            <ComboboxItemIndicator class="picker-check"
              ><span class="picker-chevron" v-html="icon('check', { size: 16 })"></span
            ></ComboboxItemIndicator>
          </ComboboxItem>
          <component :is="group ? ComboboxGroup : 'div'" v-for="[group, members] in groups" :key="group">
            <ComboboxLabel v-if="group" class="picker-group">{{ group }}</ComboboxLabel>
            <ComboboxItem v-for="option in members" :key="option.value" class="picker-option" :value="option.value">
              {{ option.label }}
              <ComboboxItemIndicator class="picker-check"
                ><span class="picker-chevron" v-html="icon('check', { size: 16 })"></span
              ></ComboboxItemIndicator>
            </ComboboxItem>
          </component>
        </ComboboxContent>
      </ComboboxPortal>
    </ComboboxRoot>
  </div>
</template>
