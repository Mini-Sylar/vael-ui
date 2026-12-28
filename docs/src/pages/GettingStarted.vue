<template>
  <GuideLayout :links="tocLinks">
    <h1>{{ t('gettingStarted.title') }}</h1>
    <p>{{ t('gettingStarted.intro') }}</p>

    <h2 id="install">{{ t('gettingStarted.installTitle') }}</h2>
    <p>{{ t('gettingStarted.installIntro') }}</p>
    <SelectButton
      v-model="installChoice"
      size="sm"
      :allow-empty="false"
      :items="installItems"
      class="pm-toggle"
    />
    <div v-if="installChoice === 'prompt'" class="install-prompt">
      <p>{{ t('gettingStarted.promptIntro') }}</p>
      <!-- The frame paints the edge: a mask on the scroller would fade its border and ring. -->
      <div class="prompt-frame">
        <pre v-scroll-mask tabindex="0" :aria-label="t('gettingStarted.promptTab')">{{
          SETUP_PROMPT
        }}</pre>
      </div>
      <Button size="sm" @click="copyPrompt">
        <template #leading>
          <PhCheck v-if="promptCopied" aria-hidden="true" />
          <PhCopy v-else aria-hidden="true" />
        </template>
        <AnimatedText :value="promptCopied ? t('home.copied') : t('home.copyPrompt')" />
      </Button>
    </div>
    <CodeBlock v-else lang="bash" :code="installCode" />

    <h2 id="usage">{{ t('gettingStarted.usageTitle') }}</h2>
    <p v-html="t('gettingStarted.usageIntro')" />
    <SelectButton
      v-model="defaultVariant"
      size="sm"
      :allow-empty="false"
      :items="[
        { label: t('component.vdom'), value: 'vdom' },
        { label: t('component.vapor'), value: 'vapor' },
      ]"
      class="usage-toggle"
    />
    <CodeBlock :code="usageCode" />
    <p v-html="t('gettingStarted.fontIntro')" />
    <CodeBlock
      lang="css"
      code="body {
  font-family: system-ui, sans-serif;
}"
    />

    <h2 id="vapor">{{ t('gettingStarted.vaporTitle') }}</h2>
    <p>{{ t('gettingStarted.vaporIntro') }}</p>
    <p v-html="t('gettingStarted.vaporPinIntro', { version: vaporVueVersion })" />
    <CodeBlock lang="bash" :code="vueInstallCode" />
    <p v-html="t('gettingStarted.vaporAppIntro')" />
    <CodeBlock
      lang="typescript"
      code="// main.ts
import { createVaporApp } from 'vue'
import App from './App.vue'

createVaporApp(App).mount('#app')"
    />
    <CodeBlock :code="vaporAppCode" />
    <p v-html="t('gettingStarted.vaporLibrariesIntro')" />
    <p v-html="t('gettingStarted.vaporForceIntro')" />
    <CodeBlock
      lang="typescript"
      code="// vite.config.ts
import vue from '@vitejs/plugin-vue'

export default {
  plugins: [
    vue({
      features: {
        vapor: true,
        // vael-ui doesn't use the Options API. If your own components don't either,
        // this drops its code from your bundle.
        optionsAPI: false,
      },
    }),
  ],
}"
    />
    <p v-html="t('gettingStarted.vaporForceTypes')" />
    <CodeBlock
      lang="json"
      code='// tsconfig.json
{
  "vueCompilerOptions": { "vapor": true }
}'
    />

    <h3 id="mixing">{{ t('gettingStarted.vaporMixTitle') }}</h3>
    <p v-html="t('gettingStarted.vaporMixIntro')" />
    <CodeBlock
      lang="typescript"
      code="// main.ts
import { createApp, vaporInteropPlugin } from 'vue'
import App from './App.vue'

createApp(App).use(vaporInteropPlugin).mount('#app')"
    />
    <CodeBlock :code="vaporMixCode" />

    <h2 id="dark-mode">{{ t('gettingStarted.darkModeTitle') }}</h2>
    <p v-html="t('gettingStarted.darkModeIntro')" />
    <CodeBlock
      lang="typescript"
      code="import { useColorScheme } from 'vael-ui'

