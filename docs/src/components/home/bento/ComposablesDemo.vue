<template>
  <ul ref="list" class="cmp drum" :aria-label="t('home.bento.composablesTitle')">
    <li v-for="call in calls" :key="call.code" class="drum-row">
      <Button variant="ghost" block :motion="false" class="cmp-run" @click="call.run($event)">
        <code><span class="cmp-fn">{{ call.fn }}</span>{{ call.args }}</code>
        <template #trailing><PhPlay weight="fill" aria-hidden="true" /></template>
        <span class="sr-only">{{ t('home.bento.run') }}</span>
      </Button>
    </li>
    <li v-for="name in OTHERS" :key="name" class="drum-row">
      <Button
        :as="RouterLink"
        v-bind="{ to: `/composables/${name}/` }"
        variant="ghost"
        block
        :motion="false"
        class="cmp-run cmp-link"
      >
        <code><span class="cmp-fn">{{ name }}</span></code>
        <template #trailing><PhArrowUpRight aria-hidden="true" /></template>
      </Button>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { Button, confirmAction, toast, useColorScheme, useFileDrop } from 'vael-ui'
import { PhArrowUpRight, PhPlay } from '@phosphor-icons/vue'
import { allComposables } from '../../../composablesTaxonomy'
import { useAutoScroll } from './useAutoScroll'
import './drum.css'

// The ones the rows above already run.
const RUN = new Set(['useToast', 'confirmAction', 'useFileDrop', 'useColorScheme'])
const OTHERS = allComposables.filter((name) => !RUN.has(name))
const { t } = useI18n()
const list = useTemplateRef<HTMLElement>('list')
useAutoScroll(list)

const { browse } = useFileDrop({
  onFiles: (files) => toast.success(t('home.bento.picked', { name: files[0]?.name ?? '' })),
})

const { resolvedMode, setMode } = useColorScheme()
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const calls: { code: string; fn: string; args: string; run: (event: MouseEvent) => unknown }[] = [
  {
    code: 'toast',
    fn: 'toast.success',
    args: "('Saved')",
    run: () =>
      toast.success(t('home.bento.toastSaved'), { description: t('home.bento.toastSavedBody') }),
  },
  {
    code: 'confirm',
    fn: 'confirmAction',
    args: '({ title })',
    run: async () => {
      const { result } = confirmAction({
        title: t('home.bento.confirmTitle'),
        description: t('home.bento.confirmBody'),
        confirmLabel: t('home.bento.confirmOk'),
      })
      if (await result) toast(t('home.bento.archived'))
    },
  },
  {
    code: 'promise',
    fn: 'toast.promise',
    args: '(save())',
    run: () =>
      toast.promise(wait(1400), {
        loading: t('home.bento.saving'),
        success: t('home.bento.toastSaved'),
        error: '',
      }),
  },
  { code: 'drop', fn: 'useFileDrop', args: '().browse()', run: () => browse() },
  {
    code: 'scheme',
    fn: 'setMode',
    args: "('dark', { from })",
    run: (event) => setMode(resolvedMode.value === 'dark' ? 'light' : 'dark', { from: event }),
  },
]
</script>

<style scoped>
.cmp {
  position: relative;
  isolation: isolate;
  display: grid;
  align-content: start;
  gap: 0.15rem;
  margin: 0;
  padding: 0;
  list-style: none;
  inline-size: 100%;
  block-size: 15rem;
}

.cmp-run {
  --ui-button-bg: transparent;
  justify-content: space-between;
  font-weight: 400;
}

.cmp-run:hover {
  --ui-button-bg: transparent;
}

.cmp-run:is(:hover, :focus-visible) code {
  color: var(--ui-text);
}

.cmp-link :deep(svg) {
  opacity: 0.5;
}

.cmp-run code {
  font-family: 'Geist Mono Variable', ui-monospace, 'SF Mono', Menlo, monospace;
  font-size: 0.78rem;
  color: var(--ui-text-muted);
}

.cmp-fn {
  color: var(--ui-text);
}

.cmp-run :deep(svg) {
  color: var(--docs-accent, var(--ui-text-muted));
}

.sr-only {
  position: absolute;
  inline-size: 1px;
  block-size: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
</style>
