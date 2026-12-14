<template>
  <Input
    :model-value="value ?? ''"
    size="sm"
    variant="ghost"
    spellcheck="false"
    autocomplete="off"
    :placeholder="placeholder"
    :aria-label="label"
    class="value-field"
    :ui="{ input: 'value-input' }"
    @update:model-value="(text) => emit('update', String(text ?? ''))"
  >
    <template v-if="colour" #start>
      <ColorPicker
        :model-value="hex"
        size="sm"
        :label="label"
        :show-eye-dropper="false"
        :ui="{ swatch: 'value-swatch' }"
        @update:model-value="(picked: string) => emit('update', picked)"
      />
    </template>
    <template #end>
      <Menu :items="tokenItems" :max-panel-height="320" align="end" @select="pick">
        <template #trigger>
          <Button
            v-tooltip="t('theming.builder.tokens.pick')"
            icon
            size="sm"
            variant="ghost"
            class="value-tokens"
            :aria-label="t('theming.builder.tokens.pick')"
          >
            <PhBracketsCurly :size="14" />
          </Button>
        </template>
      </Menu>
    </template>
  </Input>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { PhBracketsCurly } from '@phosphor-icons/vue'
import { Button, ColorPicker, Input, Menu, vTooltip } from 'vael-ui'
import { isColour, toHex } from '../colour'
import { takesColour } from './css'
import { TOKENS } from './keys'
import { useEditor } from './editor'

// One CSS value: free text, a picker when it's a colour, and the theme's variables one click away.
const props = defineProps<{
  value?: string
  /** The property it sets, to know whether it takes a colour. */
  property?: string
  /** What shows when unset: what the theme resolves it to. */
  placeholder?: string
  label: string
  /** Leaves the colour picker out, for a row that shows its own. */
  noPicker?: boolean
}>()
const emit = defineEmits<{ update: [value: string] }>()

const { t } = useI18n()
const editor = useEditor()

const colour = computed(
  () =>
    !props.noPicker &&
    ((props.property !== undefined && takesColour(props.property)) || isColour(props.value ?? '')),
)
// The picker shows the set colour, else what the preview resolves it to.
const hex = computed(() => {
  const value = props.value ?? props.placeholder ?? ''
  const name = /^var\((--[\w-]+)\)$/.exec(value)?.[1]
  // Read again whenever the theme's style lands, which is when `resolved` changes.
  void editor.resolved.value
  const stage = editor.stage.value
  const shown = name && stage ? getComputedStyle(stage).getPropertyValue(name).trim() : value
  return shown && isColour(shown) ? toHex(shown) : '#000000'
})

// The theme's own variables first, then the library's.
const tokenItems = computed(() => {
  const own = Object.keys(
    typeof editor.theme.value.vars === 'object' ? editor.theme.value.vars : {},
  )
  return [
    ...(own.length
      ? [{ type: 'group' as const, label: t('theming.builder.tokens.own'), items: own.map(row) }]
      : []),
    ...TOKENS.map((group) => ({
      type: 'group' as const,
      label: t(`theming.builder.tokens.${group.id}`),
      items: group.names.map((name) => row(`--ui-${name}`)),
    })),
  ]
})
function row(name: string) {
  return { label: name, value: `var(${name})` }
}
const pick = (item: { value?: unknown }) => emit('update', String(item.value))
</script>

<style scoped>
.value-field {
  min-inline-size: 0;
}
.value-field :deep(.value-input) {
  font-family: var(--builder-mono);
  font-size: 0.75rem;
  text-overflow: ellipsis;
}
/* A chip the height of the text, not a full swatch: the field stays its own size. */
.value-field :deep(.value-swatch) {
  inline-size: 1rem;
  block-size: 1rem;
  min-inline-size: 0;
  min-block-size: 0;
  border-radius: 0.25rem;
}
.value-tokens {
  margin-inline-end: -0.375rem;
  color: var(--ui-text-muted);
}
/* The variables menu waits for the pointer or focus, so values get the room. */
@media (hover: hover) and (pointer: fine) {
  .value-field:not(:hover, :focus-within) .value-tokens:not([aria-expanded='true']) {
    display: none;
  }
}
</style>
