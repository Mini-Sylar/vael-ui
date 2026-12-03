<template>
  <Card data-testid="outside-card" title="Outside" />
  <ConfigProvider :theme="theme">
    <Card data-testid="card" title="Inside" />
    <Button variant="primary" data-testid="primary">Primary</Button>
    <Button variant="secondary" data-testid="secondary">Secondary</Button>
    <Switch v-model="checked" label="On" data-testid="switch" />
    <Checkbox v-model="checked" label="Tick" />
    <Dialog :open="true" title="Invite" aria-label="Invite" />
    <Progress :value="40" label="Bar" data-testid="bar" />
    <Progress type="circle" :value="40" label="Ring" data-testid="ring" />
    <ConfigProvider v-if="inner" :theme="inner">
      <Card data-testid="inner-card" title="Nested" />
    </ConfigProvider>
  </ConfigProvider>
</template>

<script setup lang="ts">
import { shallowRef } from 'vue'
import ConfigProvider from '../../src/components/ConfigProvider/ConfigProvider.vue'
import Button from '../../src/components/Button/Button.vue'
import Card from '../../src/components/Card/Card.vue'
import Checkbox from '../../src/components/Checkbox/Checkbox.vue'
import Dialog from '../../src/components/Dialog/Dialog.vue'
import Progress from '../../src/components/Progress/Progress.vue'
import Switch from '../../src/components/Switch/Switch.vue'
import type { UiTheme } from '../../src/theme'

defineProps<{ theme: UiTheme; inner?: UiTheme }>()
const checked = shallowRef(true)
</script>
