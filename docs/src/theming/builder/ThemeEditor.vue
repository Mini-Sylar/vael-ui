<template>
  <div class="editor" :data-error="problem ? '' : undefined">
    <div ref="host" class="editor-host" :aria-label="t('theming.builder.editor.label')" />
    <Button
      v-if="problem"
      variant="ghost"
      size="sm"
      block
      :motion="false"
      class="editor-status"
      @click="jump"
    >
      <template #leading><PhWarningCircle :size="14" /></template>
      {{ t('theming.builder.editor.error', { line: problem.line, message: problem.message }) }}
    </Button>
    <p v-else class="editor-hint">
      <Kbd>{{ mod }}</Kbd><Kbd>Space</Kbd> {{ t('theming.builder.editor.hint') }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, shallowRef, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { PhWarningCircle } from '@phosphor-icons/vue'
import { Button, Kbd } from 'vael-ui'
import type { EditorView } from '@codemirror/view'
import { useEditor } from './editor'
import { parseTheme } from './literal'
import type { ThemeJson } from './types'

// theme.ts, editable: what you type becomes the theme as soon as it reads; the controls write back.
const props = defineProps<{ source: string }>()
const emit = defineEmits<{ change: [theme: ThemeJson] }>()

const { t } = useI18n()
const editor = useEditor()
const host = useTemplateRef<HTMLElement>('host')
const mod = typeof navigator !== 'undefined' && /Mac|iP/.test(navigator.platform) ? '⌃' : 'Ctrl'

let view: EditorView | undefined
const problem = shallowRef<{ line: number; message: string; at: number } | undefined>()
let parsing: ReturnType<typeof setTimeout> | undefined

function read() {
  if (!view) return
  const result = parseTheme(view.state.doc.toString())
  if (result.error) {
    const line = view.state.doc.lineAt(Math.min(result.error.at, view.state.doc.length)).number
    problem.value = { line, message: result.error.message, at: result.error.at }
  } else {
    problem.value = undefined
    emit('change', result.theme)
  }
}
function jump() {
  if (!view || !problem.value) return
  view.focus()
  view.dispatch({
    selection: { anchor: Math.min(problem.value.at, view.state.doc.length) },
    scrollIntoView: true,
  })
}
// The controls' edits land here unless you're typing; on leaving, the text takes the tidy form.
function replace(text: string) {
  if (!view || view.state.doc.toString() === text) return
  view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } })
}
watch(
  () => props.source,
  (text) => {
    if (view && !view.hasFocus) replace(text)
  },
)

onMounted(async () => {
  const [
    { basicSetup },
    { EditorView: View },
    { javascript },
    { autocompletion },
    language,
    { tags },
    { themeCompletions },
  ] = await Promise.all([
    import('codemirror'),
    import('@codemirror/view'),
    import('@codemirror/lang-javascript'),
    import('@codemirror/autocomplete'),
    import('@codemirror/language'),
    import('@lezer/highlight'),
    import('./completions'),
  ])
  if (!host.value) return
  const colours = language.HighlightStyle.define([
    { tag: [tags.keyword, tags.operatorKeyword, tags.modifier], color: 'var(--hl-keyword)' },
    { tag: [tags.string, tags.special(tags.string)], color: 'var(--hl-string)' },
    { tag: [tags.propertyName, tags.definition(tags.propertyName)], color: 'var(--hl-key)' },
    { tag: [tags.typeName, tags.className, tags.variableName], color: 'var(--hl-name)' },
    { tag: [tags.number], color: 'var(--hl-number)' },
    { tag: [tags.comment], color: 'var(--hl-comment)', fontStyle: 'italic' },
  ])
  const ownVars = () => {
    const vars = editor.theme.value.vars
    return typeof vars === 'object' ? Object.keys(vars) : []
  }
  view = new View({
    parent: host.value,
    doc: props.source,
    extensions: [
      basicSetup,
      javascript({ typescript: true }),
      autocompletion({ override: [themeCompletions(ownVars)], icons: false }),
      language.syntaxHighlighting(colours),
      View.lineWrapping,
      View.updateListener.of((update) => {
        if (
          update.docChanged &&
          update.transactions.some(
            (tr) =>
              tr.isUserEvent('input') ||
              tr.isUserEvent('delete') ||
              tr.isUserEvent('undo') ||
              tr.isUserEvent('redo') ||
              tr.isUserEvent('input.complete'),
          )
        ) {
          clearTimeout(parsing)
          parsing = setTimeout(read, 180)
        }
        if (update.focusChanged && !update.view.hasFocus && !problem.value) replace(props.source)
      }),
    ],
  })
})
onUnmounted(() => {
  clearTimeout(parsing)
  view?.destroy()
})
</script>

