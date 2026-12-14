<template>
  <div class="start">
    <CodeBlock lang="bash" code="npm install vael-ui" />
    <CodeBlock :code="START_CODE" />
  </div>
</template>

<script setup lang="ts">
import CodeBlock from '../../CodeBlock.vue'

// A first screen: one ConfigProvider at the root, each component loads its own CSS.
const START_CODE =
  `<script setup lang="ts">
import { ref } from 'vue'
import { ConfigProvider, Switch } from 'vael-ui' // or 'vael-ui/vapor'

const alerts = ref(true)
</` +
  `script>

<template>
  <ConfigProvider>
    <Switch v-model="alerts" label="Email alerts" />
  </ConfigProvider>
</template>`
</script>

<style scoped>
.start {
  display: grid;
  gap: 0.5rem;
  inline-size: 100%;
}

.start > :deep(*) {
  margin: 0;
}
</style>
