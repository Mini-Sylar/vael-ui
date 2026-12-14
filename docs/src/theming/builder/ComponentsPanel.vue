<template>
  <div class="components">
    <Combobox
      :model-value="target?.component ?? null"
      :items="componentItems"
      size="sm"
      :placeholder="t('theming.builder.rule.find')"
      :aria-label="t('theming.builder.rule.find')"
      :max-panel-height="360"
      @update:model-value="(name) => choose(name as string | null)"
    >
      <template #start><PhMagnifyingGlass :size="14" /></template>
    </Combobox>

    <template v-if="target && info">
      <div class="target">
        <div class="target-row">
          <span class="label">{{ t('theming.builder.rule.part') }}</span>
          <Select
            :model-value="target.part"
            :items="partItems"
            size="sm"
            :aria-label="t('theming.builder.rule.part')"
            @update:model-value="(part) => move({ part: part as string })"
          />
        </div>
        <div v-if="scopeItems.length > 1" class="target-row">
          <span class="label">{{ t('theming.builder.rule.scope') }}</span>
          <Select
            :model-value="target.scope"
            :items="scopeItems"
            size="sm"
            :aria-label="t('theming.builder.rule.scope')"
            @update:model-value="(scope) => move({ scope: scope as string })"
          />
        </div>
        <div class="target-row">
          <span class="label">{{ t('theming.builder.rule.state') }}</span>
          <Select
            :model-value="target.state"
            :items="stateItems"
            size="sm"
            :aria-label="t('theming.builder.rule.state')"
            @update:model-value="(state) => move({ state: state as string })"
          />
        </div>
        <div class="target-row">
          <span class="label">{{ t('theming.builder.rule.layer') }}</span>
          <SelectButton
            :model-value="target.pseudo"
            :items="pseudoItems"
            :allow-empty="false"
            size="sm"
            :aria-label="t('theming.builder.rule.layer')"
            @update:model-value="(pseudo) => move({ pseudo: pseudo as Pseudo })"
          />
        </div>
      </div>

      <p class="path">
        <code>{{ pathLabel }}</code>
      </p>

      <Declarations
        :rule="declarations(objectAt(editor.theme.value, path))"
        :empty="t('theming.builder.rule.emptyHere')"
        @set="setProperty"
      />

      <section v-if="rules.length" class="section">
        <h3>
          {{ t('theming.builder.rule.inComponent', { name: displayName(target.component) }) }}
        </h3>
        <ul class="rules">
          <li v-for="rule in rules" :key="ruleKey(rule)">
            <Button
              block
              variant="ghost"
              size="sm"
              :motion="false"
              class="rule"
              :aria-current="ruleKey(rule) === currentKey ? 'true' : undefined"
              @click="go(rule)"
            >
              <code class="rule-path">{{ ruleLabel(rule) }}</code>
              <template #trailing>
                <span class="rule-count">{{ rule.count }}</span>
              </template>
            </Button>
          </li>
        </ul>
      </section>
    </template>

    <section v-else class="section">
      <p class="hint" v-html="t('theming.builder.rule.start')" />
      <template v-if="styled.length">
        <h3>{{ t('theming.builder.rule.styled') }}</h3>
        <ul class="rules">
          <li v-for="name in styled" :key="name">
            <Button
              block
              variant="ghost"
              size="sm"
              :motion="false"
              class="rule"
              @click="choose(name)"
            >
              {{ displayName(name) }}
              <template #trailing>
                <span class="rule-count">{{ rulesOf(editor.theme.value, name).length }}</span>
              </template>
            </Button>
          </li>
        </ul>
      </template>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { PhMagnifyingGlass } from '@phosphor-icons/vue'
import { Button, Combobox, Select, SelectButton } from 'vael-ui'
import {
  ANY_STATES,
  COMPONENTS,
  SETTINGS,
  componentInfo,
  isComponentKey,
  rulesOf,
} from './components'
import Declarations from './Declarations.vue'
import { useEditor } from './editor'
import { declarations, objectAt, pathOf } from './paths'
import type { Pseudo, Rule, Target } from './types'

// One component at a time: pick a part, where it applies, its state and layer, then write CSS.
const { t } = useI18n()
const editor = useEditor()
const target = computed(() => editor.target.value)
const info = computed(() => (target.value ? componentInfo(target.value.component) : undefined))
// A theme drawn for one scheme writes its own keys; only a two-scheme theme has a `dark` side.
const dark = computed(
  () => editor.scheme.value === 'dark' && editor.theme.value.colorScheme === undefined,
)

const displayName = (name: string) => name[0]!.toUpperCase() + name.slice(1)

const componentItems = computed(() =>
  COMPONENTS.map(({ name }) => ({ label: displayName(name), value: name })),
)
const styled = computed(() => Object.keys(editor.theme.value).filter(isComponentKey))

