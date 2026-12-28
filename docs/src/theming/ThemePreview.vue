<template>
  <div class="theme-preview">
    <Card title="Invoice 1042" description="Due in 3 days">
      <div class="stack">
        <div class="row">
          <Tag variant="success">Paid</Tag>
          <Tag variant="warning">Due</Tag>
          <Tag variant="info">Draft</Tag>
          <Tag variant="danger">Failed</Tag>
        </div>
        <Input v-model="email" placeholder="Email" aria-label="Email" />
        <Tabs v-model:active="period" :items="['Day', 'Week', 'Month']" aria-label="Period" />
        <div class="row">
          <Switch v-model="remind" label="Send a reminder" />
          <Checkbox v-model="attach" label="Attach the PDF" />
        </div>
        <div class="row">
          <Button>Send</Button>
          <Button variant="secondary">Save draft</Button>
          <Button variant="ghost">Preview</Button>
          <Button variant="danger" size="sm">Void</Button>
        </div>
      </div>
    </Card>
  </div>
</template>

<script setup lang="ts">
import { shallowRef } from 'vue'
import { Button, Card, Checkbox, Input, Switch, Tabs, Tag } from 'vael-ui'

// One small screen, the same in every chapter, so only the theme changes.
const email = shallowRef('alex@example.com')
const period = shallowRef('Week')
const remind = shallowRef(true)
const attach = shallowRef(true)
</script>

<style scoped>
.theme-preview {
  padding: 1.25rem;
  color: var(--ui-text);
  background: var(--ui-background, var(--ui-surface));
}
.theme-preview > * {
  max-inline-size: 26rem;
  margin-inline: auto;
}
.stack {
  display: grid;
  gap: 0.875rem;
}
.row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 0.75rem;
}
</style>
