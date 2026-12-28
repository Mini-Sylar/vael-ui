<template>
  <div style="display: flex">
    <p
      v-if="text"
      v-animate.size="{ initial: { opacity: 0, y: 28 }, duration: 300, easing: 'linear' }"
      data-testid="pill"
      style="margin: 0"
    >
      {{ text }}
    </p>
  </div>
  <button data-testid="next" @click="text += 'more words '">next</button>
</template>

<script setup lang="ts" vapor>
// `v-animate.size` with an `initial` of its own.
import { shallowRef } from 'vue'
import { vAnimateVapor as vAnimate } from 'vael-ui/motion'

const text = shallowRef('')
</script>
