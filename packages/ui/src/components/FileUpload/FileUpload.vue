<template>
  <div
    ref="root"
    :class="rootPart.class"
    :style="rootPart.style"
    :data-state="dataState"
    v-bind="rootAttrs"
  >
    <div
      ref="dropzoneEl"
      :class="uiParts.dropzone.class"
      :style="uiParts.dropzone.style"
      :data-drag-over="isDragOver || undefined"
      @click="onDropzoneClick"
    >
      <slot :is-drag-over="isDragOver" :browse="browse">
        <p :class="uiParts.text.class" :style="uiParts.text.style">
          {{ messages.fileUpload.drop }}
        </p>
        <Button
          :id="browseId"
          type="button"
          size="sm"
          variant="secondary"
          :ui="{ root: themedUi()?.browse }"
          :disabled="isDisabled"
          :aria-labelledby="
            fieldControl.labelledBy() ? `${fieldControl.labelledBy()} ${browseId}` : undefined
          "
          :aria-describedby="fieldControl.describedBy()"
          :aria-invalid="isInvalid || undefined"
          @click="browse"
        >
          {{ messages.fileUpload.browse }}
        </Button>
      </slot>
    </div>

    <input
      ref="inputEl"
      :id="fieldControl.id"
      type="file"
      class="ui-file-upload-input"
      tabindex="-1"
      :accept="accept"
      :capture="capture || undefined"
      :multiple="multiple"
      :name="name"
      :form="formAttr(attrs)"
      :disabled="isDisabled"
      :aria-label="fieldControl.labelledBy() ? undefined : messages.fileUpload.browse"
      :aria-describedby="fieldControl.describedBy()"
      :aria-invalid="isInvalid || undefined"
      :aria-required="fieldControl.required() || undefined"
      @change="onInputChange"
      @focus="fieldControl.onFocus"
      @blur="fieldControl.onBlur"
    />
    <span class="ui-file-upload-status" aria-live="polite">{{ announcement }}</span>

    <TransitionGroup
      :ref="registerListEl"
      :data-ui-group="groupKey"
      tag="ul"
      v-bind="rowsTransition"
      :class="uiParts.list.class"
      :style="uiParts.list.style"
    >
      <li
        v-for="(file, index) in modelValue"
        :key="fileKey(file)"
        :class="uiParts.item.class"
        :style="[uiParts.item.style, staggerStyle(file)]"
      >
        <slot name="item" :file="file" :remove="() => removeFile(file)" :index="index">
          <!-- The middle goes, not the end: a version and the extension tell files apart. -->
          <span v-truncate.middle :class="uiParts.itemName.class" :style="uiParts.itemName.style">{{
            file.name
          }}</span>
          <span :class="uiParts.itemSize.class" :style="uiParts.itemSize.style">{{
            formatSize(file.size)
          }}</span>
          <button
            type="button"
            :class="uiParts.remove.class"
            :style="uiParts.remove.style"
            :aria-label="`${messages.fileUpload.remove} ${file.name}`"
            @click="removeFile(file)"
          >
            <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" fill="none">
              <path
                d="M4 4l8 8M12 4l-8 8"
                stroke="currentColor"
                stroke-width="1.5"
                stroke-linecap="round"
              />
            </svg>
          </button>
        </slot>
      </li>
    </TransitionGroup>
  </div>
</template>

<!--
  Validates File[] model only (no HTTP/auto-upload/progress chrome).
  Dropzone + hidden input (via useFileDrop, headless and reusable) + accept/maxSize/maxFiles validation.
  input: sr-only (not display:none) for form participation; Browse button + dropzone are alternate entry points.
  Rows animate via TransitionGroup (opacity fade, staggered per-batch); consumers own #item slot + model.
  The list stays mounted when empty (hidden by :empty) so the first and last rows animate too.
  Comments outside template to avoid DOM nodes in production.