function choose(name: string | null) {
  const found = name ? componentInfo(name) : undefined
  editor.target.value = found
    ? { component: found.name, part: found.parts[0] ?? 'root', scope: '', state: '', pseudo: '' }
    : null
}
const move = (change: Partial<Target>) => {
  if (target.value) editor.target.value = { ...target.value, ...change }
}

const rules = computed(() =>
  target.value ? rulesOf(editor.theme.value, target.value.component) : [],
)
const countOf = (part: string) =>
  rules.value.filter((rule) => rule.target.part === part).reduce((sum, rule) => sum + rule.count, 0)
const partItems = computed(() =>
  (info.value?.parts ?? []).map((part) => {
    const count = countOf(part)
    return { label: count ? `${part} · ${count}` : part, value: part }
  }),
)
const scopeItems = computed(() => [
  { label: t('theming.builder.rule.always'), value: '' },
  ...(info.value?.variants.length
    ? [
        {
          label: t('theming.builder.rule.variant'),
          items: info.value.variants.map((name) => ({ label: name, value: `variant:${name}` })),
        },
      ]
    : []),
  ...(info.value?.sizes.length
    ? [
        {
          label: t('theming.builder.rule.size'),
          items: info.value.sizes.map((name) => ({ label: name, value: `size:${name}` })),
        },
      ]
    : []),
])
const stateItems = computed(() => {
  const own = [...new Set([...ANY_STATES, ...(info.value?.states ?? [])])]
  return [
    { label: t('theming.builder.rule.rest'), value: '' },
    {
      label: t('theming.builder.rule.states'),
      items: own.map((name) => ({ label: name, value: name })),
    },
    // The user's settings don't nest under dark in a theme.
    ...(dark.value
      ? []
      : [
          {
            label: t('theming.builder.rule.settings'),
            items: SETTINGS.map((name) => ({ label: name, value: name })),
          },
        ]),
  ]
})
const pseudoItems = computed(() => [
  { label: t('theming.builder.rule.element'), value: '' },
  { label: '::before', value: '::before' },
  { label: '::after', value: '::after' },
])

const path = computed(() => (target.value ? pathOf(target.value, dark.value) : []))
const pathLabel = computed(() =>
  path.value
    .map((key, at) => (at && key.startsWith('::') ? `['${key}']` : at ? `.${key}` : key))
    .join(''),
)
function setProperty(name: string, value: string | undefined) {
  editor.set([...path.value, name], value, `${path.value.join('.')}:${name}`)
}

const ruleKey = (rule: Rule) => `${rule.dark ? 'dark:' : ''}${Object.values(rule.target).join('|')}`
const currentKey = computed(() =>
  target.value ? ruleKey({ target: target.value, dark: dark.value, count: 0 }) : '',
)
const ruleLabel = (rule: Rule) =>
  pathOf(rule.target, rule.dark)
    .slice(1)
    .map((key) => key.replace(/^(variant|size)$/, '$1:'))
    .join(' ')
    .replace(/: /g, ':')
function go(rule: Rule) {
  editor.target.value = rule.target
  if (rule.dark !== dark.value) editor.scheme.value = rule.dark ? 'dark' : 'light'
}
</script>

<style scoped>
.components {
  display: grid;
  gap: 1rem;
}
.target {
  display: grid;
  gap: 0.375rem;
}
.target-row {
  display: grid;
  grid-template-columns: minmax(0, 5.5rem) minmax(0, 1fr);
  align-items: center;
  gap: 0.5rem;
}
.label {
  color: var(--ui-text-muted);
  font-size: 0.75rem;
}
.path {
  margin: 0;
  padding: 0.5rem 0.625rem;
  border-radius: calc(var(--ui-radius) - 2px);
  background: var(--ui-muted);
  overflow-wrap: anywhere;
}
.path code {
  padding: 0;
  background: none;
  font-family: var(--builder-mono);
  font-size: 0.75rem;
}
.section {
  display: grid;
  gap: 0.25rem;
}
.section h3 {
  margin: 0.5rem 0 0.25rem;
  color: var(--ui-text-muted);
  font-size: 0.6875rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.hint {
  margin: 0;
  color: var(--ui-text-muted);
  font-size: 0.8125rem;
  text-wrap: pretty;
}
.rules {
  display: grid;
  margin: 0;
  padding: 0;
  list-style: none;
}
.rule {
  justify-content: space-between;
  font-weight: 400;
}
.rule[aria-current] {
  --ui-button-bg: var(--ui-muted);
}
.rule-path {
  overflow: hidden;
  padding: 0;
  background: none;
  font-family: var(--builder-mono);
  font-size: 0.75rem;
  text-overflow: ellipsis;
}
.rule-count {
  color: var(--ui-text-muted);
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
}
</style>
