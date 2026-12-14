<template>
  <div class="prompt">
    <div class="prompt-copy">
      <h3>{{ t('home.bento.promptTitle') }}</h3>
      <p>{{ t('home.bento.promptBody') }}</p>
      <Button class="prompt-button" @click="copy(SETUP_PROMPT, 'prompt')">
        <template #leading>
          <PhCheck v-if="copied === 'prompt'" aria-hidden="true" />
          <PhCopy v-else aria-hidden="true" />
        </template>
        <AnimatedText :value="copied === 'prompt' ? t('home.copied') : t('home.copyPrompt')" />
      </Button>
      <div class="prompt-cli">
        <span class="prompt-cli-label">{{ t('home.bento.orRun') }}</span>
        <Button
          variant="outline"
          size="sm"
          class="prompt-cli-command"
          :aria-label="`${t('component.copy')}: ${SKILLS_COMMAND}`"
          @click="copy(SKILLS_COMMAND, 'cli')"
        >
          <span class="prompt-dollar" aria-hidden="true">$</span>{{ SKILLS_COMMAND }}
          <template #trailing>
            <PhCheck v-if="copied === 'cli'" aria-hidden="true" />
            <PhCopy v-else aria-hidden="true" />
          </template>
        </Button>
      </div>
    </div>
    <!-- The prompt itself, readable before you copy it. -->
    <!-- The frame paints the edge: a mask on the scroller would fade its border and ring. -->
    <div class="prompt-frame">
      <pre
        v-scroll-mask
        class="prompt-text"
        tabindex="0"
        :aria-label="t('home.bento.promptTitle')"
        >{{ SETUP_PROMPT }}</pre>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onScopeDispose, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { AnimatedText, Button, vScrollMask } from 'vael-ui'
import { PhCheck, PhCopy } from '@phosphor-icons/vue'
import { SETUP_PROMPT, SKILLS_COMMAND } from '../../../setupPrompt'

const { t } = useI18n()
const copied = shallowRef<'prompt' | 'cli' | null>(null)
let timer: ReturnType<typeof setTimeout> | undefined

async function copy(text: string, which: 'prompt' | 'cli') {
  await navigator.clipboard.writeText(text)
  copied.value = which
  clearTimeout(timer)
  timer = setTimeout(() => (copied.value = null), 1800)
}
onScopeDispose(() => clearTimeout(timer))
</script>

<style scoped>
.prompt {
  display: grid;
  grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
  gap: 2rem;
  align-items: stretch;
}

.prompt-copy {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.75rem;
}

.prompt-copy h3 {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 600;
  letter-spacing: -0.015em;
}

.prompt-copy p {
  margin: 0;
  color: var(--ui-text-muted);
  line-height: 1.55;
  text-wrap: pretty;
}

.prompt-button {
  margin-block-start: 0.5rem;
}

.prompt-cli {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  margin-block-start: auto;
  padding-block-start: 1rem;
  max-inline-size: 100%;
}

.prompt-cli-label {
  font-size: 0.8125rem;
  color: var(--ui-text-muted);
}

.prompt-cli-command {
  max-inline-size: 100%;
  font-family: 'Geist Mono Variable', ui-monospace, 'SF Mono', Menlo, monospace;
  font-size: 0.78rem;
  font-weight: 400;
}

.prompt-dollar {
  margin-inline-end: 0.5em;
  color: var(--ui-text-muted);
}

.prompt-frame {
  display: grid;
  overflow: clip;
  border-radius: var(--ui-radius-surface);
  background: var(--ui-muted);
  box-shadow: inset 0 0 0 1px var(--ui-border);
}

.prompt-frame:has(> .prompt-text:focus-visible) {
  outline: 2px solid var(--ui-text);
  outline-offset: 2px;
}

.prompt-text {
  margin: 0;
  max-block-size: 17rem;
  overflow: auto;
  padding: 1.1rem 1.25rem;
  outline: none;
  font-family: 'Geist Mono Variable', ui-monospace, 'SF Mono', Menlo, monospace;
  font-size: 0.75rem;
  line-height: 1.65;
  color: var(--ui-text-muted);
  white-space: pre-wrap;
}

@media (max-width: 900px) {
  .prompt {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