const { mode, setMode } = useColorScheme({
  persist: {
    get: () => localStorage.getItem('theme'),
    set: (m) => localStorage.setItem('theme', m ?? ''),
  },
})"
    />
    <i18n-t keypath="gettingStarted.darkModeReveal" tag="p" scope="global">
      <template #link>
        <RouterLink to="/composables/useColorScheme/">{{
          t('gettingStarted.darkModeRevealLink')
        }}</RouterLink>
      </template>
    </i18n-t>
    <CodeBlock
      lang="typescript"
      code="// <button @click=&quot;toggleTheme&quot;>Toggle theme</button>
const toggleTheme = (event: MouseEvent) =>
  setMode(mode.value === 'dark' ? 'light' : 'dark', { from: event })"
    />
    <p v-html="t('gettingStarted.darkModeSection')" />
    <p v-html="t('gettingStarted.appearanceHeadIntro')" />
    <CodeBlock lang="html" :code="appearanceHeadCode" />

    <h2 id="directives">{{ t('gettingStarted.directivesTitle') }}</h2>
    <p v-html="t('gettingStarted.directivesIntro')" />
    <CodeBlock
      lang="typescript"
      code="// main.ts
import { createApp } from 'vue'
import { vTooltip, vScrollMask, vTruncate, vHoverIndicator, vDraggable } from 'vael-ui'
import App from './App.vue'

const app = createApp(App)
app.directive('tooltip', vTooltip)
app.directive('scroll-mask', vScrollMask)
app.directive('truncate', vTruncate)
app.directive('hover-indicator', vHoverIndicator)
app.directive('draggable', vDraggable)
app.mount('#app')"
    />
    <p v-html="t('gettingStarted.directivesNote')" />

    <h2 id="ssr">{{ t('gettingStarted.ssrTitle') }}</h2>
    <i18n-t keypath="gettingStarted.ssrIntro" tag="p" scope="global">
      <template #link>
        <RouterLink to="/docs/guides/nuxt/">{{ t('gettingStarted.ssrIntroLink') }}</RouterLink>
      </template>
    </i18n-t>
    <p v-html="t('gettingStarted.ssrNoExternal')" />
    <CodeBlock
      lang="typescript"
      code="// vite.config.ts
export default {
  ssr: { noExternal: ['vael-ui'] },
}"
    />
    <p v-html="t('gettingStarted.ssrTeleports')" />
    <CodeBlock
      lang="typescript"
      code="// server.js
const ctx = {}
const appHtml = await renderToString(app, ctx)
const html = template
  .replace('<!--app-html-->', appHtml)
  .replace('<!--teleports-->', ctx.teleports?.body ?? '')"
    />
    <CodeBlock
      lang="html"
      code='<!-- index.html -->
<body>
  <!--teleports-->
  <div id="app"><!--app-html--></div>
</body>'
    />
    <p v-html="t('gettingStarted.ssrLocale')" />

    <Message
      variant="info"
      :title="t('gettingStarted.usageImportNoteTitle')"
      class="callout"
      :ui="{ root: 'callout-info' }"
    >
      <i18n-t keypath="gettingStarted.usageImportNote" tag="span" scope="global">
        <template #link>
          <RouterLink to="/docs/guides/styling-and-layers/">{{
            t('gettingStarted.usageImportNoteLink')
          }}</RouterLink>
        </template>
      </i18n-t>
      <CodeBlock
        lang="typescript"
        code="// main.ts
import 'vael-ui/style.css'"
        class="callout-code"
      />
    </Message>
  </GuideLayout>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, shallowRef } from 'vue'
import { useHead } from '@unhead/vue'
import { usePageDescription } from '../composables/usePageDescription'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { AnimatedText, Button, Message, SelectButton, vScrollMask } from 'vael-ui'
import { PhCheck, PhCopy } from '@phosphor-icons/vue'
import CodeBlock from '../components/CodeBlock.vue'
import GuideLayout from '../components/GuideLayout.vue'
import { defaultVariant, packageManager, packageManagers } from '../preferences'
import { useBreadcrumbSchema } from '../composables/useBreadcrumbSchema'
import { appearanceHeadCode } from '../appearanceHeadCode'
import uiPackage from '../../../packages/ui/package.json'
import { SETUP_PROMPT } from '../setupPrompt'

const { t } = useI18n()
useHead({ title: () => t('gettingStarted.title') })
usePageDescription(() => t('gettingStarted.intro'))

useBreadcrumbSchema(() => [
  { name: 'Home', url: 'https://vael-ui.dev/' },
  { name: t('gettingStarted.title'), url: 'https://vael-ui.dev/docs/getting-started' },
])

