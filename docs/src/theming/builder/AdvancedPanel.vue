<template>
  <div class="advanced">
    <section class="section">
      <h3>{{ t('theming.builder.scheme.title') }}</h3>
      <SelectButton
        :model-value="str(theme.colorScheme) ?? ''"
        :items="schemeItems"
        :allow-empty="false"
        size="sm"
        :aria-label="t('theming.builder.scheme.title')"
        @update:model-value="(value) => editor.set(['colorScheme'], (value as string) || undefined)"
      />
      <p class="hint">{{ t('theming.builder.scheme.hint') }}</p>
    </section>

    <section class="section">
      <h3>{{ t('theming.builder.vars.title') }}</h3>
      <p class="hint">{{ t(`theming.builder.vars.hint.${editor.scheme.value}`) }}</p>
      <Declarations
        :rule="declarations(objectAt(theme, varsPath))"
        :names="[]"
        :accepts="VAR"
        :add-label="t('theming.builder.vars.add')"
        :empty="t('theming.builder.vars.empty')"
        @set="(name, value) => editor.set([...varsPath, name], value, `vars:${name}`)"
      />
    </section>

    <section class="section">
      <h3>{{ t('theming.builder.keyframes.title') }}</h3>
      <p class="hint" v-html="t('theming.builder.keyframes.hint')" />
      <article v-for="name in keyframeNames" :key="name" class="keyframes">
        <header class="keyframes-head">
          <code>@keyframes {{ name }}</code>
          <Button
            v-tooltip="t('theming.builder.keyframes.remove', { name })"
            icon
            size="sm"
            variant="ghost"
            :aria-label="t('theming.builder.keyframes.remove', { name })"
            @click="editor.set(['keyframes', name], undefined)"
          >
            <PhTrash :size="14" />
          </Button>
        </header>
        <div v-for="step in stepsOf(name)" :key="step" class="step">
          <span class="step-name">{{ step }}</span>
          <Declarations
            :rule="declarations(objectAt(theme, ['keyframes', name, step]))"
            @set="
              (prop, value) =>
                editor.set(['keyframes', name, step, prop], value, `kf:${name}:${step}:${prop}`)
            "
          />
        </div>
        <form class="add-row" @submit.prevent="addStep(name)">
          <Input
            v-model="newStep[name]"
            size="sm"
            :placeholder="t('theming.builder.keyframes.step')"
            :aria-label="t('theming.builder.keyframes.step')"
          />
          <Button type="submit" size="sm" variant="outline">{{ t('theming.builder.add') }}</Button>
        </form>
      </article>
      <form class="add-row" @submit.prevent="addKeyframes">
        <Input
          v-model="newName"
          size="sm"
          :placeholder="t('theming.builder.keyframes.name')"
          :aria-label="t('theming.builder.keyframes.name')"
        />
        <Button type="submit" size="sm" variant="outline">{{ t('theming.builder.add') }}</Button>
      </form>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { PhTrash } from '@phosphor-icons/vue'
import { Button, Input, SelectButton, vTooltip } from 'vael-ui'
import Declarations from './Declarations.vue'
import { useEditor } from './editor'
import { declarations, objectAt } from './paths'

// The theme's own variables, its keyframes, and whether it is drawn for one scheme only.
const { t } = useI18n()
const editor = useEditor()
const theme = computed(() => editor.theme.value)
const str = (value: unknown) => (typeof value === 'string' ? value : undefined)

const schemeItems = computed(() => [
  { label: t('theming.builder.scheme.follow'), value: '' },
  { label: t('theming.builder.light'), value: 'light' },
  { label: t('theming.builder.dark'), value: 'dark' },
])

const VAR = /^--[\w-]+$/
const varsPath = computed(() =>
  editor.scheme.value === 'dark' && theme.value.colorScheme === undefined
    ? ['dark', 'vars']
    : ['vars'],
)

const keyframeNames = computed(() => Object.keys(objectAt(theme.value, ['keyframes'])))
// Steps in time order: from, the percentages, to.
const stepsOf = (name: string) =>
  Object.keys(objectAt(theme.value, ['keyframes', name])).sort((a, b) => at(a) - at(b))
const at = (step: string) => (step === 'from' ? 0 : step === 'to' ? 100 : Number.parseFloat(step))

const newName = shallowRef('')
const newStep = reactive<Record<string, string>>({})
const STEP = /^(from|to|\d{1,3}(\.\d+)?%)$/
const NAME = /^[a-zA-Z][\w-]*$/
// An empty step holds a placeholder value until its first property, so it shows.
function addKeyframes() {
  const name = newName.value.trim()
  if (!NAME.test(name)) return
  editor.set(['keyframes', name], { from: { opacity: '0' }, to: { opacity: '1' } })
  newName.value = ''
}
function addStep(name: string) {
  const step = (newStep[name] ?? '').trim()
  if (!STEP.test(step)) return
  editor.set(['keyframes', name, step], { opacity: '1' })
  newStep[name] = ''
}
</script>

<style scoped>
.advanced {
  display: grid;
  gap: 1.75rem;
}
.section {
  display: grid;
  gap: 0.5rem;
}
.section h3 {
  margin: 0;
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
.keyframes {
  display: grid;
  gap: 0.5rem;
  padding: 0.625rem;
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-radius);
}
.keyframes-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.keyframes-head code {
  padding: 0;
  background: none;
  font-family: var(--builder-mono);
  font-size: 0.75rem;
}
.step {
  display: grid;
  gap: 0.25rem;
}
.step-name {
  color: var(--ui-text-muted);
  font-family: var(--builder-mono);
  font-size: 0.6875rem;
}
.add-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 0.375rem;
}
</style>
