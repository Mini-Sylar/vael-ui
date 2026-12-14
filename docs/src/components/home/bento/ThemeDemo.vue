<template>
  <div ref="root" class="thd" @pointerdown="touched = true" @keydown="touched = true">
    <SelectButton
      v-model="id"
      size="sm"
      :items="items"
      :allow-empty="false"
      :aria-label="t('home.bento.themeTitle')"
    />
    <ConfigProvider :theme="THEMES[id] as UiTheme">
      <div class="thd-stage">
        <Field :label="t('home.bento.demoEmail')">
          <Input model-value="alex@example.com" />
        </Field>
        <div class="thd-row">
          <Checkbox :model-value="true" :label="t('home.bento.demoDigest')" />
          <Switch :model-value="true" :aria-label="t('home.bento.demoNotifications')" />
        </div>
        <Slider :model-value="64" :aria-label="t('home.bento.demoVolume')" />
        <div class="thd-row">
          <Button variant="secondary" size="sm">{{ t('home.bento.demoCancel') }}</Button>
          <Button size="sm">{{ t('home.bento.demoSave') }}</Button>
        </div>
      </div>
    </ConfigProvider>
  </div>
</template>

<script setup lang="ts">
import { computed, shallowRef, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  Button,
  Checkbox,
  ConfigProvider,
  Field,
  Input,
  SelectButton,
  Slider,
  Switch,
} from 'vael-ui'
import type { UiTheme } from 'vael-ui'
import { THEMES } from '../../../theming/themes'
import type { ThemeId } from '../../../theming/themes'
import { useLiveCard, useTicker } from '../useLiveCard'

const { t } = useI18n()
const IDS: ThemeId[] = ['standard', 'github', 'candy', 'brutalist', 'metro']
const id = shallowRef<ThemeId>('standard')
// Steps through the themes on its own while on screen, until someone picks one.
const touched = shallowRef(false)
const { active } = useLiveCard(useTemplateRef<HTMLElement>('root'))
useTicker(
  () => active.value && !touched.value,
  2400,
  () => {
    id.value = IDS[(IDS.indexOf(id.value) + 1) % IDS.length]!
  },
)
const items = computed(() =>
  IDS.map((value) => ({ label: t(`theming.gallery.names.${value}`), value })),
)
</script>

<style scoped>
.thd {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1rem;
  inline-size: 100%;
}

.thd-stage {
  display: grid;
  gap: 0.9rem;
  inline-size: min(100%, 19rem);
  padding: 1.1rem;
  border-radius: var(--ui-radius-surface);
  background: var(--ui-surface);
  color: var(--ui-text);
  box-shadow:
    0 0 0 1px var(--ui-border),
    0 10px 30px -14px color-mix(in oklch, black 30%, transparent);
}

.thd-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.thd-row:last-child {
  justify-content: flex-end;
}
</style>
