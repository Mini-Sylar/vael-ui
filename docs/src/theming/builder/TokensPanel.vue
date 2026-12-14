<template>
  <div class="tokens">
    <p class="note">{{ t(`theming.builder.note.${editor.scheme.value}`) }}</p>

    <section v-for="group in COLOUR_GROUPS" :key="group.id" class="section">
      <h3>{{ t(`theming.builder.${group.id}`) }}</h3>
      <ColourRow
        v-for="{ key, css } in group.keys"
        :key="key"
        :name="key"
        colour
        :value="read(key)"
        :placeholder="toHexOrEmpty(editor.resolved.value[css])"
        :ratio="ratioOf(key)"
        :on="CONTRAST[key]?.on"
        @update="(value) => write(key, value)"
      />
    </section>

    <section class="section">
      <h3>{{ t('theming.builder.shape') }}</h3>
      <div class="slider-row">
        <span class="label">{{ t('theming.builder.radius') }}</span>
        <Slider
          :model-value="radius"
          :min="0"
          :max="RADIUS_MAX"
          :aria-label="t('theming.builder.radius')"
          @update:model-value="(value) => setPx('radius', value as number, DEFAULT_RADIUS)"
        />
        <output>{{ radius }}px</output>
      </div>
    </section>

    <section class="section">
      <h3>{{ t('theming.builder.type') }}</h3>
      <div class="slider-row">
        <span class="label">{{ t('theming.builder.font') }}</span>
        <Select
          :model-value="fontId"
          :items="fontItems"
          size="sm"
          :aria-label="t('theming.builder.font')"
          class="font-select"
          @update:model-value="(id) => setFont(id as string)"
        />
      </div>
      <div class="slider-row">
        <span class="label">{{ t('theming.builder.fontSize') }}</span>
        <Slider
          :model-value="fontSize"
          :min="12"
          :max="20"
          :aria-label="t('theming.builder.fontSize')"
          @update:model-value="(value) => setPx('fontSize', value as number, DEFAULT_FONT_SIZE)"
        />
        <output>{{ fontSize }}px</output>
      </div>
      <ColourRow
        name="fontFamily"
        :value="str(theme.fontFamily)"
        :placeholder="t('theming.builder.fonts.system')"
        @update="(value) => editor.set(['fontFamily'], value, 'fontFamily')"
      />
    </section>

    <section class="section">
      <h3>{{ t('theming.builder.depth') }}</h3>
      <SelectButton
        :model-value="shadowId"
        :items="shadowItems"
        size="sm"
        :aria-label="t('theming.builder.depth')"
        class="shadows"
        @update:model-value="(id) => setShadow(id as string | null)"
      />
      <ColourRow
        name="panelShadow"
        :value="read('panelShadow')"
        :placeholder="t('theming.builder.shadows.default')"
        @update="(value) => write('panelShadow', value)"
      />
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Select, SelectButton, Slider } from 'vael-ui'
import { contrast, isColour, toHex } from '../colour'
import ColourRow from './ColourRow.vue'
import { useEditor } from './editor'
import {
  COLOUR_GROUPS,
  CONTRAST,
  DEFAULT_FONT_SIZE,
  DEFAULT_RADIUS,
  FONTS,
  RADIUS_MAX,
  SHADOWS,
} from './keys'
import type { ColourKey } from './keys'

// The first rungs: seeds, colours, shape, type, depth. Colours and depth edit the scheme shown.
const { t } = useI18n()
const editor = useEditor()
const theme = computed(() => editor.theme.value)

const str = (value: unknown) => (typeof value === 'string' ? value : undefined)
// A theme drawn for one scheme writes its own keys; only a two-scheme theme has a `dark` side.
const dark = computed(
  () => editor.scheme.value === 'dark' && editor.theme.value.colorScheme === undefined,
)
const read = (key: string) =>
  dark.value
    ? str((theme.value.dark as Record<string, unknown> | undefined)?.[key])
    : str(theme.value[key])
const write = (key: string, value: string | undefined) =>
  editor.set(dark.value ? ['dark', key] : [key], value, `${editor.scheme.value}:${key}`)

const toHexOrEmpty = (value: string | undefined) => (value && isColour(value) ? toHex(value) : '')

function ratioOf(key: ColourKey): number | undefined {
  const pair = CONTRAST[key]
  const fore = pair && editor.resolved.value[pair.css]
  const back = pair && editor.resolved.value[pair.on]
  return fore && back ? contrast(fore, back) : undefined
}

// A length in px, from px or rem; anything else keeps the slider at the default.
const px = (value: unknown, fallback: number) => {
  const match = typeof value === 'string' ? /^([\d.]+)(px|rem)$/.exec(value.trim()) : null
  return match ? Math.round(Number(match[1]) * (match[2] === 'rem' ? 16 : 1)) : fallback
}
const radius = computed(() => px(theme.value.radius, DEFAULT_RADIUS))
const fontSize = computed(() => px(theme.value.fontSize, DEFAULT_FONT_SIZE))
// The library's own value needs no key: back at it, it drops out of the code.
const setPx = (key: string, value: number, fallback: number) =>
  editor.set([key], value === fallback ? undefined : `${value}px`, key)

const fontItems = computed(() => [
  { label: t('theming.builder.fonts.system'), value: 'system' },
  ...FONTS.map((font) => ({ label: t(`theming.builder.fonts.${font.id}`), value: font.id })),
  ...(fontId.value === 'custom'
    ? [{ label: t('theming.builder.fonts.custom'), value: 'custom' }]
    : []),
])
const fontId = computed(() => {
  const value = str(theme.value.fontFamily)
  if (!value) return 'system'
  return FONTS.find((font) => font.stack === value)?.id ?? 'custom'
})
function setFont(id: string) {
  if (id === 'custom') return
  editor.set(['fontFamily'], FONTS.find((font) => font.id === id)?.stack, 'fontFamily')
}

const shadowItems = computed(() =>
  SHADOWS.map((shadow) => ({ label: t(`theming.builder.shadows.${shadow.id}`), value: shadow.id })),
)
const shadowId = computed(
  () => SHADOWS.find((shadow) => shadow.value === read('panelShadow'))?.id ?? null,
)
const setShadow = (id: string | null) =>
  write('panelShadow', SHADOWS.find((shadow) => shadow.id === id)?.value)
</script>

<style scoped>
.tokens {
  display: grid;
  gap: 1.5rem;
}
.note {
  margin: 0;
  color: var(--ui-text-muted);
  font-size: 0.8125rem;
  text-wrap: pretty;
}
.section {
  display: grid;
  gap: 0.25rem;
}
.section h3 {
  margin: 0 0 0.375rem;
  color: var(--ui-text-muted);
  font-size: 0.6875rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.slider-row {
  display: grid;
  grid-template-columns: minmax(0, 7.5rem) minmax(0, 1fr) 2.75rem;
  align-items: center;
  gap: 0.375rem;
  min-block-size: 2rem;
}
.slider-row .label {
  color: var(--ui-text-muted);
  font-size: 0.75rem;
}
.slider-row output {
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
  text-align: end;
}
.font-select {
  grid-column: span 2;
}
.shadows {
  margin-block-end: 0.25rem;
}
</style>
