<template>
  <div data-testid="bare-scroll-mask" v-scroll-mask>content</div>
  <button data-testid="bare-tooltip" v-tooltip>Hover</button>
  <!-- A modifier with no value: Vapor hands the modifiers over apart from the value. -->
  <div
    data-testid="bare-scroll-mask-x"
    v-scroll-mask.x
    style="width: 100px; overflow-x: auto; white-space: nowrap"
  >
    <span style="display: inline-block; width: 400px">wide</span>
  </div>
</template>

<script setup lang="ts" vapor>
import { vScrollMaskVapor as vScrollMask, vTooltipVapor as vTooltip } from 'vael-ui'
</script>
