import type { MetaRow } from './types'
import { appearanceHeadCode } from './appearanceHeadCode.ts'

export interface ComposableSection {
  id: string
  title: string
  text: string
  /** Demos (`UseFoo/02-Name`) shown on the site. */
  examples?: string[]
  /** A snippet: the skill reference shows it, and the site shows it when there are no `examples`. */
  code?: string
}

export interface ComposableContent {
  description: string
  /** Real named exports for the install snippet. Defaults to just the page
   * name, but a few pages (useToast, useDialogService) group several real
   * exports under one taxonomy/route name that isn't itself an export. */
  installNames?: string[]
  /** Has a matching `Use${Name}Demo.vue` in `composable-demos/` when true. */
  hasLiveDemo?: boolean
  /** Other `composable-demos/*.vue` files the main demo imports, such as a
   * custom child component, whose source is concatenated into the shown
   * code block too, so the code readers see actually matches what runs. */
  extraSourceFiles?: string[]
  /** Short lines for choosing between this export and a neighbour, shown in a hint box under the description. */
  hint?: string[]
  /** Shown when there's no live demo: a realistic, accurate usage snippet. */
  exampleCode?: string
  /** Optional script that must run in the HTML head before Vue loads. */
  headCode?: string
  /** A topic of its own after the examples: its text, and the demos (`UseFoo/02-Name`) it shows instead of them, or a code snippet. */
  sections?: ComposableSection[]
  params: MetaRow[]
  returns: MetaRow[]
}

