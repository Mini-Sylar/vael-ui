<template>
  <figure class="nested">
    <CodeBlock
      lang="vue"
      code="<template>
  <ConfigProvider :theme=&quot;app&quot;>
    <Button>Save</Button>

    <ConfigProvider :theme=&quot;{ primary: '#0f766e', radius: '4px' }&quot;>
      <Button>Pay invoice</Button>
    </ConfigProvider>
  </ConfigProvider>
</template>"
    />
    <ConfigProvider :theme="exampleTheme('start')">
      <div class="nested-app">
        <span class="nested-label">{{ t('theming.overview.nestedApp') }}</span>
        <div class="nested-row">
          <Button>Save</Button>
          <Button variant="secondary">Cancel</Button>
          <Switch :model-value="true" aria-label="Notifications" />
        </div>
        <ConfigProvider :theme="{ primary: '#0f766e', radius: '4px' }">
          <div class="nested-section">
            <span class="nested-label">{{ t('theming.overview.nestedSection') }}</span>
            <div class="nested-row">
              <Button>Pay invoice</Button>
              <Button variant="secondary">Download</Button>
              <Switch :model-value="true" aria-label="Autopay" />
            </div>
          </div>
        </ConfigProvider>
      </div>
    </ConfigProvider>
  </figure>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Button, ConfigProvider, Switch } from 'vael-ui'
import CodeBlock from '../components/CodeBlock.vue'
import { exampleTheme } from './examples'

// Two providers: the inner one inherits the outer theme and replaces two of its keys.
const { t } = useI18n()
</script>

<style scoped>
.nested {
  display: grid;
  gap: 0.75rem;
  margin: 1rem 0 1.5rem;
}
.nested :deep(.code-block) {
  margin: 0;
}
.nested-app,
.nested-section {
  display: grid;
  gap: 0.75rem;
  padding: 1rem;
  border: 1px solid color-mix(in oklch, currentColor 14%, transparent);
  border-radius: var(--docs-radius, 0.75rem);
}
.nested-section {
  border-style: dashed;
}
.nested-label {
  color: var(--ui-text-muted);
  font-size: 0.75rem;
  font-weight: 600;
}
.nested-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 0.75rem;
}
</style>
