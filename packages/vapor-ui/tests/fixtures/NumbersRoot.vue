<template>
  <AnimatedNumber v-for="n in 20" :key="n" :value="n" />
</template>

<script setup lang="ts" vapor>
import { AnimatedNumber } from 'vael-ui/vapor'
</script>
