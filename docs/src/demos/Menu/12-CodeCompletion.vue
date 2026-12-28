<template>
  <section class="demo">
    <h3>Code completion</h3>
    <p class="note">
      A RegExp with no trigger character, <code>/\b(\w{2,})$/</code>, offers completions after two
      letters of any word, the way an editor does. Ctrl+Space opens them sooner, at the word you’re
      in. The pick replaces the word and adds nothing after it. Shiki colours the text through
      Textarea’s <code>#display</code>. Symbols there take the pointer with
      <code>pointer-events: auto</code>, and one Popover, pointed at the symbol under the pointer
      with <code>triggerEl</code>, shows its signature and moves from symbol to symbol. Pressing a
      symbol still puts the caret in it.
    </p>
    <Textarea
      ref="field"
      v-model="code"
      :rows="6"
      class="editor"
      spellcheck="false"
      aria-label="Code"
    >
      <!-- Textarea draws this over its text, wrapped and scrolled the same; it keeps every key. -->
      <template #display="{ value }">
        <span class="shiki" @pointerover="point">
          <template v-for="(line, row) in colour(value)" :key="row">
            <template v-for="(token, i) in line" :key="i">
              <span
                v-if="docs[token.text.trim()]"
                class="symbol"
                :data-symbol="token.text.trim()"
                :style="token.style"
                >{{ token.text }}</span
              >
              <span v-else :style="token.style">{{ token.text }}</span>
            </template>
            <template v-if="row < lineCount(value) - 1">{{ '\n' }}</template>
          </template>
        </span>
      </template>
    </Textarea>
    <!-- One card for every symbol: it hovers the one under the pointer and moves to the next. -->
    <Popover
      v-model:open="card"
      :trigger-el="symbol"
      open-on-trigger-hover
      :open-delay="400"
      side="top"
      align="start"
      :aria-label="name"
    >
      <!-- Each symbol's card fades up as the panel glides to it. -->
      <SymbolCard
        v-if="name"
        :key="name"
        v-animate="{ initial: { opacity: 0.35, blur: 2 }, exit: false }"
        :name
        v-bind="docs[name]!"
      />
    </Popover>
    <Menu
      v-model:open="open"
      :items="symbols.filter((symbol) => symbol.label!.startsWith(word))"
      :trigger-el="field"
      :trigger="/\b(\w{2,})$/"
      :insert-text="(symbol) => symbol.label!"
      @update:query="(typed) => (word = typed)"
      aria-label="Completions"
    >
      <template #item="{ item }">
        <span class="kind">{{ item.value }}</span>
        <span class="name">{{ item.label }}</span>
      </template>
    </Menu>
  </section>
</template>

<script setup lang="ts">
import { computed, onScopeDispose, shallowRef, useTemplateRef, watch } from 'vue'
import { onKeyStroke } from '@vueuse/core'
import { createHighlighter } from 'shiki'
import type { BundledLanguage, BundledTheme, HighlighterGeneric } from 'shiki'
import { Menu, Popover, Textarea } from 'vael-ui'
import { vAnimate } from 'vael-ui/motion'
import SymbolCard from './SymbolCard.vue'
import type { MenuItemData } from 'vael-ui'

// `value` holds the kind: what the row shows before the name.
// The word being completed, from Menu; the symbols that start with it are the list.
const word = shallowRef('')
const symbols: MenuItemData[] = [
  { label: 'computed', value: 'fn' },
  { label: 'shallowRef', value: 'fn' },
  { label: 'watch', value: 'fn' },
  { label: 'useTemplateRef', value: 'fn' },
  { label: 'const', value: 'kw' },
  { label: 'return', value: 'kw' },
  { label: 'count', value: 'var' },
  { label: 'doubled', value: 'var' },
]

const field = useTemplateRef('field')
const open = shallowRef(false)
const code = shallowRef(
  "import { computed, shallowRef } from 'vue'\n\nconst count = shallowRef(0)\nconst doubled = computed(() => count.value * 2)\n",
)

onKeyStroke(
  (event) => event.ctrlKey && event.code === 'Space',
  (event) => {
    event.preventDefault()
    open.value = true
  },
  { target: () => field.value?.textareaEl },
)

// The symbol under the pointer; moving off one onto plain text keeps it, so the card can be reached.
const symbol = shallowRef<HTMLElement>()
const card = shallowRef(false)
const name = computed(() => symbol.value?.dataset.symbol)
function point(event: PointerEvent) {
  const hit = (event.target as Element).closest<HTMLElement>('.symbol')
  if (hit) symbol.value = hit
}

// Typing redraws the tokens, so the card goes, as an editor's does.
watch(code, () => {
  card.value = false
  symbol.value = undefined
})

// Shiki loads once; after that each keystroke colours in step, with plain text until then.
type Line = { text: string; style?: Record<string, string> }[]
const highlighter = shallowRef<HighlighterGeneric<BundledLanguage, BundledTheme>>()
void createHighlighter({ themes: ['github-light', 'github-dark'], langs: ['typescript'] }).then(
  (ready) => (scopeAlive ? (highlighter.value = ready) : ready.dispose()),
)
let scopeAlive = true
onScopeDispose(() => {
  scopeAlive = false
  highlighter.value?.dispose()
})
const lineCount = (text: string) => text.split('\n').length
function colour(text: string): Line[] {
  if (!highlighter.value) return text.split('\n').map((line) => [{ text: line }])
  const { tokens } = highlighter.value.codeToTokens(text, {
    lang: 'typescript',
    themes: { light: 'github-light', dark: 'github-dark' },
    defaultColor: false,
  })
  return tokens.map((line) =>
    line.map((token) => ({
      text: token.content,
      style: token.htmlStyle as Record<string, string>,
    })),
  )
}

// What a hover shows for each symbol, as an editor's language server would.
const docs: Record<string, { kind: 'function' | 'variable'; signature: string; about: string }> = {
  computed: {
    kind: 'function',
    signature: 'function computed<T>(getter: () => T): ComputedRef<T>',
    about: 'A cached value that updates when what it reads changes.',
  },
  shallowRef: {
    kind: 'function',
    signature: 'function shallowRef<T>(value: T): ShallowRef<T>',
    about: 'A ref that tracks only `.value` itself, not what’s inside it.',
  },
  count: {
    kind: 'variable',
    signature: 'const count: ShallowRef<number>',
    about: 'Declared on line 3.',
  },
  doubled: {
    kind: 'variable',
    signature: 'const doubled: ComputedRef<number>',
    about: 'Declared on line 4.',
  },
}
</script>

<style scoped>
.editor {
  max-inline-size: 34rem;
  font-family: var(--ui-font-mono, ui-monospace, monospace);
  font-size: 0.8125rem;
}
.symbol {
  pointer-events: auto;
}
.kind {
  inline-size: 1.75rem;
  font-family: var(--ui-font-mono, ui-monospace, monospace);
  font-size: 0.6875rem;
  color: var(--ui-text-muted);
}
.name {
  font-family: var(--ui-font-mono, ui-monospace, monospace);
}
</style>
