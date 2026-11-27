<template>
  <ConfigProvider :theme="theme">
    <Button data-testid="row" block :motion="false" :ui="{ inner: 'row-inner', root: 'local' }"
      >Settings</Button
    >
    <Button data-testid="link" as="a" href="#x">Home</Button>
  </ConfigProvider>
</template>

<script setup lang="ts" vapor>
import { Button, ConfigProvider } from 'vael-ui/vapor'

const theme = { button: { ui: { root: 'themed' } } }
</script>