-->
<script setup lang="ts">
import type { FormControlAttrs } from '../../attrs'
import { useModelProp } from '../../composables/useModelProp'
import './FileUpload.css'
import { withProviderDefaults } from '../../config'
import '../shared/tokens.css'
import '../../motion/timing.css'
import {
  computed,
  nextTick,
  onMounted,
  shallowRef,
  useAttrs,
  useId,
  useTemplateRef,
  watch,
} from 'vue'
import { transitionGroupRef } from '../../composables/dom'
import Button from '../Button/Button.vue'
import { vTruncate } from '../../directives/vTruncate'
import { formAttr, useFieldControl } from '../../composables/useFieldControl'
import { omitAttrs } from '../../composables/forwardedListeners'
import { useFileDrop } from '../../composables/useFileDrop'
import { useFormReset } from '../../composables/useFormReset'
import { useMessages, fileUploadMessages } from '../../messages'
import { useClassMerge, resolveUiPart } from '../../classes'
import type { UiPartValue } from '../../classes'
import { useThemedUi } from '../../theme'
import { useComponentList } from '../../motion/useMotion'
import { useMotionStyle } from '../../motion/context'
import type { FileUploadMotion } from '../../motion/types'

export type FileRejectReason = 'accept' | 'maxSize' | 'maxFiles'

defineOptions({ inheritAttrs: false })

const attrs = useAttrs()
// `form` belongs to the file input that posts the files.
const rootAttrs = computed(() => omitAttrs(attrs, ['form']))

const rawProps = withDefaults(
  defineProps<
    {
      /** Native `accept` syntax: `.pdf`, `image/png`, `image/*`, comma-separated. */
      accept?: string
      /** Native `capture`: opens the camera instead of the picker on mobile. `'user'`/`'environment'` pick the
       * facing side; `true` lets the browser choose. */
      capture?: boolean | 'user' | 'environment'
      /**
       * Accepts several files that add to the list. When `false`, a new file replaces the current one.
       * @default true
       */
      multiple?: boolean
      /** Maximum size per file, in bytes. Larger files fire `@reject` with `'maxSize'`. */
      maxSize?: number
      /** Maximum number of files in the list. Files past it fire `@reject` with `'maxFiles'`. */
      maxFiles?: number
      /** Disables the dropzone, browse button and file input. @default false */
      disabled?: boolean
      /** Native `name` on the file input. */
      name?: string
      /**
       * How file rows come and go. `false` adds and removes them at once. An object animates them
       * your way: values for the `item` part (`{ initial: { item: { opacity: 0, y: 6 } } }`),
       * `stagger`, or `enter` / `leave` hooks for your own library.
       * @default true
       */
      motion?: FileUploadMotion
      /** Class and style overrides for each part. */
      ui?: Partial<{
        root: UiPartValue
        dropzone: UiPartValue
        browse: UiPartValue
        list: UiPartValue
        item: UiPartValue
        remove: UiPartValue
        /** The "Drop files here" line in the dropzone. */
        text: UiPartValue
        /** A file's name in the list. */
        itemName: UiPartValue
        /** A file's size in the list. */
        itemSize: UiPartValue
      }>
    } & {
      /** Accepted files. @default [] */
      files?: File[]
      /** Read to tell a `v-model:files` from a starting value. */
      'onUpdate:files'?: (value: File[]) => void
    } & /* @vue-ignore */ FormControlAttrs<'accept' | 'capture' | 'disabled' | 'multiple' | 'name'>
  >(),
  { capture: undefined, multiple: true, disabled: false, motion: undefined },
)
const modelValue = useModelProp<File[]>(
  rawProps,
  'files',
  (value) => emit('update:files', value),
  () => [],
)
const props = withProviderDefaults(rawProps, { motion: true })

const emit = defineEmits<{
  /** Fires for each file that `accept`, `maxSize` or `maxFiles` rejects, with the reason. */
  reject: [{ file: File; reason: FileRejectReason }]
  /** Fires with the files accepted from a pick, a drop or a paste. */
  add: [files: File[]]
  /** Fires when you remove a file from the list. */
  remove: [file: File]
  /** Fires when `files` changes (`v-model:files`). */
  'update:files': [value: File[]]
}>()

defineSlots<{
  /** Custom dropzone content; the dropzone keeps its drag-and-drop handling. Receives `isDragOver` and `browse`. */
  default(props: { isDragOver: boolean; browse: () => void }): unknown
  /** Replaces one file row's content; the library keeps the `<li>`. */
  item(props: { file: File; remove: () => void; index: number }): unknown
}>()

const messages = useMessages({ fileUpload: fileUploadMessages })
const fieldControl = useFieldControl({ filled: () => modelValue.value.length > 0 })
const isDisabled = computed(() => props.disabled || fieldControl.disabled())