<style scoped>
.editor {
  --hl-keyword: light-dark(#cf222e, #ff7b72);
  --hl-string: light-dark(#0a3069, #a5d6ff);
  --hl-key: light-dark(#953800, #ffa657);
  --hl-name: light-dark(#8250df, #d2a8ff);
  --hl-number: light-dark(#0550ae, #79c0ff);
  --hl-comment: var(--ui-text-muted);
  display: grid;
  grid-template-rows: minmax(0, 1fr) auto;
  min-block-size: 0;
  border: 1px solid var(--ui-border);
  border-radius: var(--docs-radius, 0.75rem);
  background: var(--ui-muted);
  overflow: hidden;
}
.editor[data-error] {
  border-color: color-mix(in oklch, var(--ui-danger) 50%, var(--ui-border));
}
.editor-host {
  min-block-size: 0;
  overflow: hidden;
}
.editor-host :deep(.cm-editor) {
  block-size: 100%;
  background: transparent;
  font-size: 0.75rem;
}
.editor-host :deep(.cm-editor.cm-focused) {
  outline: none;
}
.editor-host :deep(.cm-scroller) {
  font-family: var(--builder-mono);
  line-height: 1.65;
}
.editor-host :deep(.cm-gutters) {
  border: 0;
  background: transparent;
  color: color-mix(in oklch, var(--ui-text-muted) 60%, transparent);
}
.editor-host :deep(.cm-activeLine),
.editor-host :deep(.cm-activeLineGutter) {
  background: color-mix(in oklch, var(--ui-text) 4%, transparent);
}
.editor-host :deep(.cm-cursor) {
  border-inline-start-color: var(--ui-text);
}
.editor-host :deep(.cm-selectionBackground),
.editor-host :deep(.cm-focused .cm-selectionBackground) {
  background: color-mix(in oklch, var(--ui-primary) 22%, transparent) !important;
}
.editor-host :deep(.cm-tooltip-autocomplete) {
  overflow: hidden;
  border: 1px solid var(--ui-border);
  border-radius: 0.5rem;
  background: var(--ui-surface);
  box-shadow: var(--ui-panel-shadow);
}
.editor-host :deep(.cm-tooltip-autocomplete ul li) {
  padding: 0.125rem 0.5rem;
  font-family: var(--builder-mono);
  font-size: 0.75rem;
}
.editor-host :deep(.cm-tooltip-autocomplete ul li[aria-selected]) {
  background: var(--ui-muted);
  color: var(--ui-text);
}
.editor-host :deep(.cm-completionDetail) {
  margin-inline-start: 0.75rem;
  color: var(--ui-text-muted);
  font-style: normal;
}
.editor-status {
  justify-content: start;
  border-radius: 0;
  border-block-start: 1px solid var(--ui-border);
  color: var(--ui-danger);
  font-size: 0.75rem;
  font-weight: 400;
}
.editor-hint {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  margin: 0;
  padding: 0.375rem 0.75rem;
  border-block-start: 1px solid var(--ui-border);
  color: var(--ui-text-muted);
  font-size: 0.75rem;
}
</style>
