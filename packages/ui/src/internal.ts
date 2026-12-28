// Shared by the vdom and Vapor builds, never public: each module ships as its own file, so both
// builds use one copy (its state included), without being exported from the package.
export { useComponentMotion } from './motion/useComponentMotion'
export { useStateMotion } from './motion/useStateMotion'
export { useSwapMotion } from './motion/useSwapMotion'
export { flingTiming } from './motion/fling'
export { smoothSprings } from './motion/smooth'
export {
  isMotionStyle,
  mergeTargets,
  motionStyleKey,
  resolveMotion,
  useMotionStyle,
} from './motion/context'
export { useScrollState } from './composables/useScrollState'
export { inputPickedKey } from './composables/inputPicked'
export {
  callerScopeIds,
  elementScopeIds,
  ownerScopeKey,
  provideOwnerScope,
  stampScope,
  unstampScope,
  useOwnerScope,
  useRootScope,
} from './composables/ownerScope'
export { holdColorFades, holdColorFadesOnSystemSwitch } from './composables/colorFades'
export {
  hintDefineTheme,
  loadedThemeExtras,
  loadThemeExtras,
  provideThemeExtras,
} from './themeExtrasLazy'

export { fieldKey } from './composables/fieldContext'
export { provideDataTableContext } from './composables/useDataTableContext'
export { generateThemeCss, useThemedUi, themeKey, themeScopeKey } from './theme'
export { ssrWindow, ssrDocument } from './ssr'
export { dialogRefKey, useDialogQueue } from './composables/useDialogService'
export { popoverRefKey, usePopoverQueue } from './composables/usePopoverService'
export { KNOB_SWEEP_DEG, KNOB_SWEEP_END_DEG, KNOB_SWEEP_START_DEG } from './composables/useKnob'
export { DIAL_DEFAULT_DEGREES_PER_STEP } from './composables/useDial'
export { normalizeText } from './composables/normalizeText'
export { askGuard, closeContext, useCloseGuard } from './composables/useCloseGuard'
export { defaultsKey, validLocale, withProviderDefaults } from './config'
export {
  WEBKIT,
  useDOMTarget,
  resolveDOMTarget,
  resolvePastDisplayContents,
  nativeTag,
} from './composables/dom'
export { useLayer } from './composables/useLayerStack'
export { contextTarget, setContextTarget } from './composables/contextTarget'
export { useInert } from './composables/useInert'
export { mergeMessages, messagesKey, resolveMessagesFromI18n } from './messages'
export { classMergerKey, useClassMerge, resolveUiPart, splitUiPart } from './classes'
export { tooltipTargets, TOOLTIP_ATTR } from './directives/vTooltip'
export {
  clearFocusVisible,
  focusIsFromKeyboard,
  markFocusVisible,
  showFocusVisible,
} from './composables/useFocusVisible'
export { omitAttrs, useForwardedListener } from './composables/forwardedListeners'
export { dockFalloff, dockItemSize, dockItemSizes } from './composables/useDock'
export { quarterCirclePoint } from './components/SpeedDial/SpeedDial.vue'
export { resolveSwipeCommit } from './composables/useSwipeReveal'
export {
  excludeSubtree,
  resolveDropPosition,
  resolveInsertionIndex,
  resolveRowShifts,
} from './composables/useSortable'
export { resolveHoveredGroup, resolveAdjacentGroup } from './composables/useSortableGroup'
export { isOwnPress, isPointerTaken, takePointer } from './composables/pointerOwner'