const hadReject = shallowRef(false)
const isInvalid = computed(() => hadReject.value || fieldControl.invalid())
const dataState = computed(() => (isInvalid.value ? 'invalid' : 'idle'))
// In a Field, Browse reads the label first: "Attachments Browse files".
const browseId = useId()

// Rejected files are read out politely; emptied first so the same message reads again.
const announcement = shallowRef('')
const REJECT_MESSAGE = {
  accept: 'rejectedAccept',
  maxSize: 'rejectedMaxSize',
  maxFiles: 'rejectedMaxFiles',
} as const
function announce(rejects: { file: File; reason: FileRejectReason }[]) {
  announcement.value = ''
  if (rejects.length === 0) return
  const text = rejects
    .map(({ file, reason }) =>
      messages.value.fileUpload[REJECT_MESSAGE[reason]].replace('{name}', file.name),
    )
    .join(' ')
  nextTick(() => (announcement.value = text))
}

function fileKey(file: File): string {
  return `${file.name}:${file.size}:${file.lastModified}`
}

// Stagger per-batch (position in THIS drop/pick), not v-for index; capped so large batches don't wait too long.
const STAGGER_CAP = 8
const staggerIndex = new Map<string, number>()
function staggerStyle(file: File) {
  return { '--ui-file-item-index': staggerIndex.get(fileKey(file)) ?? 0 }
}

function matchesAccept(file: File, accept: string): boolean {
  const patterns = accept
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)
  if (patterns.length === 0) return true
  return patterns.some((pattern) => {
    if (pattern.startsWith('.')) return file.name.toLowerCase().endsWith(pattern.toLowerCase())
    if (pattern.endsWith('/*')) return file.type.startsWith(pattern.slice(0, -1))
    return file.type === pattern
  })
}

const UNITS: Array<[number, string]> = [
  [1e9, 'gigabyte'],
  [1e6, 'megabyte'],
  [1e3, 'kilobyte'],
]
function formatSize(bytes: number): string {
  for (const [threshold, unit] of UNITS) {
    if (bytes >= threshold) {
      return new Intl.NumberFormat(undefined, {
        style: 'unit',
        unit,
        unitDisplay: 'short',
        maximumFractionDigits: 1,
      }).format(bytes / threshold)
    }
  }
  return `${bytes} B`
}

function processFiles(incoming: File[]) {
  if (isDisabled.value) return
  const existing = modelValue.value
  // Without multiple: only first file considered (mirrors native <input> behavior on multi-file drop).
  const pool = props.multiple ? incoming : incoming.slice(0, 1)
  const limit = props.maxFiles ?? (props.multiple ? Infinity : 1)
  const seenKeys = new Set(existing.map(fileKey))
  const accepted: File[] = []
  const rejects: { file: File; reason: FileRejectReason }[] = []
  const reject = (file: File, reason: FileRejectReason) => {
    emit('reject', { file, reason })
    rejects.push({ file, reason })
  }

  for (const file of pool) {
    if (props.accept && !matchesAccept(file, props.accept)) {
      reject(file, 'accept')
      continue
    }
    if (props.maxSize !== undefined && file.size > props.maxSize) {
      reject(file, 'maxSize')
      continue
    }
    const key = fileKey(file)
    if (seenKeys.has(key)) continue // silent dedupe, not a rejection
    const projectedCount = (props.multiple ? existing.length : 0) + accepted.length
    if (projectedCount >= limit) {
      reject(file, 'maxFiles')
      continue
    }
    seenKeys.add(key)
    accepted.push(file)
  }

  hadReject.value = rejects.length > 0
  announce(rejects)
  if (accepted.length === 0) return
  accepted.forEach((file, i) => staggerIndex.set(fileKey(file), Math.min(i, STAGGER_CAP - 1)))
  modelValue.value = props.multiple ? [...existing, ...accepted] : accepted
  emit('add', accepted)
}

const FOCUSABLE =
  'button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'

function liveRows(): Element[] {
  return [...(listEl.value?.children ?? [])].filter(
    // A leaving row: the CSS look's class, or lifted out of the flow by the motion system.
    (el) =>
      !el.classList.contains('ui-file-item-leave-active') &&
      (el as HTMLElement).style.position !== 'absolute',
  )
}

