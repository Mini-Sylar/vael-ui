<template>
  <div class="decls">
    <TransitionGroup tag="ul" name="decl" class="decl-list">
      <li v-for="[name, value] in rows" :key="name" class="decl">
        <code class="decl-name" :title="cssName(name)">{{ cssName(name) }}</code>
        <ValueField
          :value="value"
          :property="name"
          :label="cssName(name)"
          :placeholder="t('theming.builder.rule.valueHint')"
          :data-decl="name"
          @update="(next) => emit('set', name, next)"
        />
        <Button
          v-tooltip="t('theming.builder.rule.remove', { name: cssName(name) })"
          icon
          size="sm"
          variant="ghost"
          class="decl-remove"
          :aria-label="t('theming.builder.rule.remove', { name: cssName(name) })"
          @click="remove(name)"
        >
          <PhX :size="12" />
        </Button>
      </li>
    </TransitionGroup>
    <p v-if="!rows.length" class="decl-empty">{{ empty ?? t('theming.builder.rule.empty') }}</p>
    <Combobox
      v-model:query="query"
      :model-value="null"
      :items="propertyItems"
      allow-custom
      :revert-on-blur="false"
      size="sm"
      :placeholder="addLabel ?? t('theming.builder.rule.add')"
      :aria-label="addLabel ?? t('theming.builder.rule.add')"
      :max-panel-height="300"
      class="decl-add"
      @create="onCreate"
      @change="(name) => name && add(camelName(String(name)))"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { PhX } from '@phosphor-icons/vue'
import { Button, Combobox, vTooltip } from 'vael-ui'
import type { ComboboxCreateDetails } from 'vael-ui'
import { PROPERTY, PROPERTY_GROUPS, camelName, cssName } from './css'
import ValueField from './ValueField.vue'

// A rule's declarations, one row each, and a field to add any property.
const props = defineProps<{
  rule: [string, string][]
  /** Names offered when adding: CSS properties by default, or the caller's own (variables). */
  names?: { label: string; items: string[] }[]
  /** Checks a typed name; CSS property names by default. */
  accepts?: RegExp
  addLabel?: string
  empty?: string
}>()
const emit = defineEmits<{ set: [name: string, value: string | undefined] }>()

const { t } = useI18n()

// Added, not yet given a value: shown, not yet in the theme.
const pending = shallowRef<string[]>([])
const rows = computed<[string, string][]>(() => {
  const set = new Map(props.rule)
  return [
    ...props.rule,
    ...pending.value.filter((name) => !set.has(name)).map((name): [string, string] => [name, '']),
  ]
})
watch(
  () => props.rule,
  (rule) => (pending.value = pending.value.filter((name) => !rule.some(([key]) => key === name))),
)

const groups = computed(
  () =>
    props.names ??
    PROPERTY_GROUPS.map((group) => ({
      label: t(`theming.builder.properties.${group.id}`),
      items: group.names as readonly string[],
    })),
)
const propertyItems = computed(() =>
  groups.value.map((group) => ({
    label: group.label,
    items: group.items
      .filter((name) => !rows.value.some(([key]) => key === name))
      .map((name) => ({ label: cssName(name), value: name })),
  })),
)

const query = shallowRef('')
function onCreate(query: string, details: ComboboxCreateDetails) {
  if (!(props.accepts ?? PROPERTY).test(camelName(query))) details.cancel()
}
async function add(name: string) {
  if (!rows.value.some(([key]) => key === name)) pending.value = [...pending.value, name]
  await nextTick()
  // Straight into its value once the field has closed, so adding and typing is one motion.
  requestAnimationFrame(() => {
    const row = document.querySelector<HTMLElement>(`[data-decl="${CSS.escape(name)}"]`)
    ;(row?.matches('input') ? row : row?.querySelector('input'))?.focus()
    query.value = ''
  })
}
function remove(name: string) {
  pending.value = pending.value.filter((key) => key !== name)
  emit('set', name, undefined)
}
</script>

<style scoped>
.decls {
  display: grid;
  gap: 0.375rem;
}
.decl-list {
  display: grid;
  gap: 0.125rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.decl {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr) auto;
  align-items: center;
  gap: 0.375rem;
}
.decl-name {
  overflow: hidden;
  padding: 0;
  background: none;
  color: var(--ui-text);
  font-family: var(--builder-mono);
  font-size: 0.75rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.decl-remove {
  color: var(--ui-text-muted);
}
.decl-empty {
  margin: 0;
  color: var(--ui-text-muted);
  font-size: 0.8125rem;
}
.decl-add :deep(input) {
  font-family: var(--builder-mono);
  font-size: 0.75rem;
}
/* A new row fades in where it lands; a removed one goes at once, so the list never waits. */
.decl-enter-active {
  transition: opacity 150ms var(--ui-ease-out);
}
.decl-enter-from {
  opacity: 0;
}
@media (prefers-reduced-motion: reduce) {
  .decl-enter-active {
    transition: none;
  }
}
</style>
