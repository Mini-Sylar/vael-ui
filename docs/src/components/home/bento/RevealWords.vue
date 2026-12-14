<template>
  <!-- The whole text stays in the HTML; each word is only wrapped for the reveal. -->
  <component :is="as" class="reveal-words"
    ><template v-for="(word, i) in words" :key="i"
      ><span class="reveal-word" :style="{ '--w': i }">{{ word }}</span
      >{{ i < words.length - 1 ? ' ' : '' }}</template
    ></component
  >
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(defineProps<{ text: string; as?: string }>(), { as: 'span' })
const words = computed(() => props.text.split(/\s+/).filter(Boolean))
</script>

<style>
/* Words rise out of a short blur one after another, once, when an ancestor is armed then shown. */
.reveal-word {
  display: inline-block;
  transition:
    opacity 520ms var(--ui-ease-out),
    translate 520ms var(--ui-ease-out),
    filter 520ms var(--ui-ease-out);
  transition-delay: calc(var(--reveal-at, 0ms) + var(--w) * 45ms);
}

[data-reveal='armed'] .reveal-word {
  opacity: 0;
  translate: 0 0.3em;
  filter: blur(6px);
}
</style>