const INSTALL_COMMANDS: Record<(typeof packageManagers)[number], string> = {
  npm: 'npm install vael-ui',
  pnpm: 'pnpm add vael-ui',
  yarn: 'yarn add vael-ui',
  bun: 'bun add vael-ui',
}
const installCode = computed(() => INSTALL_COMMANDS[packageManager.value])

// The prompt for a coding agent sits first in the row; your package manager stays selected.
const installItems = computed(() => [
  { label: t('gettingStarted.promptTab'), value: 'prompt' },
  ...packageManagers.map((item) => ({ label: item, value: item })),
])
const promptShown = shallowRef(false)
const installChoice = computed({
  get: () => (promptShown.value ? 'prompt' : packageManager.value),
  set: (value: string) => {
    promptShown.value = value === 'prompt'
    if (value !== 'prompt') packageManager.value = value as (typeof packageManagers)[number]
  },
})
const promptCopied = shallowRef(false)
let promptTimer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(promptTimer))
async function copyPrompt() {
  await navigator.clipboard.writeText(SETUP_PROMPT)
  promptCopied.value = true
  clearTimeout(promptTimer)
  promptTimer = setTimeout(() => (promptCopied.value = false), 1800)
}

// The exact Vue prerelease the Vapor build is compiled against.
const vaporVueVersion = uiPackage.devDependencies.vue
const EXACT_FLAGS: Record<(typeof packageManagers)[number], string> = {
  npm: '--save-exact',
  pnpm: '--save-exact',
  yarn: '--exact',
  bun: '--exact',
}
const vueInstallCode = computed(() =>
  INSTALL_COMMANDS[packageManager.value].replace(
    'vael-ui',
    `vue@${vaporVueVersion} ${EXACT_FLAGS[packageManager.value]}`,
  ),
)

const usageCode = computed(() => {
  const vapor = defaultVariant.value === 'vapor'
  const pkg = vapor ? 'vael-ui/vapor' : 'vael-ui'
  return `<script setup${vapor ? ' vapor' : ''} lang="ts">
import { Button, ConfigProvider } from '${pkg}'
<${'/script>'}

<template>
  <ConfigProvider :theme="{ primary: '#ea580c', radius: '12px' }">
    <Button @click="save">Save</Button>
  </ConfigProvider>
</template>`
})

const vaporAppCode = `<!-- App.vue -->
<script setup vapor lang="ts">
import { Button, Toaster, toast } from 'vael-ui/vapor'
<${'/script>'}

<template>
  <Toaster />
  <Button @click="toast('Saved')">Save</Button>
</template>`

const vaporMixCode = `<!-- Chart.vue, one component moved to Vapor -->
<script setup vapor lang="ts">
import { Button } from 'vael-ui/vapor'
<${'/script>'}

<template>
  <Button>Export</Button>
</template>`

const tocLinks = computed(() => [
  { id: 'install', label: t('gettingStarted.installTitle') },
  { id: 'usage', label: t('gettingStarted.usageTitle') },
  { id: 'vapor', label: t('gettingStarted.vaporTitle') },
  { id: 'dark-mode', label: t('gettingStarted.darkModeTitle') },
  { id: 'directives', label: t('gettingStarted.directivesTitle') },
  { id: 'ssr', label: t('gettingStarted.ssrTitle') },
])
</script>

<style scoped>
.callout {
  margin-bottom: 1rem;
}

:deep(.callout-info) {
  background: color-mix(in oklch, var(--ui-info) 10%, var(--ui-surface));
  border-color: color-mix(in oklch, var(--ui-info) 35%, var(--ui-border-strong));
}

.callout-code {
  margin-top: 0.625rem;
}

.usage-toggle {
  margin-bottom: 0.75rem;
}

.pm-toggle {
  margin-bottom: 0.75rem;
}

.install-prompt {
  display: grid;
  justify-items: start;
  gap: 0.75rem;
}

.install-prompt p {
  margin: 0;
}

.prompt-frame {
  justify-self: stretch;
  display: grid;
  overflow: clip;
  border-radius: var(--ui-radius-surface);
  background: var(--ui-muted);
  box-shadow: inset 0 0 0 1px var(--ui-border);
}

.prompt-frame:has(> pre:focus-visible) {
  outline: 2px solid var(--ui-text);
  outline-offset: 2px;
}

.install-prompt pre {
  margin: 0;
  max-block-size: 16rem;
  overflow: auto;
  padding: 1rem 1.15rem;
  outline: none;
  font-size: 0.75rem;
  line-height: 1.65;
  white-space: pre-wrap;
}
</style>
