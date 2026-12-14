<template>
  <div
    class="token-row"
    :data-set="value !== undefined ? '' : undefined"
    :data-colour="colour ? '' : undefined"
  >
    <ColorPicker
      v-if="colour"
      :model-value="swatch"
      size="sm"
      :label="name"
      :show-eye-dropper="false"
      :ui="{ swatch: 'token-swatch' }"
      @update:model-value="(picked: string) => emit('update', picked)"
    />
    <span v-tooltip="says" class="token-name">
      <code>{{ name }}</code>
      <Tag
        v-if="ratio !== undefined"
        v-tooltip="t('theming.builder.contrastOn', { on })"
        size="sm"
        :variant="ratio >= 4.5 ? 'success' : ratio >= 3 ? 'warning' : 'danger'"
        class="token-ratio"
      >
        {{ ratio.toFixed(1) }}
      </Tag>
    </span>
    <ValueField
      :value="value"
      :property="name"
      :placeholder="placeholder"
      :label="name"
      no-picker
      class="token-value"
      @update="(next) => emit('update', next || undefined)"
    />
    <Button
      v-tooltip="t('theming.builder.reset', { key: name })"
      icon
      size="sm"
      variant="ghost"
      class="token-reset"
      :aria-label="t('theming.builder.reset', { key: name })"
      :disabled="value === undefined"
      @click="emit('update', undefined)"
    >
      <PhArrowCounterClockwise :size="12" />
    </Button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { PhArrowCounterClockwise } from '@phosphor-icons/vue'
import { Button, ColorPicker, Tag, vTooltip } from 'vael-ui'
import { isColour, toHex } from '../colour'
import ValueField from './ValueField.vue'

// One theme key: its name, its value (any CSS), the contrast it makes, a reset.
const props = defineProps<{
  name: string
  value?: string
  placeholder?: string
  colour?: boolean
  ratio?: number
  on?: string
}>()
const emit = defineEmits<{ update: [value: string | undefined] }>()

const { t, te } = useI18n()
// The swatch shows what the key resolves to in the preview, a var() included.
const swatch = computed(() => {
  const shown = props.value && isColour(props.value) ? props.value : props.placeholder
  return shown && isColour(shown) ? toHex(shown) : '#000000'
})
const says = computed(() =>
  te(`theming.builder.keys.${props.name}`)
    ? t(`theming.builder.keys.${props.name}`)
    : te(`theming.colours.keys.${props.name}`)
      ? t(`theming.colours.keys.${props.name}`)
      : undefined,
)
</script>

<style scoped>
.token-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 9rem) auto;
  align-items: center;
  gap: 0.375rem;
}
.token-row[data-colour] {
  grid-template-columns: auto minmax(0, 1fr) minmax(0, 7.5rem) auto;
}
.token-row :deep(.token-swatch) {
  inline-size: 1.25rem;
  block-size: 1.25rem;
  min-inline-size: 0;
  min-block-size: 0;
  border-radius: 0.375rem;
}
.token-name {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  min-inline-size: 0;
}
.token-name code {
  overflow: hidden;
  padding: 0;
  background: none;
  color: var(--ui-text-muted);
  font-family: var(--builder-mono);
  font-size: 0.75rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* A key the theme sets reads in full colour; an inherited one stays quiet. */
.token-row[data-set] .token-name code {
  color: var(--ui-text);
}
.token-ratio {
  flex: none;
  font-variant-numeric: tabular-nums;
}
.token-reset {
  color: var(--ui-text-muted);
}
.token-row:not([data-set]) .token-reset {
  visibility: hidden;
}
</style>