function removeFile(file: File) {
  const row = document.activeElement?.closest('li')
  const rows = liveRows()
  const index = row && row.parentElement === listEl.value ? rows.indexOf(row) : -1
  staggerIndex.delete(fileKey(file))
  modelValue.value = modelValue.value.filter((f) => f !== file)
  emit('remove', file)
  // The removed row takes focus with it; hand it to the row that slides into
  // its place, or the one before, or back to the dropzone.
  if (index < 0) return
  nextTick(() => {
    const remaining = liveRows()
    const target = remaining[index] ?? remaining[index - 1]
    const el =
      target?.querySelector<HTMLElement>(FOCUSABLE) ??
      dropzoneEl.value?.querySelector<HTMLElement>(FOCUSABLE)
    el?.focus()
  })
}

const root = useTemplateRef<HTMLElement>('root')
useFormReset(modelValue, () => root.value)
const inputEl = useTemplateRef<HTMLInputElement>('inputEl')
const dropzoneEl = useTemplateRef<HTMLElement>('dropzoneEl')

const listEl = shallowRef<HTMLElement | null>(null)
const groupKey = useId()
const registerListEl = transitionGroupRef(listEl, groupKey)
// Yours (an object, or a shared style): rows come and go on the motion system. Otherwise the
// built-in CSS look, its exit collapsing the row from its measured height.
const style = useMotionStyle()
const listMotion =
  (typeof rawProps.motion === 'object' || style?.value?.fileUpload || style?.value?.list) &&
  props.motion !== false
    ? useComponentList(() => rawProps.motion, {
        key: 'fileUpload',
        part: 'item',
        name: 'FileUpload',
        look: { opacity: 0 },
      })
    : undefined
const rowsTransition = computed(() =>
  listMotion
    ? listMotion.transition
    : {
        name: 'ui-file-item',
        css: !!props.motion,
        onBeforeLeave: props.motion
          ? (el: Element) =>
              (el as HTMLElement).style.setProperty(
                '--ui-file-item-block-size',
                `${el.getBoundingClientRect().height}px`,
              )
          : undefined,
      },
)

function browse() {
  if (isDisabled.value) return
  inputEl.value?.click()
}

// Skip if target is already interactive to avoid double-open.
function onDropzoneClick(event: MouseEvent) {
  const target = event.target as HTMLElement
  if (target.closest('button, a, input, select, textarea, [tabindex]')) return
  browse()
}

function onInputChange(event: Event) {
  const target = event.target as HTMLInputElement
  processFiles(Array.from(target.files ?? []))
  syncInputFiles() // a rejected pick leaves the input
}

// The input holds the list, so `name` posts every file, dropped and pasted ones too.
function syncInputFiles() {
  const input = inputEl.value
  if (!input || typeof DataTransfer === 'undefined') return
  const transfer = new DataTransfer()
  for (const file of modelValue.value) transfer.items.add(file)
  input.files = transfer.files
}
watch(modelValue, syncInputFiles, { flush: 'post' })
onMounted(() => modelValue.value.length > 0 && syncInputFiles())

// Drop files or a folder on the dropzone, or paste them while it has focus or the pointer.
const { isDragOver } = useFileDrop(dropzoneEl, {
  onFiles: processFiles,
  disabled: () => isDisabled.value,
  paste: true,
})

const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.fileUpload,
  () => props.ui,
)
const rootPart = computed(() =>
  resolveUiPart(
    cx,
    themedUi()?.root,
    'ui-file-upload',
    isDisabled.value && 'ui-file-upload--disabled',
  ),
)
// Parts that follow only the theme and `ui`, resolved in one pass.
const uiParts = computed(() => {
  const ui = themedUi()
  return {
    dropzone: resolveUiPart(cx, ui?.dropzone, 'ui-file-upload-dropzone'),
    list: resolveUiPart(cx, ui?.list, 'ui-file-upload-list'),
    item: resolveUiPart(cx, ui?.item, 'ui-file-upload-item'),
    remove: resolveUiPart(cx, ui?.remove, 'ui-file-upload-remove'),
    text: resolveUiPart(cx, ui?.text, 'ui-file-upload-text'),
    itemName: resolveUiPart(cx, ui?.itemName, 'ui-file-upload-item-name'),
    itemSize: resolveUiPart(cx, ui?.itemSize, 'ui-file-upload-item-size'),
  }
})

defineExpose({
  /** Root element. */
  el: root,
  /** Dropzone element. */
  dropzoneEl,
  /** Native file input. */
  inputEl,
  /** File list element (`null` until the first file is added). */
  listEl,
  /** Opens the native file picker (no-op while disabled). */
  browse,
})
</script>