export const composablesContent: Record<string, ComposableContent> = {
  confirmAction: {
    description:
      "Opens a confirm flow with one function call. It shows a centered dialog by default (`surface: 'dialog'`), or a popover anchored to `triggerEl` with `surface: 'popover'`. TypeScript offers only the options that fit the `surface` you pick. The confirm button shows its loading state while `onConfirm` runs, and the surface closes only when it succeeds. If `onConfirm` rejects, the surface stays open and `onError` fires. `confirmAction` wraps `openDialog` and `openPopover`; use those for anything it doesn't cover.",
    hasLiveDemo: true,
    params: [
      { name: 'title', type: 'string', description: 'The heading. Required on both surfaces.' },
      { name: 'description', type: 'string', description: 'The text under the heading.' },
      {
        name: 'confirmLabel / cancelLabel',
        type: 'string',
        description: "The button labels. Default `'Confirm'` and `'Cancel'`.",
      },
      {
        name: 'variant',
        type: 'ButtonVariant',
        description:
          "The confirm button's style. Default `'primary'`. Use `'danger'` for destructive actions.",
      },
      {
        name: 'onConfirm',
        type: '() => unknown | Promise<unknown>',
        description: 'Runs on confirm. The surface waits for it and closes when it succeeds.',
      },
      {
        name: 'onCancel',
        type: '() => void',
        description:
          "Runs when the cancel button is pressed. Escape and an outside click don't call it.",
      },
      {
        name: 'onError',
        type: '(error: unknown) => void',
        description: 'Fires when `onConfirm` rejects.',
      },
      {
        name: 'confirmButtonProps / cancelButtonProps',
        type: 'Partial<ButtonProps>',
        description: 'Sets any Button prop, beyond the label and variant shortcuts.',
      },
      {
        name: 'body / bodyProps',
        type: 'Component / Record<string, unknown>',
        description:
          'Adds content between the description and the buttons, such as a "type DELETE" input.',
      },
      {
        name: 'surface',
        type: "'dialog' | 'popover'",
        description:
          "Where the confirm opens: centered, or anchored to `triggerEl`. Default `'dialog'`.",
      },
      {
        name: 'position / size / …',
        type: 'DialogProps',
        description:
          "Passes any other Dialog prop through, such as `position` and `size`. Only with `surface: 'dialog'`, where `role` defaults to `'alertdialog'`.",
      },
      {
        name: 'triggerEl',
        type: 'TriggerRef | VirtualElement',
        description:
          "The element or rect the popover anchors to, as in `openPopover`. Required with `surface: 'popover'`.",
      },
      {
        name: 'ui',
        type: 'DialogUi | PopoverUi',
        description:
          'Class and style for each part. A popover takes its own parts plus `title`, `description` and `footer`, named as on the dialog.',
      },
      {
        name: 'side / align / sideOffset / …',
        type: 'PopoverProps',
        description: "Passes any other Popover prop through. Only with `surface: 'popover'`.",
      },
    ],
    returns: [
      {
        name: 'result',
        type: 'Promise<boolean | undefined>',
        description:
          'Settles with the outcome: `true` on confirm, `false` on cancel, `undefined` when dismissed with Escape or an outside click.',
      },
      {
        name: 'close',
        type: '(result?: boolean) => void',
        description: "Closes the surface from the opener's side.",
      },
      {
        name: 'panelEl',
        type: '{ readonly value: HTMLElement | null }',
        description:
          'The surface panel, `null` until it mounts. Use it to animate the panel yourself.',
      },
    ],
  },

  useDialogService: {
    description:
      'Opens a dialog from code: you open it, wait for its answer, and it goes. `openDialog(Component, options)` mounts any component as the dialog body, with typed props, and its `result` promise settles with what the body passes to `useDialogRef().close(result)`. It behaves as `<Dialog>` does, and `confirmAction()` is built on it. Mount one `<DialogHost />` at the root of your app to render them.',
    installNames: ['openDialog', 'useDialogRef', 'closeAllDialogs'],
    hasLiveDemo: true,
    extraSourceFiles: ['RenameFileDialogBody.vue', 'DeleteFileDialogBody.vue'],
    params: [
      {
        name: 'options.props',
        type: 'ComponentProps<C>',
        description: 'The opened component’s props, typed against the component you pass.',
      },
      {
        name: 'options.data',
        type: 'D',
        description: 'Anything to hand the opened component, read there as `useDialogRef().data`.',
      },
      {
        name: 'options.footer / footerProps',
        type: 'Component / ComponentProps<F>',
        description: "A component for Dialog's `#footer` slot, and its props.",
      },
      {
        name: 'options.onClose',
        type: '(result: T | undefined) => void',
        description:
          'Fires once with what `close(result)` passed, or `undefined` on Escape, an outside click or the close button.',
      },
      {
        name: 'options.onOpenChange',
        type: '(open: boolean, details: DialogOpenChangeDetails) => void',
        description:
          "The same as `<Dialog>`'s `@open-change`: `details.cancel()` keeps it as it is.",
      },
      {
        name: 'options.title / size / …',
        type: 'Partial<DialogProps>',
        description: 'Any `<Dialog>` prop.',
      },
    ],
    returns: [
      {
        name: 'openDialog(component, options)',
        type: 'OpenDialogHandle<T>',
        description:
          'Mounts `component` inside `<Dialog>`, rendered by the app-level `<DialogHost/>`. The handle has `result`, `close`, and the `panelEl` and `overlayEl` refs for your own animations.',
      },
      {
        name: 'useDialogRef()',
        type: 'DialogRef<D, T>',
        description:
          "Reaches the dialog from inside the opened component: `{ data, panelEl, overlayEl, close(result) }`. `close()` settles the opener's `result` promise.",
      },
      {
        name: 'closeAllDialogs()',
        type: '() => void',
        description:
          'Closes every dialog `openDialog` and `confirmAction` opened, each as its own `close()` would.',
      },
    ],
    sections: [
      {
        id: 'which',
        title: 'openDialog or <Dialog>',
        text: 'Use `openDialog` for a dialog you open, wait on and forget: a rename form, a multi-step flow, a confirm. A dialog your app keeps and manages, such as a window people move between or an inspector, belongs in your own state: render it as `<Dialog v-model:open>`, in a `v-for` for several. With `:modal="false"` the page stays usable behind them, and the window someone presses or focuses comes to the front by itself. Your state already says which windows are open, so closing them all is a loop.',
        code: `<Dialog
  v-for="win in windows"
  :key="win.id"
  v-model:open="win.open"
  :modal="false"
  :title="win.title"
>
  <component :is="win.body" />
</Dialog>`,
      },
      {
        id: 'navigation',
        title: 'When the page changes',
        text: 'A dialog from `openDialog` lives in `<DialogHost />`, not in the page that opened it, so it stays open when the page changes. Close it as a link inside it is clicked. Pass `closeOnHistoryBack: true` to close it on the back button instead of leaving the page.',
        code: `<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { useDialogRef } from 'vael-ui'

const dialog = useDialogRef()
</script>

<template>
  <RouterLink to="/projects/42" @click="dialog.close()">Open the project</RouterLink>
</template>`,
      },
      {
        id: 'close-all',
        title: 'Close them all',
        text: "`closeAllDialogs()` closes every dialog `openDialog` and `confirmAction` opened, for signing out or an expired session. Each closes as its own `close()` would: it plays its exit, its `result` settles with `undefined`, and a `beforeClose` guard still runs, so unsaved work can still ask. A `<Dialog>` in your template isn't touched: its `open` is yours.",
        code: `import { closeAllDialogs, closeAllPopovers } from 'vael-ui'

async function signOut() {
  closeAllDialogs()
  closeAllPopovers()
  await auth.signOut()
  await router.push('/login')
}`,
      },
    ],
  },

  usePopoverService: {
    description:
      "Opens anchored popovers from code instead of markup, with the same behavior as `<Popover>`. `openPopover(Component, options)` mounts any component inside a Popover anchored to `options.triggerEl`. `triggerEl` is required, because a popover opened from code has no `#trigger` slot. Its `result` promise settles with the value the opened component passes to `usePopoverRef().close(result)`. `confirmAction({ surface: 'popover' })` is built on it. Mount one `<PopoverHost />` at the root of your app to render them.",
    installNames: ['openPopover', 'usePopoverRef', 'closeAllPopovers'],
    hasLiveDemo: true,
    extraSourceFiles: ['RemoveTagPopoverBody.vue'],
    params: [
      {
        name: 'options.triggerEl',
        type: 'TriggerRef | VirtualElement',
        description:
          'The element the popover anchors to, or a rect to open at, such as a `Range` on a word in an editor. Focus stays where it is. Required.',
      },
      {
        name: 'options.props',
        type: 'ComponentProps<C>',
        description: 'The opened component’s props, typed against the component you pass.',
      },
      {
        name: 'options.data',
        type: 'D',
        description: 'Anything to hand the opened component, read there as `usePopoverRef().data`.',
      },
      {
        name: 'options.onClose',
        type: '(result: T | undefined) => void',
        description:
          'Fires once with what `close(result)` passed, or `undefined` on Escape or an outside click.',
      },
      {
        name: 'options.onOpenChange',
        type: '(open: boolean, details: PopoverOpenChangeDetails) => void',
        description:
          "The same as `<Popover>`'s `@open-change`: `details.cancel()` keeps it as it is.",
      },
      {
        name: 'options.side / align / …',
        type: 'Partial<PopoverProps>',
        description: 'Any `<Popover>` prop.',
      },
    ],
    returns: [
      {
        name: 'openPopover(component, options)',
        type: 'OpenPopoverHandle<T>',
        description:
          'Mounts `component` inside `<Popover>`, rendered by the app-level `<PopoverHost/>`. The handle has `result`, `close` and the `panelEl` ref.',
      },
      {
        name: 'usePopoverRef()',
        type: 'PopoverRef<D, T>',
        description:
          "Reaches the popover from inside the opened component: `{ data, panelEl, close(result) }`. `close()` settles the opener's `result` promise.",
      },
      {
        name: 'closeAllPopovers()',
        type: '() => void',
        description:
          'Closes every popover `openPopover` and `confirmAction` opened, each as its own `close()` would.',
      },
    ],
    sections: [
      {
        id: 'close-all',
        title: 'Close them all',
        text: "`closeAllPopovers()` closes every popover `openPopover` and `confirmAction` opened, for signing out or an expired session. Each closes as its own `close()` would, `beforeClose` included. A popover from `openPopover` lives in `<PopoverHost />`, so a link inside it should call `usePopoverRef().close()` as it's clicked, or it stays open on the new page. A `<Popover>` in your template isn't touched.",
      },
    ],
  },

  useToast: {
    description:
      'Toasts you show from code. Call `toast(title, options)` from anywhere, even outside a component. `toast.success`, `.error`, `.warning`, `.info` and `.loading` set the variant for you. `toast.promise(input, messages)` shows a loading toast at once, then swaps it for a success or error toast when the promise settles, with no `dismiss()` call. Toasts render in a `<Toaster/>`, which you mount once at the app root.',
    installNames: ['toast', 'useToastQueue'],
    hasLiveDemo: true,
    params: [],
    returns: [
      {
        name: 'toast(title, options?)',
        type: 'number | string',
        description:
          "Shows a toast with the default variant and returns its id for `dismiss(id)`: a number, or your own `id`. Showing an `id` that's already on screen updates that toast instead of adding another. Options: `id`, `description`, `variant`, `icon` (a component, shown before the title in place of the variant's own icon), `action: { label, onClick }`, and `duration` in ms (default 4000, or `Infinity` for loading toasts and toasts with an action; `Infinity` keeps it until someone closes it). `pinned` shows the toast in its own section, where newer toasts can't cover it. `toaster` sends it to the `<Toaster>` with that `name` instead of the unnamed one. `data` carries anything of yours to the Toaster's default slot, as `entry.data`.",
      },
      {
        name: 'toast.success / .error / .warning / .info / .loading',
        type: '(title, options?) => number | string',
        description:
          'Same signature with a fixed variant. `loading` defaults to `duration: Infinity`.',
      },
      {
        name: 'toast.promise(input, messages, options?)',
        type: 'Promise<T>',
        description:
          '`input` is a promise or a function that returns one. Shows `messages.loading` at once, then `messages.success` or `messages.error`. Each can be a string or a function of the settled value or error. It takes the same options except `icon`.',
      },
      {
        name: 'toast.dismiss(id?)',
        type: '(id?: number | string) => void',
        description: 'Dismisses one toast, or every toast when you omit `id`.',
      },
      {
        name: 'useToastQueue(toaster?)',
        type: '{ toasts, dismiss, pauseAll, resumeAll, setWaiting }',
        description:
          "Reads one Toaster's queue and pauses or resumes its timers: the unnamed Toaster, or the one whose `name` you pass. `<Toaster/>` uses it to pause timers on `pointerenter`. `setWaiting(ids)` holds the timers of toasts that aren't on screen yet.",
      },
    ],
  },

  useOverlayState: {
    description:
      "Tells code outside vael-ui's overlays whether one is open. `isOpen` is `true` while any overlay is open: a Dialog, Drawer, BottomSheet, Popover, Menu, ContextMenu, Select or another picker, CommandPalette or Tour. `isModalOpen` is `true` while a modal one covers the page and makes the rest of it inert. A Dialog or Drawer inside a `container` covers only that box, so it counts as open but not as modal. `count` is how many overlays are open, so a Popover opened from inside a Drawer makes `2`. Tooltips, toasts, an Editable being edited and a Sortable drag aren't overlays and don't count. Use it to skip your own keyboard shortcuts while an overlay has the keyboard, to run one only while a single overlay is open, or to dim your own page chrome while a modal is up (the browser's theme colour is `useColorScheme`'s `themeColor`). It needs no component: call it in a plain module or store as well as in setup, and keep the result for the app's lifetime.",
    exampleCode: `import { useOverlayState } from 'vael-ui'

const { isOpen, isModalOpen, count } = useOverlayState()

window.addEventListener('keydown', (event) => {
  if (event.key === 'e' && count.value === 1 && taskPanelOpen.value) completeTask()
  if (isOpen.value) return
  if (event.key === '/') openSearch()
})

// Your own fixed bar dims while a modal covers the page.
// <header :class="{ dimmed: isModalOpen }">`,
    params: [],
    returns: [
      {
        name: 'isOpen',
        type: 'ComputedRef<boolean>',
        description: '`true` while any vael-ui overlay is open. `false` on the server.',
      },
      {
        name: 'isModalOpen',
        type: 'ComputedRef<boolean>',
        description:
          "`true` while a modal overlay covers the page: a Dialog, Drawer, BottomSheet or CommandPalette, or a modal Tour. One inside a `container` doesn't count. `false` on the server.",
      },
      {
        name: 'count',
        type: 'ComputedRef<number>',
        description:
          'How many overlays are open, by the same rules as `isOpen`. `0` on the server.',
      },
    ],
  },

  useHistoryEntry: {
    description:
      'Lets a back gesture close a panel of your own instead of leaving the page, the way `close-on-history-back` does for Dialog, Popover, Menu and the other overlays. It shares one stack with them, so inside a sheet that sets it too, the first back press closes your panel and the next one closes the sheet. Call `push()` when the panel opens. `onBack` runs when a back gesture takes the entry: close the panel there. When the panel closes some other way, call `pop(true)` if it closed itself (Escape, a pick), so the entry is taken back now. Call `pop(false)` if something else closed it that may change the page, such as a link: the entry stays until the next page replaces it, and a back press skips it.',
    exampleCode: `import { watch } from 'vue'
import { useMediaQuery } from '@vueuse/core'
import { useHistoryEntry } from 'vael-ui'

const phone = useMediaQuery('(max-width: 768px)')
const entry = useHistoryEntry(phone, () => (open.value = false))

watch(open, (shown) => (shown ? entry.push() : entry.pop(true)))
onBeforeUnmount(() => entry.pop(false))`,
    params: [
      {
        name: 'enabled',
        type: 'MaybeRefOrGetter<boolean | undefined>',
        description: 'Whether `push()` adds an entry. Read on each push.',
      },
      {
        name: 'onBack',
        type: '() => void',
        description: 'Runs when a back gesture takes the entry. Close the panel here.',
      },
    ],
    returns: [
      {
        name: 'push',
        type: '() => void',
        description: 'Adds the entry. Call it as the panel opens.',
      },
      {
        name: 'pop',
        type: '(closedItself: boolean) => void',
        description:
          '`true` takes the entry back now. `false` leaves it for a page change that may follow. Does nothing when no entry is held.',
      },
    ],
  },

  useTour: {
    description:
      "The headless state machine behind `<Tour>`. It tracks the step index and groups, handles navigation and awaits each step's `onBeforeEnter`. It renders nothing and doesn't touch the DOM. `<Tour>` is `useTour()` plus a spotlight overlay and a `Popover` callout. Use the composable to build your own walkthrough UI, such as one animated with your own library, a callout that doesn't float, or an embedded panel.",
    exampleCode: `import { ref } from 'vue'
import { useTour } from 'vael-ui'
import type { TourStep } from 'vael-ui'

const open = ref(false)
const steps: TourStep[] = [
  { target: '#new-doc', title: 'Create something new' },
  { target: '#share', title: 'Invite your team' },
]

const { currentStep, currentIndex, total, isFirst, isLast, isTransitioning, next, prev, skip } =
  useTour(open, {
    steps,
    onFinish: () => console.log('tour finished'),
  })

// Point your own spotlight and callout at currentStep.value.target.
// next(), prev() and skip() move the tour; isTransitioning is true while an
// onBeforeEnter is pending.
open.value = true`,
    params: [
      {
        name: 'open',
        type: 'Ref<boolean>',
        description:
          "Shows or hides the tour. `true` resets to the first step: it waits for that step's `onBeforeEnter`, then fires `onStepChange` with `reason: 'open'`. `false` closes the tour without resetting it.",
      },
      {
        name: 'id',
        type: 'string',
        description:
          "Names this tour in every `details` object, so one shared handler can tell tours apart. vael-ui doesn't read it otherwise.",
      },
      {
        name: 'steps',
        type: 'MaybeRefOrGetter<readonly TourStep[]>',
        description:
          "The steps, in the same shape as `<Tour>`'s `steps` prop. Each step has a `target` (an element, a component ref or a CSS selector), plus optional `title`, `description`, `side`, `align`, `sideOffset`, `alignOffset`, `spotlightPadding`, `spotlightRadius`, `disableInteraction`, `onBeforeEnter` and `group`.",
      },
      {
        name: 'onStepChange',
        type: '(details: TourStepChangeDetails) => void',
        description:
          "Fires after a step change settles, including the first step (`reason: 'open'`). `details` is `{ index, step, reason, previousIndex, previousStep, id }`.",
      },
      {
        name: 'onSkip',
        type: '(details: TourEndDetails) => void',
        description: 'Fires when you call `skip()`. `details` is `{ index, step, id }`.',
      },
      {
        name: 'onFinish',
        type: '(details: TourEndDetails) => void',
        description:
          'Fires when you call `next()` on the last step. `details` is `{ index, step, id }`.',
      },
      {
        name: 'close',
        type: '() => void',
        description:
          'How finishing and skipping close the tour. Default `open.value = false`. `<Tour>` passes one that closes through its Popover, so its `before-close` guard runs.',
      },
    ],
    returns: [
      {
        name: 'id',
        type: 'string | undefined',
        description: 'The `options.id` you passed in.',
      },
      {
        name: 'currentIndex',
        type: 'Ref<number>',
        description: "The current step's index, from `0`.",
      },
      {
        name: 'currentStep',
        type: 'ComputedRef<TourStep | undefined>',
        description: 'The current step, as you passed it.',
      },
      {
        name: 'currentGroup',
        type: 'ComputedRef<string | undefined>',
        description: "The current step's `group`.",
      },
      {
        name: 'groups',
        type: 'ComputedRef<TourGroup[]>',
        description: 'The steps grouped as `{ group, steps }[]`, in first-seen order.',
      },
      {
        name: 'total / isFirst / isLast',
        type: 'ComputedRef',
        description: 'How many steps there are, and whether this is the first or the last.',
      },
      {
        name: 'isStarting',
        type: 'Ref<boolean>',
        description:
          '`true` while an opening tour looks for its first step. Show nothing until it turns `false`.',
      },
      {
        name: 'isTransitioning',
        type: 'Ref<boolean>',
        description:
          "`true` while the next step's `onBeforeEnter` is pending. `currentIndex` doesn't change until it settles, so keep the previous step's UI mounted until then.",
      },
      {
        name: 'next / prev',
        type: '() => Promise<void>',
        description:
          "Moves one step, passing over steps whose target isn't on the page. On the last step, `next()` calls `onFinish` and closes the tour through `close` instead.",
      },
      {
        name: 'skip',
        type: '() => void',
        description: 'Ends the tour: calls `onSkip` and closes it through `close`.',
      },
      {
        name: 'goTo',
        type: '(index: number) => Promise<void>',
        description: 'Jumps to the step at that index.',
      },
      {
        name: 'goToGroup',
        type: '(group: string) => Promise<void>',
        description: "Jumps to the group's first step.",
      },
    ],
  },

  useAsyncLoading: {
    description:
      'Tracks every in-flight promise you pass to `run()`. `loading` stays `true` until all of them settle, so overlapping calls, or several buttons sharing one instance, don\'t make the state flicker. `Button` uses it for `loading="auto"` when an `@click` handler returns a promise.',
    hasLiveDemo: true,
    params: [],
    returns: [
      {
        name: 'loading',
        type: 'ComputedRef<boolean>',
        description: "`true` while at least one `run()` call hasn't settled.",
      },
      {
        name: 'run',
        type: '<T>(fn: () => T | Promise<T>) => Promise<T>',
        description: 'Runs `fn` and counts it as in flight until it settles.',
      },
    ],
  },

  useNumberFormat: {
    description:
      "Formats and parses numbers for a locale, with both directions kept in sync. `format` turns a number into the localized display string, including any affixes. `parse` turns typed text back into a number, or `null` if the text is incomplete or invalid. `isPartial` tells valid in-progress input (`''`, `'-'`, `'1.'`) apart from invalid text, so you don't reject input mid-typing. `InputNumber` uses it for its currency, percent and decimal modes.",
    hasLiveDemo: true,
    params: [
      {
        name: 'locale',
        type: 'MaybeRefOrGetter<string | undefined>',
        description: 'The locale to format for. Default: the runtime locale.',
      },
      {
        name: 'mode',
        type: "MaybeRefOrGetter<'decimal' | 'currency' | 'percent' | undefined>",
        description: "The format style. Default `'decimal'`.",
      },
      {
        name: 'currency',
        type: 'MaybeRefOrGetter<string | undefined>',
        description: "The ISO currency code. Default `'USD'` when `mode` is `'currency'`.",
      },
      {
        name: 'minFractionDigits',
        type: 'MaybeRefOrGetter<number | undefined>',
        description:
          'The fewest decimals to show, passed to `Intl.NumberFormat` as `minimumFractionDigits`.',
      },
      {
        name: 'maxFractionDigits',
        type: 'MaybeRefOrGetter<number | undefined>',
        description:
          'The most decimals to show, passed to `Intl.NumberFormat` as `maximumFractionDigits`.',
      },
      {
        name: 'useGrouping',
        type: 'MaybeRefOrGetter<boolean | undefined>',
        description: 'Shows thousands separators. Default `true`.',
      },
      {
        name: 'prefix / suffix',
        type: 'MaybeRefOrGetter<string | undefined>',
        description:
          "Adds literal text that `Intl` doesn't handle, such as a unit label. `format` adds it and `parse` strips it.",
      },
    ],
    returns: [
      {
        name: 'formatOptions',
        type: 'ComputedRef<Intl.NumberFormatOptions>',
        description:
          'The `Intl.NumberFormat` options built from `mode`, `currency`, the fraction digits and grouping. Pass them to AnimatedNumber for the same format.',
      },
      {
        name: 'format',
        type: '(value: number | null) => string',
        description:
          "Turns a number into the full localized string, affixes included. Returns `''` for `null` or `NaN`.",
      },
      {
        name: 'parse',
        type: '(text: string) => number | null',
        description:
          "Turns typed text back into a number. Returns `null` for anything that isn't a complete, unambiguous number, including valid in-progress input.",
      },
      {
        name: 'isPartial',
        type: '(text: string) => boolean',
        description:
          "`true` for valid in-progress input that `parse` returns `null` for. Don't reject this input.",
      },
    ],
  },

  preventFocusZoom: {
    description:
      "Stops iOS from zooming the page when you focus a field. iOS zooms on any field with text under 16 px, and vael-ui's fields follow your font size, so at 14 px they trigger it. Call `preventFocusZoom()` once and fields keep your size on iPhone without the zoom. It adds `maximum-scale=1` to the viewport on iOS only, where pinch-to-zoom keeps working. Android and desktop never zoom on focus, so it leaves them alone. To get bigger fields on phones instead of changing the viewport, set `--ui-touch-font-size: 16px`.",
    exampleCode: `// main.ts
import { preventFocusZoom } from 'vael-ui'

preventFocusZoom()`,
    params: [],
    returns: [
      {
        name: 'changed',
        type: 'boolean',
        description:
          'Whether it changed the viewport: `true` on iOS, `false` elsewhere and during server rendering.',
      },
    ],
  },

  useHaptic: {
    hasLiveDemo: true,
    description:
      'Plays haptic feedback on phones that support it: `navigator.vibrate` on Android, and on iOS (Safari 17.4+) the tick a native switch plays. Elsewhere nothing plays. `isSupported` is `true` where the browser offers vibration or the iOS tick, which includes some desktop browsers that have no motor to feel. `intensity` scales every pulse. `ConfigProvider`\'s `haptics` sets it app-wide: `false` silences every call, yours included, for a "turn off haptics" setting, and `true` or `{ intensity }` also turns on vael-ui\'s own haptics. Call it from a user gesture, and keep it for moments that commit something.',
    exampleCode: `import { useHaptic } from 'vael-ui'

const haptic = useHaptic({ intensity: 1.5 })

function onSave() {
  save()
  haptic.notification('success')
}

// App-wide, in your root:
// <ConfigProvider :haptics="{ intensity: 1.2 }"> or :haptics="userWantsHaptics"`,
    params: [
      {
        name: 'intensity',
        type: 'number',
        description:
          "Scales every pulse: `0.5` is softer, `2` stronger. Default `1`. Multiplies with ConfigProvider's `haptics.intensity`. On Android it lengthens each pulse; iOS plays one fixed-strength tick per pulse.",
      },
    ],
    returns: [
      {
        name: 'isSupported',
        type: 'boolean',
        description:
          'Whether the browser offers vibration or the iOS tick. Some desktop browsers report `true` with nothing to feel.',
      },
      {
        name: 'selection',
        type: '() => void',
        description: 'Plays the lightest tick, for a choice changing.',
      },
      {
        name: 'impact',
        type: "(weight?: 'light' | 'medium' | 'heavy') => void",
        description: "Plays a bump, heavier for bigger moments. Default `'medium'`.",
      },
      {
        name: 'notification',
        type: "(type: 'success' | 'warning' | 'error') => void",
        description: 'Plays a short pattern for an outcome.',
      },
      {
        name: 'vibrate',
        type: '(pattern: number | number[]) => void',
        description:
          'Plays your own pattern in ms, vibration and pause alternating. iOS plays a tick per pulse.',
      },
    ],
  },

  mapRange: {
    hasLiveDemo: true,
    description:
      'Maps a number from one range onto another. `mapRange(x, [0, 300], [0, 1])` gives 0 at 0, 0.5 at 150 and 1 at 300. Past either end it holds the end value. Add points to bend the line: `mapRange(x, [-300, 0, 300], [-20, 0, 20])`. Use it with a live value in `v-animate`.',
    installNames: ['mapRange'],
    exampleCode: `import { mapRange } from 'vael-ui/motion'

mapRange(150, [0, 300], [0, 1]) // 0.5
mapRange(-40, [0, 300], [0, 1]) // 0: held at the end
mapRange(450, [0, 300, 600], [1, 1, 0]) // 0.5: solid until 300, then fades

// The card tilts with the drag, every frame, with no render:
// v-animate="{ animate: { rotate: () => mapRange(drag.x.value, [-300, 300], [-20, 20]) } }"`,
    params: [
      {
        name: 'value',
        type: 'number',
        description:
          'The number to turn into another: an offset, a scroll position, a slider value.',
      },
      {
        name: 'from',
        type: 'number[]',
        description:
          'Points along the range it comes from, in increasing order: `[0, 300]`, or more to bend the line.',
      },
      {
        name: 'to',
        type: 'number[]',
        description:
          'What each of those points becomes: `to[i]` for `from[i]`. Between two points it moves in a straight line.',
      },
    ],
    returns: [
      {
        name: 'result',
        type: 'number',
        description:
          'The number in the new range. Below the first point it’s `to[0]`, above the last it’s the last of `to`.',
      },
    ],
  },
  springEasing: {
    hasLiveDemo: true,
    description:
      'Turns a spring into a CSS `linear()` curve and the time it takes to settle, in ms. It\'s the curve vael-ui uses for `ConfigProvider`\'s `:motion="{ spring }"`. The result has the same shape as the options `element.animate()` takes, so your own animations can move on the same spring without a library. Damping below 1 overshoots.',
    exampleCode: `import { springEasing } from 'vael-ui/motion'

// { easing: 'linear(0, …, 1)', duration: 642 }
const spring = springEasing({ damping: 0.7, response: 0.4 })

panel.animate([{ opacity: 0, scale: 0.96 }, { opacity: 1, scale: 1 }], spring)

// Or in CSS
el.style.transition = \`transform \${spring.duration}ms \${spring.easing}\``,
    params: [
      {
        name: 'spring',
        type: "{ damping?: number; response?: number } | 'snappy' | 'smooth' | 'bouncy' | 'gentle'",
        description:
          'The spring to convert, as numbers or by name. Damping 1 settles without overshoot; below 1 it overshoots. `response` is roughly the time to arrive, in seconds.',
      },
      {
        name: 'velocity',
        type: 'number',
        description:
          'The speed it starts with, in distances per second, such as a flick handing its speed on. Negative moves away first. Default `0`.',
      },
    ],
    returns: [
      {
        name: 'easing',
        type: 'string',
        description: 'The CSS `linear()` easing that follows the spring.',
      },
      {
        name: 'duration',
        type: 'number',
        description: 'How long the spring takes to settle, in ms.',
      },
    ],
  },

  useColorScheme: {
    hasLiveDemo: true,
    description:
      "Sets the root `data-theme` to `light` or `dark`; `system` follows the OS preference. Pass `persist` to save the choice in cookies, a store or `localStorage`. Vue restores a saved choice on mount, which can be after first paint, so the HTML head snippet restores the color mode, and an optional root font size, before paint. Every call in the browser shares one state, so two toggles never disagree. Pass `{ from: event }` as the second argument to `setMode` and the new scheme spreads in a circle from the click, as the example below and this site's header toggle do. It uses a View Transition, timed by the `--ui-duration-drawer` and `--ui-ease-drawer` tokens, so a theme or a ConfigProvider `spring` that changes them retimes it too. Browsers without View Transitions, reduced motion and a ConfigProvider with `motion: false` switch at once. Most apps want this one switch for the whole page. For one section with a switch of its own, such as a theme preview, pass `local: true` and give its `mode` to that section's `<ConfigProvider :color-scheme=\"mode\">`. On a phone, `themeColor` keeps the browser's toolbar, and an installed app's status bar, on the page's colour, darkening with a modal's backdrop: no overlay can cover that bar.",
    exampleCode: `import { useColorScheme } from 'vael-ui'

const { mode, resolvedMode, setMode } = useColorScheme({
  initial: 'system',
  // The status bar follows the page, and darkens under a modal's backdrop.
  themeColor: true,
  persist: {
    get: () => localStorage.getItem('theme'),
    set: (mode) => {
      if (mode) localStorage.setItem('theme', mode)
      else localStorage.removeItem('theme')
    },
  },
})

// mode.value: 'system' | 'light' | 'dark'
// resolvedMode.value: 'light' | 'dark'
// From your theme toggle, spreading from the click:
// <button @click="(e) => setMode(resolvedMode === 'dark' ? 'light' : 'dark', { from: e })">`,
    headCode: appearanceHeadCode,
    params: [
      {
        name: 'initial',
        type: "'system' | 'light' | 'dark'",
        description: "The mode to use until `persist.get()` is read on mount. Default `'system'`.",
      },
      {
        name: 'persist',
        type: '{ get: () => string | null; set: (mode) => void }',
        description:
          "Saves and restores the choice. Without it, nothing is saved. `set` receives `null` for `'system'`.",
      },
      {
        name: 'motion',
        type: '{ duration?; easing?; initial?: { new? }; exit?: { old? }; enter? } | false',
        description:
          'Your own transition for every switch from this call, instead of the circle. `false` switches at once.',
      },
      {
        name: 'local',
        type: 'boolean',
        description:
          "A scheme of its own for one section, not the page: `<html>` is left alone. Pass `mode` to that section's ConfigProvider `colorScheme`; `'system'` follows the page.",
      },
      {
        name: 'themeColor',
        type: 'true | MaybeRefOrGetter<string>',
        description:
          "Keeps every `theme-color` meta, the colour of the browser's toolbar and of an installed app's status bar, on this colour, darkened under an open Dialog, Drawer or BottomSheet as its backdrop fades. `true` takes the page's own background (`<body>`'s, else `<html>`'s); a string, ref or getter takes any CSS colour, `var()` included, such as the colour at the top of the current screen. The first call that passes it owns it; a `local` call ignores it.",
      },
    ],
    returns: [
      {
        name: 'mode',
        type: "ShallowRef<'system' | 'light' | 'dark'>",
        description: 'The selected mode.',
      },
      {
        name: 'resolvedMode',
        type: "ShallowRef<'light' | 'dark'>",
        description: "The applied theme, with `'system'` resolved against the live media query.",
      },
      {
        name: 'setMode',
        type: '(mode, reveal?: { from?: Event | Element | { x, y }; duration?; easing?; motion? }) => { ready, finished }',
        description:
          "Sets the mode, persists it and applies it. With `reveal`, the new scheme spreads in a circle from `from`: a click, an element, or a point. `duration` (in ms) and `easing` default to the `--ui-duration-drawer` (500 ms) and `--ui-ease-drawer` (`cubic-bezier(0.32, 0.72, 0, 1)`) tokens. `motion` overrides the one given to `useColorScheme` for this switch. Returns the switch's `ready` and `finished` promises, which resolve at once when it switches without a transition.",
      },
    ],
    sections: [
      {
        id: 'your-own-transition',
        title: 'Your own transition',
        text: "Pass `motion` to `useColorScheme`, written like a component's `motion`: the old page leaves to `exit.old` and the new scheme comes in from `initial.new`, both turning and scaling about where the switch starts. Every switch from that call plays it. Values take their own timing, arrays play as keyframes, and a snapshot that sets its own `transformOrigin` keeps it. `setMode(mode, { motion })` overrides it for one switch. Without `from`, a switch starts from the center of the screen, as for a keyboard shortcut. The type is `ColorSchemeMotion`.",
        examples: ['UseColorScheme/02-YourOwnTransition'],
        code: `import { useColorScheme } from 'vael-ui'

const { setMode } = useColorScheme({
  motion: { duration: 800, exit: { old: { scale: 0, rotate: -180 } } },
})`,
      },
      {
        id: 'your-own-code',
        title: 'Your own code',
        text: "For what values can't describe, such as a shader, a canvas or GSAP, give `motion` an `enter` function. It runs once the new scheme sits under the old page's snapshot, and the switch lasts until what it returns finishes: a promise or an animation. It gets `layer`, an empty full-screen element that shows above both schemes, so a canvas you put there stays live. It also gets `signal`, which aborts when a second click cuts the switch short, `from`, `scheme`, `duration` and `easing`. Animate the snapshots themselves on `<html>` with `pseudoElement: '::view-transition-new(root)'` or `'::view-transition-old(root)'`. The new scheme is drawn above the old one, so a mask that reveals it goes on the new snapshot. `setMode` also returns the switch's `ready` and `finished` promises, for code that runs beside it, such as putting back a `view-transition-name` you gave an element for the switch. The types are `ColorSchemeContext` and `ColorSchemeSwitch`.",
        examples: ['UseColorScheme/03-ShaderSweep'],
        code: `import { useColorScheme } from 'vael-ui'

const { setMode } = useColorScheme({
  motion: {
    duration: 1000,
    async enter({ layer, signal, duration, easing }) {
      // The new scheme is drawn above the old: a soft gradient mask slides it down over the page.
      const mask = document.documentElement.animate(
        {
          maskImage: ['linear-gradient(black 47%, transparent 53%)', 'linear-gradient(black 47%, transparent 53%)'],
          maskSize: ['100% 300%', '100% 300%'],
          maskPosition: ['0 85%', '0 15%'],
        },
        { duration, easing, fill: 'both', pseudoElement: '::view-transition-new(root)' },
      )
      const canvas = layer.appendChild(document.createElement('canvas'))
      // …draw your shader into canvas each frame, from mask.effect.getComputedTiming().progress
      signal.addEventListener('abort', () => mask.cancel())
      await mask.finished.catch(() => {})
    },
  },
})`,
      },
    ],
  },

  useFloatingPosition: {
    description:
      'The positioning engine behind `Popover`, `Menu` and `Tooltip`. It computes `positionerStyle` (absolute `top` and `left`, plus `visibility`) for a reference and a floating element. It flips and shifts to stay on screen, and tracks changes with `autoUpdate` while `active` is `true`. Use it to build an anchored surface that no overlay component fits.',
    hasLiveDemo: true,
    sections: [
      {
        id: 'caret',
        title: 'Anchored to the caret',
        text: "A suggestion list in an editor follows the caret, not an element. Pass `referenceEl` an object with `getBoundingClientRect` instead, and `contextElement`, the element it sits in, so scrolling that element moves the list and scrolling it out of sight hides it. A `Range` needs no `contextElement`: it already knows where it sits. Keep one object that reads the caret each time it's asked, and call `update()` when the caret moves.",
        code: `<script setup lang="ts">
import { shallowRef, useTemplateRef } from 'vue'
import { useFloatingPosition } from 'vael-ui'
import type { VirtualElement } from 'vael-ui'

const editor = useTemplateRef<HTMLElement>('editor')
const list = useTemplateRef<HTMLElement>('list')
const open = shallowRef(false)
const caret: VirtualElement = {
  getBoundingClientRect: () => {
    const selection = window.getSelection()
    return selection?.rangeCount ? selection.getRangeAt(0).getBoundingClientRect() : new DOMRect()
  },
  get contextElement() {
    return editor.value ?? undefined
  },
}
const { positionerStyle, update } = useFloatingPosition({
  referenceEl: shallowRef(caret),
  floatingEl: list,
  active: open,
  align: 'start',
})

function onKeyup() {
  const selection = window.getSelection()
  const before = selection?.anchorNode?.textContent?.slice(0, selection.anchorOffset) ?? ''
  open.value = /@\\w*$/.test(before)
  if (open.value) void update()
}
</script>

<template>
  <div ref="editor" contenteditable="true" aria-label="Comment" @keyup="onKeyup" />
  <ul v-if="open" ref="list" :style="positionerStyle">
    <li>Alex Morgan</li>
    <li>Sam Taylor</li>
  </ul>
</template>`,
      },
    ],
    params: [
      {
        name: 'referenceEl',
        type: 'Ref<HTMLElement | VirtualElement | null>',
        description:
          'The anchor: an element, or `{ getBoundingClientRect, contextElement }` for a point that is not one, such as the caret.',
      },
      {
        name: 'floatingEl',
        type: 'Ref<HTMLElement | null>',
        description: 'The positioned surface.',
      },
      {
        name: 'active',
        type: 'MaybeRefOrGetter<boolean>',
        description:
          'Turns positioning on. Scroll and resize tracking run only while it is `true`.',
      },
      {
        name: 'side',
        type: 'MaybeRefOrGetter<Side>',
        description:
          "The side of the reference to place it on. It flips when there's no room. Default `'bottom'`.",
      },
      {
        name: 'align',
        type: "MaybeRefOrGetter<'start' | 'center' | 'end'>",
        description: "How it lines up along that side. Default `'center'`.",
      },
      {
        name: 'sideOffset',
        type: 'MaybeRefOrGetter<number>',
        description: 'The gap from the reference in px, along `side`. Default `8`.',
      },
      {
        name: 'alignOffset',
        type: 'MaybeRefOrGetter<number>',
        description: 'The shift along the alignment axis, in px. Default `0`.',
      },
      {
        name: 'matchReferenceWidth',
        type: 'MaybeRefOrGetter<boolean>',
        description:
          "Writes the reference's width to `--ui-anchor-inline-size` in `positionerStyle`. Your positioner CSS can read that variable.",
      },
      {
        name: 'maxHeightCap',
        type: 'MaybeRefOrGetter<number | undefined>',
        description:
          'Caps the returned `maxHeight` in px, even when the viewport has more room. Less room still wins.',
      },
      {
        name: 'onReferenceDisconnected',
        type: '() => void',
        description:
          'Fires once when `referenceEl` leaves the document while `active`, such as on a route change. Close the surface here.',
      },
    ],
    returns: [
      {
        name: 'positionerStyle',
        type: 'Ref<Record<string, string>>',
        description: 'The position to bind on the floating element: `:style="positionerStyle"`.',
      },
      {
        name: 'placement',
        type: 'Ref<Placement>',
        description: 'The resolved placement, after flipping.',
      },
      {
        name: 'transformOrigin',
        type: 'Ref<string>',
        description:
          "Points at the reference's center, on the panel's facing edge, so a scale animation grows out of the reference.",
      },
      {
        name: 'maxHeight',
        type: 'Ref<number | null>',
        description: 'The height left for the surface in px, or `null` while inactive.',
      },
      {
        name: 'update',
        type: '() => Promise<void>',
        description: "Measures again, for a change `autoUpdate` doesn't catch.",
      },
    ],
  },

  useVirtualizer: {
    description:
      'Renders only the visible rows of a long list, plus a few extra rows past each edge (overscan). `Select`, `Combobox` and `DataTable` use it for large lists. Use it to do the same for a scrolling list of your own.',
    hasLiveDemo: true,
    sections: [
      {
        id: 'list-under-content',
        title: 'A list under other content',
        text: 'When the scroll container holds more than the list, pass the list itself as `listEl`: its offset is measured and kept current as the content above it resizes. Several lists can share one container this way, each with its own. Give each row `data-virtual-index`: without `itemSize`, the first one is measured for the row height. A focused row stays rendered while it scrolls away (`keepFocused`, on by default).',
        code: `<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useVirtualizer } from 'vael-ui'

const props = defineProps<{ tasks: { id: string; title: string }[] }>()
const box = useTemplateRef<HTMLElement>('box')
const list = useTemplateRef<HTMLElement>('list')
const { listStyle, items } = useVirtualizer({
  containerEl: box,
  listEl: list,
  count: () => props.tasks.length,
})
</script>

<template>
  <div ref="box" style="block-size: 20rem; overflow-y: auto">
    <header>Today</header>
    <ul ref="list" :style="listStyle">
      <li
        v-for="row in items"
        :key="props.tasks[row.index]!.id"
        :data-virtual-index="row.index"
        :style="row.style"
      >
        <button>{{ props.tasks[row.index]!.title }}</button>
      </li>
    </ul>
  </div>
</template>`,
      },
      {
        id: 'find-in-page',
        title: 'Find in page',
        text: "Rows outside the window aren't in the page, so the browser's find (Ctrl+F or Cmd+F) can't reach them. Virtualize only a list that's too long to render whole, as `Menu` does past 100 rows. For a few hundred rows, render them all and give each row `content-visibility: auto` with a `contain-intrinsic-size`: the browser skips rows off screen, and find still reaches them. `Sortable`'s `virtualize` doesn't keep rows findable either: a row away from the screen keeps only its size.",
      },
    ],
    params: [
      {
        name: 'containerEl',
        type: 'Ref<HTMLElement | null>',
        description: 'The scroll container.',
      },
      {
        name: 'listEl',
        type: 'Ref<HTMLElement | null>',
        description:
          'The list itself, the element `listStyle` is bound to. `keepFocused` and the first-row measurement then look only at its rows, so several lists can share one container, and an unset `scrollMargin` is measured.',
      },
      {
        name: 'count',
        type: 'MaybeRefOrGetter<number>',
        description: 'The total number of rows.',
      },
      {
        name: 'itemSize',
        type: 'MaybeRefOrGetter<number | undefined>',
        description:
          'The row size in px. Omit it to measure the first row, the first element with `data-virtual-index` in `listEl` or else the container, with a 36 px estimate until then. Ignored with `dynamic`.',
      },
      {
        name: 'dynamic',
        type: 'MaybeRefOrGetter<boolean>',
        description:
          'Measures every row on its own, for rows whose height varies, such as wrapping text. Report each rendered row with `measureRow`. Default `false`.',
      },
      {
        name: 'estimateSize',
        type: 'MaybeRefOrGetter<number | undefined>',
        description: 'With `dynamic`: the height of a row not measured yet, in px. Default `40`.',
      },
      {
        name: 'getKey',
        type: '(index: number) => string | number',
        description:
          'With `dynamic`: each row’s identity, so a measured height follows its row when you prepend older rows. Unset, rows go by index.',
      },
      {
        name: 'overscan',
        type: 'MaybeRefOrGetter<number>',
        description:
          'The extra rows rendered past each edge. A list further than this from the view renders none. Default `8`.',
      },
      {
        name: 'scrollMargin',
        type: 'MaybeRefOrGetter<number | undefined>',
        description:
          'The px of content above the list in the same scroll container, such as a header or a form. The rendered rows and `scrollToIndex` then start where the list does. The container’s top padding is counted for you. Unset with `listEl`, it’s measured from the list; unset without, `0`.',
      },
      {
        name: 'keepFocused',
        type: 'MaybeRefOrGetter<boolean | undefined>',
        description:
          'Keeps the row that holds focus rendered while it scrolls away, so a keyboard user doesn’t lose their place. Tab or Shift+Tab from outside the list reaches the first or last row, as in a list that renders every row. Needs `data-virtual-index` on each row and rows placed by their `style`; pass `false` for a spacer-row layout. Default `true`.',
      },
      {
        name: 'onReachEnd',
        type: '() => void',
        description:
          "Fires once when the rendered window's last index reaches `count - 1 - overscan`. Fires again after `count` changes.",
      },
      {
        name: 'onReachStart',
        type: '() => void',
        description:
          "The same at the top: fires once when the rendered window's first index comes within `overscan` of 0, for loading older rows. Fires again after `count` changes.",
      },
    ],
    returns: [
      {
        name: 'listStyle',
        type: 'Ref<Record<string, string>>',
        description:
          'Gives the container its full scroll height. Bind it to a relatively positioned spacer inside the container.',
      },
      {
        name: 'items',
        type: 'Readonly<Ref<VirtualRow[]>>',
        description:
          'The rows to render now: `{ index, start, size, style }`. `style` places a row with `top`, so the row’s own `translate`, such as a `v-animate` entrance, still works.',
      },
      {
        name: 'scrollToIndex',
        type: "(index, align?: 'nearest' | 'start' | 'end' | 'center') => void",
        description:
          "Scrolls a row into view, counting the container's top padding and `scrollMargin`. Default `'nearest'`, which suits keyboard navigation: it doesn't scroll when the row is already visible.",
      },
      {
        name: 'measuredSize',
        type: 'Readonly<Ref<number | null>>',
        description: 'The resolved row size, without `dynamic`.',
      },
      {
        name: 'measureRow',
        type: '(index: number) => (el) => void',
        description:
          'With `dynamic`: reports a rendered row’s height. Bind `:ref="measureRow(row.index)"`, which returns the same callback for an index every render. `measureRow(index, el)` also works.',
      },
      {
        name: 'totalSize',
        type: 'Readonly<Ref<number>>',
        description:
          'The height of all rows in px, the value `listStyle` carries. Use it for a real `<table>`, which can’t take `listStyle`: put it in spacer rows instead.',
      },
    ],
  },

  useAnimate: {
    description:
      "Plays motion from your code, for something an event starts: a wrong code shaking, an item flying to the cart, a success card building in. `animate(target, values, options)` takes the same values and timing as `v-animate`, and follows the app's spring, `motion: false` and reduced motion. The end stays as the element's own style. Pass a list of steps and it plays them one after another as one sequence. To play motion as elements come in, use `v-animate` with `after` and `stagger` in the template.",
    hint: [
      '`useAnimate()`: use it in a component. Selectors match inside your element, and what it started stops when the component unmounts.',
      '`animate`: use it only outside a component, such as a shared `shake(el)` helper that other code calls with an element, or a test.',
    ],
    installNames: ['useAnimate', 'animate'],
    sections: [
      {
        id: 'outside-a-component',
        title: 'Outside a component',
        text: 'A shared helper that other code calls with an element uses plain `animate`, given the element itself.',
        code: `// shake.ts
import { animate } from 'vael-ui/motion'

export function shake(el: Element) {
  return animate(el, { x: [0, -8, 8, -4, 0] }, { duration: 300 })
}`,
      },
    ],
    exampleCode: `// In a component: useAnimate, scoped to it.
import { useTemplateRef } from 'vue'
import { useAnimate } from 'vael-ui/motion'

const { animate } = useAnimate(useTemplateRef('card'))

// One element: shake it.
function wrong() {
  animate('.field', { x: [0, -8, 8, -4, 0] }, { duration: 300 })
}

// A sequence: each step after the one before, unless its \`at\` says otherwise.
async function sent() {
  await animate([
    ['.card', { opacity: [0, 1], scale: [0.92, 1] }, { name: 'card' }],
    ['.check path', { pathLength: [0, 1] }, { at: 'card:60%' }],
    ['.title', { opacity: [0, 1], y: [6, 0] }, { at: '-0.15' }],
  ])
}`,
    params: [
      {
        name: 'element',
        type: 'Readonly<ShallowRef<Element | ComponentPublicInstance | null>>',
        description:
          '`useAnimate` only: the element selectors match inside. Leave it out and bind the returned `scope` with `ref="scope"`.',
      },
      {
        name: 'target',
        type: 'Element | ComponentPublicInstance | string | ArrayLike<Element>',
        description:
          'What moves: an element, a component, a list of elements, or a selector (inside the scope, with `useAnimate`).',
      },
      {
        name: 'values',
        type: 'MotionValues',
        description:
          'Where it moves to: `x`, `y`, `scale`, `rotate`, `opacity`, `pathLength`, any CSS property. An array is keyframes, from the first to the last. From wherever it is when there is no first.',
      },
      {
        name: 'options.spring / duration / easing',
        type: 'SpringName | Spring / number / string',
        description:
          "Its timing: a spring by name or numbers, or a `duration` in ms and an `easing`. Unset, the app's spring.",
      },
      {
        name: 'options.delay',
        type: 'number',
        description: 'Seconds before it starts.',
      },
      {
        name: 'options.stagger',
        type: "boolean | number | 'end' | 'center' | 'edges' | 'random' | ((index, count) => number)",
        description:
          'With several elements, one after another: `true`, seconds between each, an order, or a function giving each its start in seconds.',
      },
      {
        name: 'options.times / repeat / repeatType / repeatDelay',
        type: "number[] / number / 'loop' | 'reverse' | 'mirror' / number",
        description:
          'Keyframes: where each falls (0 to 1), how many more times they play (`Infinity` loops), how they repeat and the seconds held between runs.',
      },
      {
        name: 'options.onRepeat',
        type: '(count: number) => void',
        description: 'Keyframes, repeating: runs as each repeat starts, with how many it has done.',
      },
      {
        name: 'steps, { delay? }',
        type: 'SequenceStep[], { delay?: number }',
        description:
          'Instead of a target: a sequence, each step `[target, values, options]`. A step takes the options above plus `at` and `name`. The second argument holds the whole sequence `delay` seconds.',
      },
      {
        name: 'step options.at',
        type: 'SequenceAt',
        description:
          "Where the step starts. Unset: when the step before ends. `'+0.2'` / `'-0.15'`: seconds after or before that. `'50%'`: halfway through the step before. `1.2`: seconds from the start. `'card'`: with the step named `card`; `'card:60%'`: 60% of the way through it. TypeScript suggests the names your steps declare.",
      },
      {
        name: 'step options.name',
        type: 'string',
        description: "A name for the step, for a later step's `at`.",
      },
    ],
    returns: [
      {
        name: 'controls',
        type: 'AnimationControls',
        description:
          'Await it for the end (never for an endless loop), or steer it: `pause()`, `play()`, `reverse()`, `finish()`, `stop()`, and `time` (ms) and `speed` to read or set. A sequence is steered as one.',
      },
      {
        name: 'scope',
        type: 'ShallowRef<Element | null>',
        description: '`useAnimate` only: the scope element, the one you passed or one to bind.',
      },
      {
        name: 'animate',
        type: 'typeof animate',
        description: '`useAnimate` only: `animate`, scoped to the element and stopped on unmount.',
      },
    ],
  },
  useScrollProgress: {
    description:
      "Scroll progress as a ref from 0 to 1: the page's, from top to bottom, or an element's way through the screen (or a scrolling container). Pass it to `v-animate`'s `progress` as a getter, `progress: () => scroll.value`, and keyframes follow the scroll without re-rendering the component. It measures on the next frame after a scroll or resize, and stops when its scope ends.",
    installNames: ['useScrollProgress'],
    hasLiveDemo: true,
    params: [
      {
        name: 'target',
        type: 'MaybeRefOrGetter<Element | null | undefined>',
        description:
          "The element whose way through the screen to track. Leave it out for the page's scroll from top to bottom.",
      },
      {
        name: 'options.container',
        type: 'MaybeRefOrGetter<Element | null | undefined>',
        description: 'A scrolling element to measure in, instead of the page.',
      },
      {
        name: 'options.axis',
        type: "'x' | 'y'",
        description: "Which way it scrolls. Default `'y'`.",
      },
      {
        name: 'options.offset',
        type: '[string, string]',
        description:
          "Where it starts and ends, each a `'<target edge> <container edge>'` pair: `start`, `center`, `end`, a share such as `0.25`, px or %. `'start end'` is the target's start meeting the container's end. Default `['start end', 'end start']`: from entering to having left.",
      },
    ],
    returns: [
      {
        name: 'progress',
        type: 'Readonly<Ref<number>>',
        description: 'From 0 to 1, clamped. `0` on the server.',
      },
    ],
  },
  useScrollLength: {
    description:
      'How far the page, or a scrolling container, can scroll, in px, as a ref. It follows the content growing or shrinking, as rows loading in, and the window resizing. Pair it with `useScrollProgress` to turn progress into a distance: `progress.value * length.value`.',
    installNames: ['useScrollLength'],
    hasLiveDemo: true,
    params: [
      {
        name: 'container',
        type: 'MaybeRefOrGetter<Element | null | undefined>',
        description: 'A scrolling element. Leave it out for the page.',
      },
      {
        name: 'options.axis',
        type: "'x' | 'y'",
        description: "Which way it scrolls. Default `'y'`.",
      },
    ],
    returns: [
      {
        name: 'length',
        type: 'Readonly<Ref<number>>',
        description:
          'The scrollable distance in px: the content past what shows. `0` on the server.',
      },
    ],
  },
  useScrollVelocity: {
    description:
      'How fast the page, or a scrolling container, scrolls, in px per second, as a ref. Positive toward the end, negative back, and it settles to `0` once the scroll stops. Use it to let something keep pace with the reader: a reveal that skips its stagger on a fast scroll, or a header that hides only on a quick flick down.',
    installNames: ['useScrollVelocity'],
    hasLiveDemo: true,
    params: [
      {
        name: 'container',
        type: 'MaybeRefOrGetter<Element | null | undefined>',
        description: 'A scrolling element. Leave it out for the page.',
      },
      {
        name: 'options.axis',
        type: "'x' | 'y'",
        description: "Which way it scrolls. Default `'y'`.",
      },
    ],
    returns: [
      {
        name: 'velocity',
        type: 'Readonly<Ref<number>>',
        description: 'Scroll speed in px/s, signed. `0` when still and on the server.',
      },
    ],
  },
  useWheel: {
    description:
      'Moves a position along a list of items. You drag it, throw it, scroll it or step it with the keys, and it rests on one item. It draws nothing. Each item near the resting spot gets `--ui-wheel-offset` (in items) and `--ui-wheel-distance` (in px). Place items with those variables, and style them with `v-animate` and `progressOf`. A picker binds `attrs`, which carries its spinbutton role and values. A carousel takes `aria-roledescription="carousel"` and Previous and Next buttons instead. For a plain list of cards, CSS scroll snap is simpler.',
    installNames: ['useWheel'],
    hasLiveDemo: true,
    exampleCode: `<script setup lang="ts">
import { shallowRef, useTemplateRef } from 'vue'
import { Button, useWheel } from 'vael-ui'
import { vAnimate } from 'vael-ui/motion'

const places = ['Mountains', 'Lakes', 'Forest', 'Desert', 'Coast']
const index = shallowRef(0)
const wheel = useWheel(index, {
  el: useTemplateRef('el'),
  count: places.length,
  size: 170,
  orientation: 'horizontal',
  loop: true,
})
// One look per place, from three to the left (progress 0) to three to the right (1).
const look = { scale: [0.7, 0.8, 0.9, 1, 0.9, 0.8, 0.7], opacity: [0, 0.4, 0.8, 1, 0.8, 0.4, 0] }
</script>

<template>
  <div
    ref="el"
    class="carousel"
    tabindex="0"
    aria-roledescription="carousel"
    aria-label="Places"
    @keydown="wheel.onKeydown"
  >
    <div
      v-for="(place, i) in places"
      :key="place"
      v-animate="{ animate: look, progress: () => wheel.progressOf(i) }"
      class="slide"
      role="group"
      aria-roledescription="slide"
      :aria-label="\`\${i + 1} of \${places.length}\`"
    >
      {{ place }}
    </div>
  </div>
  <Button @click="wheel.step(-1)">Previous</Button>
  <Button @click="wheel.step(1)">Next</Button>
</template>

<style scoped>
.carousel { position: relative; block-size: 10rem; overflow: hidden; }
/* The wheel writes each item's distance from the resting spot. */
.slide { position: absolute; inset-inline-start: calc(50% - 85px); inline-size: 170px; translate: var(--ui-wheel-distance, 200vw) 0; }
</style>`,
    params: [
      {
        name: 'model',
        type: 'Ref<number>',
        description:
          'The index of the item it rests on. It changes when an item is chosen, and setting it moves the wheel.',
      },
      {
        name: 'options.el',
        type: 'Ref<HTMLElement | null>',
        description:
          'The element you drag, scroll and focus. Its children are the items, in order.',
      },
      { name: 'options.count', type: 'MaybeRefOrGetter<number>', description: 'How many items.' },
      {
        name: 'options.size',
        type: "MaybeRefOrGetter<number | 'auto'>",
        description:
          "Item length along the axis, in px. Default `36`. `'auto'` matches the length of `el`.",
      },
      {
        name: 'options.orientation',
        type: "MaybeRefOrGetter<'vertical' | 'horizontal'>",
        description: "`'vertical'` (default) or `'horizontal'`. Horizontal reverses right to left.",
      },
      {
        name: 'options.loop',
        type: 'MaybeRefOrGetter<boolean>',
        description: 'Wraps from the last item to the first.',
      },
      {
        name: 'options.disabled',
        type: 'MaybeRefOrGetter<boolean>',
        description: 'Ignores the pointer, the mouse wheel and the keys.',
      },
      {
        name: 'options.spring',
        type: 'MaybeRefOrGetter<Spring | SpringName>',
        description:
          "The spring it settles on: a name or `{ damping, response }`. Default: the ConfigProvider's `spring`, else the default every component uses.",
      },
      {
        name: 'options.valueText',
        type: '(index: number) => string',
        description:
          "What a screen reader says for a picker's row: the `aria-valuetext` in `attrs`, from its index.",
      },
      {
        name: 'options.onTick',
        type: '(index: number) => void',
        description:
          'Runs for each item that passes the resting spot, and once for the item it lands on. Pass `useHaptic().selection` for a click per item.',
      },
      {
        name: 'options.onSettle',
        type: '(index: number) => void',
        description: 'Runs when it comes to rest.',
      },
      {
        name: 'options.sizes',
        type: 'MaybeRefOrGetter<number[]>',
        description: 'Item lengths by index, when they differ.',
      },
      {
        name: 'options.gap',
        type: 'MaybeRefOrGetter<number>',
        description: 'Space between items, in px. Default `0`.',
      },
      {
        name: 'options.align',
        type: "MaybeRefOrGetter<'start' | 'center' | 'end'>",
        description: "Where an item rests in `el`: `'start'`, `'center'` (default) or `'end'`.",
      },
      {
        name: 'options.dragFree',
        type: 'MaybeRefOrGetter<boolean>',
        description: 'Rests where a throw ends instead of on an item.',
      },
      {
        name: 'options.slidesToScroll',
        type: 'MaybeRefOrGetter<number>',
        description: 'Items per step. `2` moves two at a time. Default `1`.',
      },
      {
        name: 'options.containScroll',
        type: 'MaybeRefOrGetter<boolean>',
        description: 'Stops with the last item flush against the end of `el`.',
      },
    ],
    returns: [
      {
        name: 'position',
        type: 'Ref<number>',
        description: 'Where it is now, in items. 2.5 is halfway from item 2 to item 3.',
      },
      {
        name: 'index',
        type: 'ComputedRef<number>',
        description: 'The item it rests on, or is heading for.',
      },
      {
        name: 'isDragging',
        type: 'Ref<boolean>',
        description: 'Whether a pointer is dragging it.',
      },
      {
        name: 'goTo(i, { animate? })',
        type: '(i: number, options?: { animate?: boolean }) => void',
        description: 'Moves to item `i`. A loop takes the short way. `animate: false` jumps.',
      },
      {
        name: 'step(n)',
        type: '(n: number) => void',
        description:
          'Moves `n` steps forward, or back when negative. Use it for Previous and Next buttons.',
      },
      {
        name: 'progressOf(i, reach?)',
        type: '(i: number, reach?: number) => number',
        description:
          'Place of item `i` among the `reach` items either side of the resting spot (default 3), from 0 to 1. Pass it to `v-animate` as `progress`.',
      },
      {
        name: 'onKeydown',
        type: '(event: KeyboardEvent) => void',
        description:
          'The arrow keys along the axis, Home, End, Page Up and Page Down. Bind it to `@keydown` on `el`.',
      },
    ],
  },
  usePanZoom: {
    description:
      'Pans, pinches and zooms content inside a box: an image, a map, a diagram. It moves the content with its own `translate` and `scale`, from its top left corner. One finger or the mouse pans, two fingers pinch, and a double tap zooms in and back out. Hold ctrl (or cmd) and scroll to zoom around the cursor; in Safari, a trackpad pinch does the same. A plain scroll scrolls the page, or pans the content with `wheelPan`, as on a canvas. With `onKeydown` bound, `+`, `-`, `0` and the arrow keys zoom, reset and pan. `x`, `y` and `scale` are live, for `v-animate` getters. Content stays inside the box, gives a little at the edges, and keeps coasting after a flick. It sets `touch-action: none` on the box, so the page does not scroll there on touch.',
    installNames: ['usePanZoom'],
    hasLiveDemo: true,
    exampleCode: `<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { Button, usePanZoom } from 'vael-ui'

const pz = usePanZoom({ el: useTemplateRef('box'), maxScale: 6 })
</script>

<template>
  <div ref="box" class="viewer" tabindex="0" role="group" aria-label="Floor plan, zoomable" @keydown="pz.onKeydown">
    <img src="/plan.svg" alt="A floor plan" />
  </div>
  <Button aria-label="Zoom out" @click="pz.zoomBy(1 / 1.5)">−</Button>
  <output>{{ Math.round(pz.scale.value * 100) }}%</output>
  <Button aria-label="Zoom in" @click="pz.zoomBy(1.5)">+</Button>
  <Button :disabled="!pz.isZoomed.value" @click="pz.reset()">Reset</Button>
</template>

<style scoped>
.viewer { overflow: hidden; block-size: 20rem; }
</style>`,
    params: [
      {
        name: 'options.el',
        type: 'Ref<HTMLElement | null>',
        description:
          'The box you pan and zoom in. It receives the pointer, the wheel and the focus.',
      },
      {
        name: 'options.content',
        type: 'Ref<HTMLElement | null>',
        description: 'The element that moves. Default: the first child of `el`.',
      },
      {
        name: 'options.minScale',
        type: 'MaybeRefOrGetter<number>',
        description: 'The smallest scale. Default `1`, the content at its own size.',
      },
      {
        name: 'options.maxScale',
        type: 'MaybeRefOrGetter<number>',
        description: 'The largest scale. Default `4`.',
      },
      {
        name: 'options.doubleTapScale',
        type: 'MaybeRefOrGetter<number>',
        description: 'The scale a double tap zooms to. Default `2`.',
      },
      {
        name: 'options.disabled',
        type: 'MaybeRefOrGetter<boolean>',
        description: 'Ignores the pointer, the wheel and the keys.',
      },
      {
        name: 'options.wheelPan',
        type: 'MaybeRefOrGetter<boolean>',
        description:
          'A plain scroll, from a wheel or two fingers on a trackpad, pans the content instead of the page. Ctrl and the wheel still zoom. Default `false`.',
      },
      {
        name: 'options.spring',
        type: 'MaybeRefOrGetter<Spring | SpringName>',
        description:
          "The spring it settles on: a name or `{ damping, response }`. Default: the ConfigProvider's `spring`, else the default every component uses.",
      },
    ],
    returns: [
      {
        name: 'x, y',
        type: 'Ref<number>',
        description: 'Where the top left of the content is, in px from where it sits at rest.',
      },
      {
        name: 'scale',
        type: 'Ref<number>',
        description: 'How big the content is. `1` is its own size.',
      },
      {
        name: 'isDragging',
        type: 'Ref<boolean>',
        description: 'Whether a pointer is panning or pinching.',
      },
      {
        name: 'isZoomed',
        type: 'ComputedRef<boolean>',
        description: 'Whether it is zoomed in past `minScale`.',
      },
      {
        name: 'zoomTo(scale, { at?, animate? })',
        type: '(scale: number, options?) => void',
        description:
          'Zooms to `scale` around `at`, a point in px inside `el`. Default: its centre.',
      },
      {
        name: 'zoomBy(factor, { at?, animate? })',
        type: '(factor: number, options?) => void',
        description: 'Zooms by a factor from where it is: `1.5` in, `1 / 1.5` out.',
      },
      {
        name: 'zoomToElement(target, { scale?, animate? })',
        type: '(target: Element, options?) => void',
        description:
          'Brings an element inside the content to the middle of the box, at `scale`. Default: the scale that fits it, with room around it.',
      },
      {
        name: 'panBy({ x, y }, { animate? })',
        type: '(by: { x, y }, options?) => void',
        description: 'Moves by `by` px, kept inside the content.',
      },
      {
        name: 'reset({ animate? })',
        type: '(options?) => void',
        description: 'Back to `minScale`, centred.',
      },
      {
        name: 'onKeydown',
        type: '(event: KeyboardEvent) => void',
        description: '`+`, `-`, `0` and the arrow keys. Bind it to `@keydown` on `el`.',
      },
    ],
  },
  useDragSelect: {
    description:
      "Drag across empty space in a box and everything the band touches is selected. The box's children are the items, by their position among them, so a `v-for` list needs no selectors or attributes. When the items sit deeper, such as cards in a board's columns, pass `items` a CSS selector. Shift adds to the selection, ctrl or cmd toggles, a click on empty space clears it, and Escape during a drag puts it back. Near an edge of whatever scrolls, a column inside the box included, it scrolls and the band grows with it. What scrolls out of view under the band stays selected. In a virtual list, pass `getKey` so rows are selected by id. A press on a control inside, such as a button, a link or a field, is the control's own. Anything else that should not start a band takes `@pointerdown.stop`. A mouse or a pen draws the band at once. A touch has to press and hold first, then drag, so a swipe still scrolls; where you set `touch-action: none`, such as on the boxes of a list of checkboxes, it starts at once. It is pointer only, so pair it with checkboxes or keys for everyone else.",
    installNames: ['useDragSelect'],
    hasLiveDemo: true,
    params: [
      {
        name: 'options.el',
        type: 'Ref<HTMLElement | null>',
        description:
          "The box you drag in. Its children are the items; a child with `pointer-events: none`, such as the band, isn't one.",
      },
      {
        name: 'options.disabled',
        type: 'MaybeRefOrGetter<boolean>',
        description: 'Ignores the pointer.',
      },
      {
        name: 'options.items',
        type: 'MaybeRefOrGetter<string>',
        description:
          "A CSS selector for the items at any depth in the box, for example the cards in a board's columns. A drag that starts on an item is that item's own, unless the items are options of a list that takes several (`role=\"option\"` in `aria-multiselectable=\"true\"`) and don't drag: then a band starts anywhere, and a plain click stays the list's. Items that are checkboxes, such as a `Checkbox` per row, work the same way: a drag from one that's off ticks the rest, and from one that's on unticks them. An item the band never reached in a column that scrolls isn't selected. Default: the box's children.",
      },
      {
        name: 'options.getKey',
        type: '(el: Element, index: number) => K',
        description:
          "What identifies an item, read from its element: `(el) => Number(el.dataset.id)`. `selected` then holds these, typed as you return them. A virtual list needs it, because a row's position changes as rows are drawn and removed, and a row no longer drawn stays selected while the band covers where it was. A jump past rows that were never drawn, such as Page Down during a drag, can't select them. Default: the item's position.",
      },
      {
        name: 'options.selected',
        type: 'Ref<K[]>',
        description:
          'Your own ref to keep the selection in, when it lives outside, such as one checkboxes also write. Default: a new one.',
      },
      {
        name: 'options.spring',
        type: 'MaybeRefOrGetter<boolean | Spring | SpringName>',
        description:
          "`true` lets the band's moving corner trail the pointer on a spring, so it stretches and catches up: the ConfigProvider's `spring`, else the default every component uses. A name or `{ damping, response }` sets your own, and a bouncy one overshoots a little. What is selected follows the band you see. Default: the corner stays under the pointer. Reduced motion and `motion: false` keep it there.",
      },
    ],
    returns: [
      {
        name: 'x, y, width, height',
        type: 'Ref<number>',
        description:
          'The band, in px from the top left of the box, live. Draw it inside the box with `position: absolute` and `pointer-events: none`, and link its look to these with `v-animate` live values. Give `x` as text, `` x: () => `${x.value}px` ``: a plain number is mirrored in a right-to-left page.',
      },
      {
        name: 'stretch',
        type: 'Ref<{ x: number; y: number }>',
        description:
          "How far the band's moving corner is behind the pointer along each axis, in px: its tension, negative when it overshoots. Bow the band's sides in by it, as a stretched rubber band pinches. Zero without a `spring`.",
      },
      {
        name: 'isDragging',
        type: 'Ref<boolean>',
        description:
          'Whether a band is showing: from the first move until it has caught up after you let go.',
      },
      {
        name: 'selected',
        type: 'Ref<K[]>',
        description:
          "The selected items, by position among the box's children, or among the `items` matches in document order. With `getKey`, by their keys. Set it to select from code.",
      },
      {
        name: 'clear()',
        type: '() => void',
        description: 'Selects nothing.',
      },
    ],
  },
  useDragToggle: {
    description:
      "Press a toggle and drag across the others, and each takes the state the first is switching to. Going back puts back the ones you left behind, as in a mail list. It's the same drag Checkbox and Switch do for boxes that share a `name`, for toggles of your own: chips, the hours of a day, a column of days. Your toggles keep their own click and keys, so make them buttons with `v-model:pressed` or checkboxes, and pass `selected` the keys of the ones that are on. The drag writes `selected`, and the click that ends it doesn't toggle again. A mouse or a pen drags, and a swipe on a touch screen still scrolls. For a band across a grid, use `useDragSelect`.",
    installNames: ['useDragToggle'],
    hasLiveDemo: true,
    params: [
      {
        name: 'options.el',
        type: 'Ref<HTMLElement | null>',
        description: 'The box the toggles are in.',
      },
      {
        name: 'options.items',
        type: 'MaybeRefOrGetter<string>',
        description:
          'A CSS selector for the toggles at any depth in the box, in the order a drag fills them. One that\'s `disabled` or `aria-disabled="true"` is skipped. Default: the box\'s children.',
      },
      {
        name: 'options.getKey',
        type: '(el: Element, index: number) => K',
        description:
          'What identifies a toggle, read from its element: `(el) => Number(el.dataset.hour)`. `selected` then holds these. Default: its position.',
      },
      {
        name: 'options.selected',
        type: 'Ref<K[]>',
        description:
          "The keys of the toggles that are on. It's yours: their own clicks write it too.",
      },
      {
        name: 'options.disabled',
        type: 'MaybeRefOrGetter<boolean>',
        description: 'Ignores the pointer.',
      },
    ],
    returns: [
      {
        name: 'isDragging',
        type: 'Ref<boolean>',
        description: 'Whether a drag is under way, from the moment it reaches a second toggle.',
      },
    ],
  },
  useDrag: {
    description:
      'Drags an element and decides where it goes when you let go. It follows the pointer with its own `translate`. `onRelease` receives its offset, its speed and where the throw would land. It returns where the element goes, or nothing to send it home. The element moves on a spring that keeps the throw speed, and Escape puts it back. A drag has no keyboard form, so add a button that calls `throwTo`.',
    hint: [
      '`useDrag`: use it to move one element freely and decide where it lands when you let go.',
      '`v-draggable` or `useSortable`: use them to reorder the children of a container.',
    ],
    installNames: ['useDrag'],
    hasLiveDemo: true,
    exampleCode: `<script setup lang="ts">
import { shallowRef, useTemplateRef } from 'vue'
import { useDrag } from 'vael-ui'
import { mapRange, vAnimate } from 'vael-ui/motion'

const shown = shallowRef(true)
const notice = useTemplateRef<HTMLElement>('notice')
const width = () => notice.value?.offsetWidth ?? 300
// Which way it was thrown, read by its exit as it leaves.
let gone = 1

const drag = useDrag({
  el: notice,
  axis: 'x',
  // Decide from where the throw would land: past a third of its width, it goes.
  onRelease({ projected }) {
    if (Math.abs(projected.x) < width() / 3) return null
    gone = Math.sign(projected.x)
    shown.value = false
  },
})
</script>

<template>
  <!-- The exit's x on a spring carries on at the speed it was thrown. -->
  <div
    v-if="shown"
    ref="notice"
    v-animate="{
      animate: { opacity: () => mapRange(Math.abs(drag.x.value), [0, width()], [1, 0.2]) },
      exit: () => ({ x: { value: \`\${gone * width() * 1.2}px\`, spring: 'smooth' }, opacity: 0 }),
    }"
  >
    Your export is ready
  </div>
</template>`,
    params: [
      {
        name: 'options.el',
        type: 'Ref<HTMLElement | null>',
        description:
          'The element you drag. It moves by its own `translate`, so nothing else is restyled.',
      },
      {
        name: 'options.handle',
        type: 'string',
        description:
          "A CSS selector for the grab area inside `el`, such as a dialog's header: only a press there drags. Give that area `touch-action: none`. Default: all of `el`.",
      },
      {
        name: 'options.axis',
        type: "MaybeRefOrGetter<'x' | 'y' | 'both'>",
        description:
          "`'x'`, `'y'` or `'both'` (default). With one axis, a drag across it stays the page's.",
      },
      {
        name: 'options.spring',
        type: 'MaybeRefOrGetter<Spring | SpringName>',
        description:
          "The spring it settles on: a name or `{ damping, response }`. Default: the ConfigProvider's `spring`, else the default every component uses.",
      },
      {
        name: 'options.disabled',
        type: 'MaybeRefOrGetter<boolean>',
        description: 'Ignores the pointer, for a drag that applies only some of the time.',
      },
      {
        name: 'options.bounds',
        type: 'MaybeRefOrGetter<{ x?: [number, number]; y?: [number, number] }>',
        description:
          'How far it goes, in px from home: `{ x: [0, 240] }`. A pull past an end gives less and less, and it never rests outside. `{ x: [0, Infinity] }` lets it go one way only. Pass a getter for a size that changes.',
      },
      {
        name: 'options.onRelease',
        type: '(release) => { x, y } | null',
        description:
          'Runs on release with `offset`, `velocity` (px/s) and `projected`, where the throw would land. Return where it goes in px, or `null` for home.',
      },
      {
        name: 'options.onRest',
        type: '(offset: { x, y }) => void',
        description: 'Runs when it comes to rest. Remove a thrown card here.',
      },
    ],
    returns: [
      {
        name: 'x, y',
        type: 'Ref<number>',
        description:
          'Distance from home, in px. Read them in a `v-animate` getter to follow them without re-rendering.',
      },
      {
        name: 'isDragging',
        type: 'Ref<boolean>',
        description: 'Whether a pointer is dragging it.',
      },
      {
        name: 'throwTo(to, { velocity? })',
        type: '(to: { x, y }, options?) => void',
        description:
          'Sends it to `to` on a spring, as if thrown. Use it for a button that does the swipe.',
      },
      {
        name: 'reset({ animate? })',
        type: '(options?: { animate?: boolean }) => void',
        description: 'Sends it home. `animate: false` jumps.',
      },
    ],
  },
  settled: {
    description:
      'Resolves once nothing vael-ui started is still animating, for tests: open something, `await settled()`, then assert. Pass an element to wait only for what animates on it and inside it, such as a field\'s invalid shake: `await settled(field.value?.el)`. With nothing playing (reduced motion, `motion="false"`, or no element) it resolves at once, and it never waits for an endless loop. In app code, put a callback on what animates instead, such as `onAfterEnter` or `onAfterLeave`.',
    installNames: ['settled'],
    exampleCode: `import { settled } from 'vael-ui/motion'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import App from './App.vue'

test('the dialog opens', async () => {
  const screen = await render(App)
  await screen.getByRole('button', { name: 'Open' }).click()
  await settled()
  await expect.element(screen.getByRole('dialog')).toBeVisible()
})`,
    params: [
      {
        name: 'scope',
        type: 'Element | null',
        description:
          'Waits only for what animates on this element and inside it. Leave it out to wait for everything vael-ui started.',
      },
    ],
    returns: [
      {
        name: 'promise',
        type: 'Promise<void>',
        description: 'Resolves once those animations have finished.',
      },
    ],
  },
  useTween: {
    description:
      'A number that eases to each new value of its source, from wherever it is: a cart total, a percentage, a value you draw yourself. Change the source mid-way and it turns toward the new value from where it shows, with no jump. It rides the app\'s spring unless you give it your own `spring`, or a `duration` and `easing`, as everywhere else in vael-ui. With `motion="false"` on a ConfigProvider around it, or under reduced motion, it jumps. For a value that should keep its speed through a change, such as one following a drag, use `useSpringValue`.',
    installNames: ['useTween'],
    exampleCode: `import { shallowRef } from 'vue'
import { useTween } from 'vael-ui/motion'

const total = shallowRef(0)
// Eases to each new total from wherever it is.
const shown = useTween(total, { duration: 600, easing: 'out' })`,
    params: [
      {
        name: 'source',
        type: 'MaybeRefOrGetter<number>',
        description:
          'The value to follow: a ref, a getter such as `() => props.total`, or a number.',
      },
      {
        name: 'options',
        type: 'MaybeRefOrGetter<TweenOptions>',
        description:
          "Its timing: `spring` (a name or `{ damping, response }`), or `duration` in ms and `easing` (a token such as `'out'`, or any CSS easing), and `delay` in seconds. Unset, the app's spring.",
      },
    ],
    returns: [
      {
        name: 'value',
        type: 'Readonly<ShallowRef<number>>',
        description:
          'The number as it eases, every frame. Bind it in a template or read it in a computed.',
      },
    ],
  },
  useSpringValue: {
    description:
      "vael-ui's spring engine: the physics behind Sortable, Tree and DataTable reordering, and every sliding indicator set to a spring. A spring has no duration. You give it a target, and it moves there from where it is, at the speed it already has. So every animation is interruptible: call `set()` mid-flight and the value turns toward the new target with no jump. One shared `requestAnimationFrame` loop runs every moving spring and stops once they all rest.",
    hint: [
      '`useSpringValue`: use it when the template reads the value. It returns a ref.',
      '`createSpring`: use it when the value writes straight to an element, as in a gesture. It calls `onFrame` each frame, so nothing re-renders.',
    ],
    installNames: ['useSpringValue', 'createSpring'],
    hasLiveDemo: true,
    params: [
      {
        name: 'initial',
        type: 'number',
        description: 'The starting value. The spring rests there until you call `set()`.',
      },
      {
        name: 'options.damping',
        type: 'number',
        description:
          'How much the spring resists bouncing. Default `1`: the value reaches the target with no overshoot. Below `1` it overshoots and oscillates, more the lower you go. Above `1` it creeps in more slowly. Save overshoot for motion you threw, such as a flick release, not for something that only appeared.',
      },
      {
        name: 'options.response',
        type: 'number',
        description:
          'How quickly the spring converges, in seconds. Default `0.35`. It is the period of the undamped oscillation, not how long the spring runs: the real settle time comes from the distance, the speed and the damping. Lower is snappier.',
      },
      {
        name: 'options.epsilon',
        type: 'number',
        description:
          'When the spring stops. Once the distance to the target and the speed per second are both below it, the spring snaps to the target. Default `0.05`, which suits px. Lower it for a value on a 0 to 1 scale, such as opacity, where 0.05 is a visible step.',
      },
      {
        name: 'onFrame',
        type: '(value: number) => void',
        description:
          'Receives the new value on every frame, on `jump()`, and on a `set()` that is already at rest on the target. Write the value straight to a style here. `createSpring` only.',
      },
    ],
    returns: [
      {
        name: 'value',
        type: 'Ref<number>',
        description:
          'The live value, updated every frame. Read it, and move it with `set()` and `jump()` instead of assigning to it. `useSpringValue` only.',
      },
      {
        name: 'set(target, { velocity?, damping?, response? })',
        type: '(target: number, options?: { velocity?: number; damping?: number; response?: number }) => void',
        description:
          'Sets a new target, starting from the current value and velocity, so an interrupted spring turns smoothly. Pass `velocity`, in units per second, to continue a gesture: the animation starts at the speed the drag ended with, so there is no seam. `damping` and `response` replace the spring’s own for this move only, so a throw can have give while a tap settles with none.',
      },
      {
        name: 'jump(value)',
        type: '(value: number) => void',
        description:
          'Moves to `value` at once, with zero velocity. Use it for the first placement and while a drag follows the pointer. `useSpringValue` does this for you on `set()` under reduced motion or `motion: false`; with `createSpring`, check yourself.',
      },
      {
        name: 'stop()',
        type: '() => void',
        description: 'Stops the spring where it is now. The current value becomes the target.',
      },
      {
        name: 'createSpring(initial, options?, onFrame?)',
        type: 'SpringHandle',
        description:
          'Creates the same spring without a ref. Besides `set`, `jump` and `stop`, the handle has read-only `value`, `velocity`, `target` and `isAnimating`, and `destroy()`, which takes it off the frame loop. Call `destroy()` when you unmount; `useSpringValue` does that for you when its scope ends. Its options are the defaults every `set()` starts from; `set()` can override `damping` and `response` for one move.',
      },
    ],
  },

  useTabIndicator: {
    description:
      "The sliding indicator behind Tabs, SelectButton, Pagination and MenuList, and behind the active option in Select, Combobox and CommandPalette. It measures the active element inside a list and returns a style that places an indicator element on it. When the active element changes, the indicator glides there. `useHoverIndicator` builds the hover highlight on the same measurement. Use it for your own segmented control, nav or list: put the indicator element inside the list, give the list `position: relative`, and bind the `style`. It measures again when the list resizes, when web fonts load, and when an ancestor finishes a CSS transition, such as a dialog scaling in. It also undoes an ancestor's scale, so the px values match the layout.",
    hasLiveDemo: true,
    params: [
      {
        name: 'active',
        type: 'WatchSource<unknown>',
        description:
          'Moves the indicator when it changes, such as the selected value. It measures after each change, once the DOM shows it. For a list that also filters, pass a getter of both: `() => [activeIndex.value, items.value]`.',
      },
      {
        name: 'listEl',
        type: 'Ref<HTMLElement | null>',
        description:
          "The list. The indicator element goes inside it, and it is the indicator's containing block. A ResizeObserver on it measures again when its size changes.",
      },
      {
        name: 'orientation',
        type: "MaybeRefOrGetter<'horizontal' | 'vertical'>",
        description:
          "The axis it moves along. Default `'horizontal'`, which sets the inline position and size. `'vertical'` sets the block position and size.",
      },
      {
        name: 'selector',
        type: 'MaybeRefOrGetter<string>',
        description:
          'Finds the active element: the first match inside `listEl`. Default `\'[role="tab"][aria-selected="true"]\'`. SelectButton uses `\'[data-checked]\'`, and Pagination uses `\'[aria-current="page"]\'`. With no match, the style sets `opacity: 0`.',
      },
      {
        name: 'sizing',
        type: "MaybeRefOrGetter<'bounds' | 'transform'>",
        description:
          "How it sizes the indicator. Default `'bounds'`: real position and size in px, so a border radius stays true at any size. `'transform'` uses `translate` and `scale` on a 1 px baseline instead. It's cheaper, but a radius on the scaled axis flattens, and it can look misaligned at fractional pixel ratios. Use it only for an indicator with square ends, such as an underline. `scroller`, `matchCross`, `maxGlide` and a spring need `'bounds'`.",
      },
      {
        name: 'scroller',
        type: 'boolean',
        description:
          'Set it when `listEl` scrolls and the indicator sits inside its scrolled content. Positions then include the scroll offset, so the indicator scrolls with the rows.',
      },
      {
        name: 'matchCross',
        type: 'boolean',
        description:
          "Also sets the cross axis from the active element: top and height in a horizontal list, start and width in a vertical one. Use it when rows are inset by the list's padding. Without it, your CSS sets the cross axis.",
      },
      {
        name: 'maxGlide',
        type: 'MaybeRefOrGetter<number | undefined>',
        description:
          "Makes long moves jump: a move longer than this many of the active element's own lengths jumps instead of gliding. That suits typeahead, Home and End, and a filtered list. With it set, a list that loses its match shows the next one in place instead of sliding in. Unset, every move glides.",
      },
      {
        name: 'motion',
        type: 'MaybeRefOrGetter<boolean | undefined>',
        description:
          '`false` moves the indicator at once on every change, so you can animate it yourself. Unset, it moves the way `indicator` says.',
      },
      {
        name: 'indicator',
        type: "MaybeRefOrGetter<'glide' | 'instant' | { damping?: number; response?: number } | undefined>",
        description:
          "How it moves: `'glide'` (a CSS transition), `'instant'`, or a spring (see `useSpringValue`). Unset, it follows the nearest ConfigProvider's `indicator`, else `'glide'`. A spring needs `indicatorEl`. It jumps instead of springing on its first appearance, past `maxGlide`, and under reduced motion.",
      },
      {
        name: 'indicatorEl',
        type: 'Ref<HTMLElement | null>',
        description:
          'The indicator element. A spring writes position and size straight to its inline style each frame, with no re-render.',
      },
      {
        name: 'position',
        type: "'inset' | 'translate'",
        description:
          "How it places the indicator. Default `'inset'`. `'translate'` moves it with `translate` from the list's top-left corner, which the compositor animates without layout; its CSS must set `top: 0; left: 0` and transition `translate`. `'bounds'` sizing only.",
      },
      {
        name: 'stretch',
        type: 'MaybeRefOrGetter<boolean | { trail?, delay? } | undefined>',
        description:
          "Moves the two edges on their own springs, so the indicator stretches as it travels: the edge facing the move leads and the other trails. `trail` is the trailing edge's spring, and `delay` the seconds it waits (default `0.05`). It moves on a spring even when `indicator` is `'glide'`. `'inset'` position only.",
      },
      {
        name: 'squash',
        type: 'MaybeRefOrGetter<number | undefined>',
        description:
          'Flattens the indicator at the start of each move to this cross-axis scale, such as `0.82`, then springs it back to 1. Needs `indicatorEl`.',
      },
    ],
    returns: [
      {
        name: 'style',
        type: 'Ref<Record<string, string | undefined>>',
        description:
          "The position and size in px, to bind on the indicator element, with `opacity: 0` while nothing matches. On first paint, on first appearance and past `maxGlide`, it sets the position and size durations to `0ms`, so the indicator doesn't grow in from the edge. Those overrides go slot by slot, so list your transition as position, size, then opacity, the order the `ui-indicator` classes use. With a spring, it holds only `transition-property: opacity`.",
      },
      {
        name: 'update',
        type: '() => void',
        description: 'Measures again before the next paint. Several calls in a row measure once.',
      },
      {
        name: 'placed',
        type: 'Readonly<Ref<boolean>>',
        description:
          'Becomes `true` once the indicator has been placed. Until then, as in server-rendered HTML, style the selected item to show the same look itself.',
      },
      {
        name: 'follow',
        type: '(at: { from: number; size: number } | null) => void',
        description:
          "Holds the indicator where a drag puts it, for a thumb you slide between items, as SelectButton does. `from` and `size` are viewport px along the list's axis, such as the pointer's `clientX` minus half the indicator's width. While it's held, a resize or a selection change waits. Pass `null` to let go: the indicator glides or springs from where it is to the selection, so set the selection first. Works with `'bounds'` sizing and `'inset'` position, the defaults, and does nothing otherwise.",
      },
    ],
  },

  useScrollLock: {
    description:
      "Locks scrolling on an element, `document.body` by default. Dialog, Drawer, BottomSheet and Tour use it while they are open. It sets `overflow: hidden` and `overscroll-behavior: contain`. It also pads the element's inline end by the scrollbar's width, so the layout doesn't shift when the scrollbar goes. It sets that width as `--ui-scrollbar-width` too, on `<html>` for a body lock, so a fixed header can add the same padding. Locks are counted per element: when two dialogs lock the body, it stays locked until both release. On release, the inline styles from before the lock come back, unless something else changed them in the meantime. On iOS, a body lock also blocks touch scrolling, except inside a scrollable region within the body.",
    hasLiveDemo: true,
    params: [
      {
        name: 'target',
        type: 'MaybeRefOrGetter<HTMLElement | null>',
        description:
          'The element to lock. Default `document.body`. When it changes while locked, the lock moves to the new element; `null` releases it.',
      },
      {
        name: 'initial',
        type: 'boolean',
        description: 'Locks at once when `true`. Default `false`.',
      },
    ],
    returns: [
      {
        name: 'locked',
        type: 'WritableComputedRef<boolean>',
        description:
          'Locks while `true`. The composable returns this ref itself: `const locked = useScrollLock()`. The lock also releases when the calling scope ends, such as on unmount.',
      },
    ],
  },

  useHoverIndicator: {
    description:
      'The sliding hover highlight behind every vael-ui list: Select, Menu, Tree, DataTable, Tabs, Pagination, Calendar and the rest. It slides one indicator element to the row under a mouse or pen, or to the row with keyboard focus, which always wins. Touch is ignored, as hover styles are. Use it to give your own list the same feel: mark the rows with `itemSelector`, put an element with the `ui-indicator` class inside the list, and bind the `style` it returns. The list needs `position: relative; isolation: isolate`, so the indicator sits behind the rows. Style it with `--ui-indicator-bg`, `--ui-duration-indicator` and `--ui-ease-indicator`, or set `motion: false` and drive it yourself.',
    installNames: ['useHoverIndicator'],
    hasLiveDemo: true,
    params: [
      {
        name: 'listEl',
        type: 'Ref<HTMLElement | null>',
        description: 'The list. The indicator element goes inside it and moves in its coordinates.',
      },
      {
        name: 'itemSelector',
        type: 'string',
        description: 'Matches the rows the indicator moves between. It skips disabled rows.',
      },
      {
        name: 'scope',
        type: 'string',
        description:
          'Keeps nested lists apart: a row counts only when its nearest match for this selector is `listEl` itself, so a submenu or a table in an expanded row keeps its own rows.',
      },
      {
        name: 'orientation',
        type: "MaybeRefOrGetter<'vertical' | 'horizontal'>",
        description:
          "The axis it moves along. Default `'vertical'`. For a row of buttons, use `'horizontal'` with the `ui-indicator--inline` class; for a grid, add `ui-indicator--grid` to glide on both axes.",
      },
      {
        name: 'scroller',
        type: 'boolean',
        description:
          'Set it when `listEl` scrolls, so the indicator scrolls with the rows inside it.',
      },
      {
        name: 'matchCross',
        type: 'boolean',
        description:
          'Also matches each row across the list, for rows inset by its padding. Default `true`.',
      },
      {
        name: 'maxGlide',
        type: 'number',
        description:
          'A keyboard move longer than this many rows, such as typeahead, Home or End, jumps instead of gliding. The pointer always glides. Default `3`.',
      },
      {
        name: 'enabled',
        type: 'MaybeRefOrGetter<boolean>',
        description:
          '`false` hides the indicator and stops tracking, such as while a row is being dragged.',
      },
      {
        name: 'motion',
        type: 'MaybeRefOrGetter<boolean | undefined>',
        description:
          "`false` moves the indicator at once, for an animation of your own. Unset, it follows the nearest ConfigProvider's `motion`.",
      },
      {
        name: 'indicator',
        type: "MaybeRefOrGetter<'glide' | 'instant' | { damping?: number; response?: number } | undefined>",
        description:
          "How it moves: a CSS glide, an instant move, or a spring. Unset, it follows the nearest ConfigProvider's `indicator`, else `'glide'`. See `useTabIndicator`.",
      },
      {
        name: 'indicatorEl',
        type: 'Ref<HTMLElement | null>',
        description:
          'The indicator element. A spring writes to it directly each frame. Without it, a spring falls back to the glide.',
      },
      {
        name: 'group',
        type: 'string',
        description:
          "Passes the highlight between lists with the same `group`, so moving from one into the next glides across instead of fading out and in. MenuList and Tree use `'menu-list'` and `'tree'`.",
      },
    ],
    returns: [
      {
        name: 'style',
        type: 'Ref<Record<string, string | undefined>>',
        description:
          'The position and size in px, to bind on the indicator element, with `opacity: 0` while nothing is hovered or focused. The highlighted row also gets `data-indicated`.',
      },
      {
        name: 'update',
        type: '() => void',
        description: 'Measures again before the next paint, for a layout change it can’t see.',
      },
      {
        name: 'placed',
        type: 'Readonly<Ref<boolean>>',
        description: 'Becomes `true` once the indicator has been placed on a row.',
      },
    ],
  },

  useSortable: {
    description:
      "The drag-to-reorder engine behind `<Sortable>`, nested reordering in `<Tree>` and column reordering in `<DataTable>`, with rows that move on springs. Pointer and keyboard input drive the same grabbed state. Pure, separately tested functions make every ordering and nesting decision. `<Sortable>` is an optional wrapper around it; use the composable when you need markup a component can't give you. To move items between lists, use `useSortableGroup()`, which wraps the same engine.",
    hasLiveDemo: true,
    params: [
      {
        name: 'rows',
        type: 'MaybeRefOrGetter<readonly FlatSortableRow[]>',
        description:
          'The visible rows in visual order, as `{ value, depth, parentValue }`. It is read again each time a row is grabbed.',
      },
      {
        name: 'getElement',
        type: '(value) => HTMLElement | null',
        description:
          'Returns the DOM node for a row. The engine measures and moves that node directly.',
      },
      {
        name: 'onCommit',
        type: '(value, to: DropPosition) => void',
        description: 'Applies the reorder. It fires once, on a committed drop.',
      },
      {
        name: 'axis',
        type: "MaybeRefOrGetter<'y' | 'x'>",
        description:
          "The axis rows reorder along. Default `'y'`. Nesting only works on `'y'`. Rows that wrap onto more lines (a card grid) reorder in reading order, slot by slot.",
      },
      {
        name: 'nested',
        type: 'MaybeRefOrGetter<boolean>',
        description: 'Allows depth changes. `Tree` turns it on; a flat list leaves it off.',
      },
      {
        name: 'dropOnTarget',
        type: 'MaybeRefOrGetter<boolean>',
        description:
          'Drops into a row, as in VS Code: hovering the middle of a row drops the item inside it. Requires `nested`.',
      },
      {
        name: 'reorderSiblings',
        type: 'MaybeRefOrGetter<boolean>',
        description:
          '`false` turns off reordering among current siblings. Only re-parenting is offered, and no indicator shows for a sibling insert. Requires `dropOnTarget`.',
      },
      {
        name: 'nestEdgeFraction',
        type: 'MaybeRefOrGetter<number>',
        description:
          'Sets the share of a target\'s size, at each end, that means "beside it" rather than "into it". Default `0.25`, which leaves a 50% inside zone. Lower it for targets that are hard to hit.',
      },
      {
        name: 'canNestInto',
        type: '(value) => boolean',
        description: 'Says which rows accept children. Without it, every row does.',
      },
      {
        name: 'childCountOf',
        type: '(value) => number',
        description: 'Returns the child count, so an "inside" drop appends to the end.',
      },
      {
        name: 'autoExpandDelay / onAutoExpand',
        type: 'MaybeRefOrGetter<number> / (value) => void',
        description:
          'Hovering a collapsed row for `autoExpandDelay` ms calls `onAutoExpand`, where you open it, so a drag can drill into a tree.',
      },
      {
        name: 'indentWidth',
        type: 'MaybeRefOrGetter<number>',
        description:
          'With `nested`: px of indent per depth level, matching your rows. Default `16`.',
      },
      {
        name: 'dragPreview',
        type: 'MaybeRefOrGetter<boolean>',
        description:
          'Lifts the grabbed row into a floating preview that follows the cursor, and dims its slot. Without it, the row stays in the layout and slides past its neighbors.',
      },
      {
        name: 'previewMode',
        type: "MaybeRefOrGetter<'element' | 'clone'>",
        description:
          "What floats while you drag. `'element'` lifts the real row, so only one copy is on screen. `'clone'` floats a separate copy and hides the real row until the drop. Use `'clone'` when the real element can't leave its layout, such as a `<tr>` or `<th>`. The default depends on context: `'element'` once a `group` drag leaves this list, `'clone'` for a plain `dragPreview` drag.",
      },
      {
        name: 'previewCarriesSubtree',
        type: 'MaybeRefOrGetter<boolean>',
        description:
          "Moves the dragged row's visible descendants, such as an expanded folder, inside the floating clone at their current offsets, so the whole block lifts as one piece. Default `true`. Only with `dragPreview` and `nested`.",
      },
      {
        name: 'disabled',
        type: 'MaybeRefOrGetter<boolean>',
        description: 'Turns off dragging.',
      },
      {
        name: 'motion',
        type: 'MaybeRefOrGetter<boolean>',
        description: '`false` turns off the built-in springs, so rows snap into place.',
      },
      {
        name: 'spring',
        type: 'MaybeRefOrGetter<{ damping: number; response: number } | undefined>',
        description: 'Your spring for rows moving and landing. Unset, the built-in ones.',
      },
      {
        name: 'touchDragDelay',
        type: 'MaybeRefOrGetter<number>',
        description:
          'Ms a touch must hold still before it drags, so a swipe still scrolls. A mouse or pen drags at once. Default `0`; `<Tree>`, and `<Sortable>` with `handle="item"`, pass `150`.',
      },
      {
        name: 'autoScroll',
        type: 'MaybeRefOrGetter<boolean>',
        description:
          'Scrolls the list, a scrolling ancestor or the page while a pointer drag nears its edge. Default `true`.',
      },
      {
        name: 'canDrop',
        type: '(details: SortableDropDetails) => boolean',
        description:
          'Vetoes a drop target while dragging. Returning `false` marks the target invalid and blocks the drop. It runs again on every move, so keep it cheap.',
      },
      {
        name: 'beforeDrop',
        type: '(details) => boolean | Promise<boolean>',
        description:
          'Checks a drop before it happens. Return `false`, or a promise of `false`, to cancel and spring the item back. Works with `confirmAction().result`.',
      },
      {
        name: 'onDropError',
        type: '(error, details) => void',
        description:
          'Fires when `beforeDrop` throws or rejects. The move is already reverted by then.',
      },
      {
        name: 'labelOf / announce',
        type: '(value) => string / (event) => string',
        description: 'Return the row label and the live-region text for screen readers.',
      },
      {
        name: 'group / groupId / container',
        type: 'SortableGroupHandle / string | number / MaybeRefOrGetter<HTMLElement | null>',
        description:
          'Shares drag sessions with other `useSortable()` lists that get the same handle. See `useSortableGroup()`. `container` is only needed with `group`, so a drag can find an empty list.',
      },
      {
        name: 'restrictToList',
        type: 'MaybeRefOrGetter<boolean>',
        description:
          "Keeps a floating row inside the part of the list it's over that's on screen, so it never hangs past a fixed-height column. Default `false`.",
      },
    ],
    returns: [
      {
        name: 'activeValue / isGrabbed / isDragging',
        type: 'Ref',
        description:
          "The held row and how it's held. `isDragging` is pointer-only and stays `false` for a plain click.",
      },
      {
        name: 'isSettling',
        type: 'Ref<boolean>',
        description:
          '`true` from a drop or cancel until every row reaches its slot. A list that clips its overflow only while `isGrabbed` should stay open while this is true too.',
      },
      {
        name: 'isGrabbedValue',
        type: '(value) => boolean',
        description:
          'Says whether a row is part of the drag: `:data-grabbed="isGrabbedValue(row.value) || undefined"`. It\'s `true` for a folder\'s whole dragged subtree, not only the grabbed row.',
      },
      {
        name: 'dropPosition / isValidDrop / isPending',
        type: 'Ref',
        description:
          'Where the item would drop, whether `canDrop` allows it, and whether an async `beforeDrop` is still pending.',
      },
      {
        name: 'dropIntoValue / dropTargetValue / dropIntent',
        type: 'Ref',
        description:
          'Drop-on-target mode only: the hovered row, and whether the drop goes before, after or inside it.',
      },
      {
        name: 'draggedValues',
        type: 'Ref<ReadonlySet>',
        description: "Every value in the dragged block, including a folder's descendants.",
      },
      {
        name: 'isForeignDropTarget',
        type: 'Ref<boolean>',
        description:
          '`true` while a drag from another list in the group hovers this list. Always `false` for the list the drag started in. Use it to style drop-target feedback. Only with `group`.',
      },
      {
        name: 'isForeignInvalid',
        type: 'Ref<boolean>',
        description:
          "`true` while a drag from another list hovers this one and the group's `canDrop` refuses it.",
      },
      {
        name: 'announcement',
        type: 'Ref<string>',
        description: 'The text for screen readers. Render it in an `aria-live="polite"` element.',
      },
      {
        name: 'onHandlePointerdown / onHandleKeydown',
        type: '(event, value) => void',
        description: "Bind these to a row's handle element.",
      },
      {
        name: 'consumeSuppressedClick',
        type: '() => boolean',
        description:
          'Returns `true` once after a committed drag, so you can ignore the click that follows it.',
      },
      {
        name: 'cancel',
        type: '() => void',
        description: 'Cancels the current grab and springs everything back.',
      },
    ],
  },

  useSortableGroup: {
    description:
      'Moves items between lists, the building block for a Kanban-style board. `<Sortable>`, `<Tree>`, column reordering in `<DataTable>` and `v-draggable` reorder within one list; this lets an item move from one `useSortable()` list into another, on the same engine. Each list still calls `useSortable()`, or uses `<Sortable>` with the same `group` and `groupId` props. The group decides which list shows the open gap, and runs the transfer on drop. The list where the drag started keeps the pointer or keyboard gesture until the drag ends.',
    hasLiveDemo: true,
    params: [
      {
        name: 'onTransfer',
        type: '(value, from: GroupDropPosition, to: GroupDropPosition) => void',
        description:
          "Moves the item between your arrays. It fires once, on a committed drop into another list: take the item at `from.index` out of the array for `from.groupId`, and insert it at `to.index` in the array for `to.groupId`. Use the indexes: `value` is the item's key from a `Sortable`, but its position from `v-draggable`, which has no keys. Required. It belongs to the group, not to each list, because a move between lists isn't either list's decision.",
      },
      {
        name: 'canDrop',
        type: '(details: GroupDropDetails) => boolean',
        description:
          'Vetoes a move between lists while dragging, such as a work-in-progress limit on the target column. It runs again on every move, so keep it cheap.',
      },
      {
        name: 'beforeDrop',
        type: '(details: GroupDropDetails) => boolean | Promise<boolean>',
        description:
          "Checks a drop before it happens. Return `false`, or a promise of `false`, to cancel and spring the item back. Works with `confirmAction().result`, like `useSortable`'s `beforeDrop`.",
      },
      {
        name: 'onDropError',
        type: '(error: unknown, details: GroupDropDetails) => void',
        description:
          'Fires when `beforeDrop` throws or rejects. The move is already reverted by then.',
      },
      {
        name: 'motion',
        type: 'MaybeRefOrGetter<boolean>',
        description:
          '`false` turns off the springs for the gap that opens in another list while you hover it.',
      },
    ],
    returns: [
      {
        name: 'join(options)',
        type: 'UseSortableReturn',
        description:
          'Adds a list to the group: `useSortable()` with `group` and `groupId` already set, so each column is one call. Without a `groupId`, it assigns one; pass your own so `onTransfer` knows which array to update.',
      },
    ],
  },

  moveTreeNode: {
    hasLiveDemo: true,
    description:
      "Moves a node in a tree you can reorder. `moveTreeNode` moves a node and its subtree to a new parent and index, changing your array in place, as `removeTreeNode` does. Its `to` argument is the `DropPosition` that `useSortable`'s `onCommit` receives, so the two connect directly. Tree commits its drag reordering through it, and Sortable uses it for flat lists. It runs `isDescendantOf` first, because dropping a folder into its own descendant would detach that branch and lose it. Nodes are read as `{ value, children }` by default, the shape `TreeNode` and `MenuItemData` already have. Pass accessors for any other shape.",
    installNames: ['moveTreeNode', 'isDescendantOf'],
    exampleCode: `import { ref } from 'vue'
import { isDescendantOf, moveTreeNode } from 'vael-ui'
import type { DropPosition, TreeAccessors } from 'vael-ui'

interface Folder {
  id: number
  name: string
  folders?: Folder[]
}

const tree = ref<Folder[]>([
  { id: 1, name: 'Projects', folders: [{ id: 2, name: 'Drafts' }] },
  { id: 3, name: 'Archive' },
])

const accessors: TreeAccessors<Folder> = {
  getKey: (folder) => folder.id,
  getChildren: (folder) => folder.folders,
  setChildren: (folder, folders) => (folder.folders = folders),
}

// Pass this as useSortable's onCommit, or call it from your own drop handler.
function onCommit(value: string | number, to: DropPosition) {
  moveTreeNode(tree.value, value, to, accessors)
}

// Drafts becomes Archive's first child. Archive had no children array, so one is created.
moveTreeNode(tree.value, 2, { parentValue: 3, index: 0, depth: 1 }, accessors)

isDescendantOf(tree.value, 3, 2, accessors) // true: Drafts is now inside Archive`,
    params: [
      {
        name: 'nodes',
        type: 'T[]',
        description:
          'The top-level array. `moveTreeNode` changes it, and the arrays inside it, in place.',
      },
      {
        name: 'value',
        type: 'string | number',
        description: 'The key of the node to move.',
      },
      {
        name: 'to',
        type: 'DropPosition',
        description:
          "Where the node goes: `{ parentValue, index, depth }`. `parentValue` is the new parent's key, or `null` for the top level. `index` is the node's final slot among its new siblings, counted as if the node were already removed, and clamped to the array. `depth` is not read.",
      },
      {
        name: 'accessors',
        type: 'TreeAccessors<T>',
        description:
          "Reads nodes of any shape. Optional. `getKey` reads a node's key, `node.value` by default. `getChildren` reads its children, `node.children` by default. `setChildren` attaches a new children array when the new parent has none yet, assigning `node.children` by default.",
      },
    ],
    returns: [
      {
        name: 'moveTreeNode(nodes, value, to, accessors?)',
        type: 'boolean',
        description:
          "`true` when the node moved. `false` when nothing moved: the node or the parent wasn't found, or the parent is the node itself or inside its subtree. Check it before you emit or save anything.",
      },
      {
        name: 'isDescendantOf(nodes, ancestorValue, candidateValue, accessors?)',
        type: 'boolean',
        description:
          '`true` when `candidateValue` is anywhere under `ancestorValue`. A node is not its own descendant. Use it to guard a drop handler of your own.',
      },
    ],
  },

  useFileDrop: {
    description:
      "The drag-and-drop and file-picker half of FileUpload. It makes any element a drop target for files from the desktop, tracks whether a drag is over it, and passes the dropped files to `onFiles`. A dropped folder is read through, so `onFiles` gets the files inside it. It counts nested `dragenter` and `dragleave` events, so moving over a child element doesn't flicker the state. It doesn't validate anything: check type, size and count yourself, as FileUpload does with `accept`, `maxSize` and `maxFiles`. Keyboard and touch users can't drag files, so give them a button that calls `browse()`, which opens the file picker and passes the picked files to `onFiles` too. For a picker with no drop target, such as an Upload button, call `useFileDrop({ onFiles })` with no element.",
    hasLiveDemo: true,
    params: [
      {
        name: 'targetEl',
        type: 'Ref<HTMLElement | null> | null',
        description:
          'The drop target. The listeners follow it when the ref changes. Leave it out, or pass `null`, for `browse()` alone.',
      },
      {
        name: 'onFiles',
        type: '(files: File[]) => void',
        description:
          "Receives every dropped file. A drop with no files, such as dragged text, doesn't call it.",
      },
      {
        name: 'disabled',
        type: 'MaybeRefOrGetter<boolean>',
        description:
          'Ignores every drag event while `true`. The browser then handles a drop itself, which usually opens the file in the tab.',
      },
      {
        name: 'paste',
        type: 'MaybeRefOrGetter<boolean>',
        description:
          'Also takes files pasted with Ctrl or Cmd+V while focus is inside the target or the pointer is over it. Default `false`.',
      },
      {
        name: 'accept',
        type: 'MaybeRefOrGetter<string | undefined>',
        description:
          "The picker's native `accept`, as on FileUpload: `.pdf`, `image/png`, `image/*`, comma-separated. It filters what the picker shows; dropped files aren't checked against it.",
      },
      {
        name: 'multiple',
        type: 'MaybeRefOrGetter<boolean | undefined>',
        description:
          '`false` lets the picker choose one file, and passes only the first file of a drop or a paste. Default `true`.',
      },
    ],
    returns: [
      {
        name: 'isDragOver',
        type: 'Ref<boolean>',
        description:
          '`true` while a drag with files is over the target. Other drags, such as selected text, are ignored, and turning `disabled` on clears it.',
      },
      {
        name: 'browse',
        type: '() => void',
        description:
          "Opens the browser's file picker and passes the picked files to `onFiles`. Call it from a click or a key press: browsers only open the picker for one. It does nothing while `disabled`.",
      },
    ],
  },

  useFieldControl: {
    description:
      'Connects a custom form control to the nearest `<Field>`. It returns the id and the ARIA values to bind (`aria-describedby`, `aria-invalid`, `aria-required`), and reports focus and filled state to Field. Field uses that state to move a floating label and set `data-filled`. Every built-in input (Input, Select, Checkbox, RadioGroup, …) uses it. Use it so a custom control works with Field the same way.',
    hasLiveDemo: true,
    extraSourceFiles: ['CustomTextInput.vue'],
    params: [
      {
        name: 'filled',
        type: 'MaybeRefOrGetter<boolean>',
        description:
          'Tells the nearest Field whether the control has a value, including values your code sets through `v-model`.',
      },
      {
        name: 'startInset',
        type: 'MaybeRefOrGetter<number>',
        description:
          "The px from the control's edge to its text, past a leading icon or slot, so Field lines its label up with the text.",
      },
      {
        name: 'frame',
        type: '{ el: () => Element | null | undefined; size: () => string | undefined }',
        description:
          "The control's framed box and its size, so a joined Field has a box to join and match.",
      },
    ],
    returns: [
      {
        name: 'id',
        type: 'string',
        description:
          "The id to bind on the control: Field's `controlId` when there is one, otherwise a new `useId()`.",
      },
      {
        name: 'inField',
        type: 'boolean',
        description: 'Whether a Field wraps the control.',
      },
      {
        name: 'own',
        type: '(passed: Record<string, unknown>) => Record<string, unknown>',
        description:
          'The attrs to spread on the control, without the ones it binds itself: `aria-describedby`, already merged into `describedBy`, and inside a Field the `id`.',
      },
      {
        name: 'describedBy',
        type: '() => string | undefined',
        description: 'The value for `aria-describedby`.',
      },
      {
        name: 'labelledBy',
        type: '() => string | undefined',
        description:
          'The value for `aria-labelledby`, on group controls such as RadioGroup that have no single native input.',
      },
      {
        name: 'invalid',
        type: '() => boolean',
        description:
          "Whether Field marks the control invalid. Combine it with the control's own `invalid` prop.",
      },
      {
        name: 'required',
        type: '() => boolean',
        description: 'The value for `aria-required`.',
      },
      {
        name: 'disabled',
        type: '() => boolean',
        description:
          "Whether Field disables the control. Combine it with the control's own `disabled` prop.",
      },
      {
        name: 'onFocus',
        type: '() => void',
        description: "Reports focus to Field. Call it from the control's native `focus` event.",
      },
      {
        name: 'onBlur',
        type: '() => void',
        description: "Reports blur to Field. Call it from the control's native `blur` event.",
      },
    ],
  },
}
