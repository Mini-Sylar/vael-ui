import { inject, normalizeStyle } from 'vue'
import type { ComputedRef, CSSProperties, InjectionKey, StyleValue } from 'vue'
import { resolveUiPart, splitUiPart, useClassMerge } from './classes'
import { unsafeCss } from './cssSafety'
import type { ClassValue, UiPartValue } from './classes'
import type { UiThemeParts } from './themeParts'

/** What a theme can set for dark mode: the colours and the shadow, by the same names. */
export interface UiThemeDark {
  background?: string
  primary?: string
  danger?: string
  success?: string
  warning?: string
  info?: string
  text?: string
  textMuted?: string
  surface?: string
  muted?: string
  mutedHover?: string
  border?: string
  borderStrong?: string
  panelShadow?: string
  /** Your own variables' dark values, by the same names as `vars`. */
  vars?: Record<`--${string}`, string>
}

interface UiThemeBase {
  /** Any valid CSS color (hex, rgb(), hsl(), oklch(), a named color…). */
  primary?: string
  danger?: string
  /** Success, warning and info: tags, badges, messages, toasts and progress in those variants. */
  success?: string
  warning?: string
  info?: string
  /** Overrides the single `--ui-radius` token every component size derives from. */
  radius?: string
  /** Component text size. Unset, components follow the root (`html`) font size. */
  fontSize?: string
  /** The font of everything inside the provider. */
  fontFamily?: string
  /**
   * The page behind everything: components don't paint it, your app does, with
   * `var(--ui-background)`.
   */
  background?: string
  /**
   * The one scheme the theme is drawn for, shown whatever the page's: its colours as
   * written, the library's own for that scheme, native controls to match. Unset, it follows the page.
   */
  colorScheme?: 'light' | 'dark'
  /** Main text. */
  text?: string
  /** Quieter text: captions, placeholders, hints. */
  textMuted?: string
  /** The fill of every box: cards, dialogs, popovers, menus, fields and the selected pill. Not the page. */
  surface?: string
  /** The soft fill behind secondary things: secondary buttons, a tab strip, hovers, badges. */
  muted?: string
  /** `muted` on hover. Unset, it follows from `muted`. */
  mutedHover?: string
  /** The line between things. */
  border?: string
  /** A firmer line for controls and cards. Unset, it follows from `border`. */
  borderStrong?: string
  /** The shadow of cards, dialogs and popovers. */
  panelShadow?: string
  /**
   * Dark mode. Colours you set above flip to dark by themselves (lightness
   * inverts, hue and transparency stay); write one here to choose it yourself.
   */
  dark?: UiThemeDark
  /**
   * Variables of your own, set inside the provider: `{ '--brand-well': '#f6f8fa' }`.
   * They don't flip in dark mode: build a neutral one from a `--ui-*` colour
   * (`color-mix(in oklab, var(--ui-border) 70%, transparent)`) and it follows, or set it in `dark.vars`.
   */
  vars?: Record<`--${string}`, string>
  /**
   * Keyframes for a part's `animation`, by name:
   * `{ shine: { from: { opacity: 0.2 }, to: { opacity: 0.8 } } }`, then `animation: 'shine 2s infinite'`.
   */
  keyframes?: Record<
    string,
    { from?: CSSProperties; to?: CSSProperties; [step: string]: CSSProperties | undefined }
  >
  /** App-wide default `ui` part-class/style overrides — same shape as each component's own `ui` prop. */
  button?: {
    ui?: Partial<{
      root: UiPartValue
      inner: UiPartValue
      leading: UiPartValue
      trailing: UiPartValue
      content: UiPartValue
      label: UiPartValue
      badge: UiPartValue
    }>
  }
  buttonGroup?: { ui?: Partial<{ root: UiPartValue }> }
  splitButton?: {
    ui?: Partial<{
      root: UiPartValue
      main: UiPartValue
      trigger: UiPartValue
      positioner: UiPartValue
      panel: UiPartValue
      header: UiPartValue
      footer: UiPartValue
      chevron: UiPartValue
      body: UiPartValue
      item: UiPartValue
      icon: UiPartValue
      itemLabel: UiPartValue
      shortcut: UiPartValue
      group: UiPartValue
      groupLabel: UiPartValue
      separator: UiPartValue
      check: UiPartValue
      empty: UiPartValue
    }>
  }
  loader?: { ui?: Partial<{ root: UiPartValue }> }
  skeleton?: { ui?: Partial<{ root: UiPartValue; bone: UiPartValue }> }
  badge?: { ui?: Partial<{ root: UiPartValue }> }
  tag?: { ui?: Partial<{ root: UiPartValue; icon: UiPartValue; label: UiPartValue }> }
  kbd?: { ui?: Partial<{ root: UiPartValue }> }
  animatedNumber?: { ui?: Partial<{ root: UiPartValue }> }
  animatedText?: { ui?: Partial<{ root: UiPartValue }> }
  avatar?: {
    ui?: Partial<{
      root: UiPartValue
      image: UiPartValue
      fallback: UiPartValue
      badge: UiPartValue
    }>
  }
  avatarGroup?: { ui?: Partial<{ root: UiPartValue; overflow: UiPartValue }> }
  card?: {
    ui?: Partial<{
      root: UiPartValue
      header: UiPartValue
      title: UiPartValue
      description: UiPartValue
      body: UiPartValue
      footer: UiPartValue
    }>
  }
  dialog?: {
    ui?: Partial<{
      root: UiPartValue
      overlay: UiPartValue
      panel: UiPartValue
      header: UiPartValue
      title: UiPartValue
      description: UiPartValue
      body: UiPartValue
      footer: UiPartValue
      maximize: UiPartValue
      close: UiPartValue
    }>
  }
  /** A Drawer's parts: Dialog's, styled apart from `theme.dialog` (which reaches drawers too). */
  drawer?: {
    ui?: Partial<{
      root: UiPartValue
      overlay: UiPartValue
      panel: UiPartValue
      header: UiPartValue
      title: UiPartValue
      description: UiPartValue
      body: UiPartValue
      footer: UiPartValue
      maximize: UiPartValue
      close: UiPartValue
    }>
  }
  separator?: { ui?: Partial<{ root: UiPartValue; line: UiPartValue; text: UiPartValue }> }
  chart?: {
    ui?: Partial<{
      root: UiPartValue
      plot: UiPartValue
      grid: UiPartValue
      bar: UiPartValue
      line: UiPartValue
      area: UiPartValue
      dot: UiPartValue
      tick: UiPartValue
      label: UiPartValue
      band: UiPartValue
      tooltip: UiPartValue
      legend: UiPartValue
      legendItem: UiPartValue
    }>
  }
  progress?: {
    ui?: Partial<{
      root: UiPartValue
      track: UiPartValue
      fill: UiPartValue
      legend: UiPartValue
      legendItem: UiPartValue
      center: UiPartValue
      swatch: UiPartValue
      legendLabel: UiPartValue
      legendValue: UiPartValue
    }>
  }
  message?: {
    ui?: Partial<{
      root: UiPartValue
      icon: UiPartValue
      content: UiPartValue
      title: UiPartValue
      description: UiPartValue
      actions: UiPartValue
      close: UiPartValue
    }>
  }
  field?: {
    ui?: Partial<{
      root: UiPartValue
      label: UiPartValue
      control: UiPartValue
      group: UiPartValue
      prepend: UiPartValue
      append: UiPartValue
      description: UiPartValue
      error: UiPartValue
      required: UiPartValue
    }>
  }
  input?: {
    ui?: Partial<{
      root: UiPartValue
      input: UiPartValue
      start: UiPartValue
      end: UiPartValue
      clear: UiPartValue
      display: UiPartValue
    }>
  }
  inputNumber?: {
    ui?: Partial<{
      root: UiPartValue
      input: UiPartValue
      increment: UiPartValue
      decrement: UiPartValue
      steppers: UiPartValue
      display: UiPartValue
    }>
  }
  editable?: {
    ui?: Partial<{
      root: UiPartValue
      preview: UiPartValue
      edit: UiPartValue
      input: UiPartValue
      actions: UiPartValue
    }>
  }
  colorPicker?: {
    ui?: Partial<{
      root: UiPartValue
      swatch: UiPartValue
      panel: UiPartValue
      value: UiPartValue
      presets: UiPartValue
      preset: UiPartValue
      area: UiPartValue
      areaThumb: UiPartValue
      hue: UiPartValue
      row: UiPartValue
      eyedropper: UiPartValue
    }>
  }
  otpInput?: {
    ui?: Partial<{
      root: UiPartValue
      input: UiPartValue
      cells: UiPartValue
      cell: UiPartValue
      ring: UiPartValue
      separator: UiPartValue
    }>
  }
  passwordInput?: {
    ui?: Partial<{
      root: UiPartValue
      frame: UiPartValue
      input: UiPartValue
      toggle: UiPartValue
      hint: UiPartValue
      hintList: UiPartValue
      hintItem: UiPartValue
      hintIcon: UiPartValue
      display: UiPartValue
    }>
  }
  textarea?: {
    ui?: Partial<{
      root: UiPartValue
      textarea: UiPartValue
      start: UiPartValue
      end: UiPartValue
      bottomStart: UiPartValue
      bottomEnd: UiPartValue
      display: UiPartValue
    }>
  }
  checkbox?: {
    ui?: Partial<{
      root: UiPartValue
      box: UiPartValue
      check: UiPartValue
      label: UiPartValue
      input: UiPartValue
    }>
  }
  switch?: {
    ui?: Partial<{
      root: UiPartValue
      track: UiPartValue
      thumb: UiPartValue
      label: UiPartValue
      input: UiPartValue
    }>
  }
  radioGroup?: { ui?: Partial<{ root: UiPartValue }> }
  radio?: {
    ui?: Partial<{
      root: UiPartValue
      frame: UiPartValue
      control: UiPartValue
      dot: UiPartValue
      text: UiPartValue
      label: UiPartValue
      description: UiPartValue
      input: UiPartValue
    }>
  }
  selectButton?: {
    ui?: Partial<{ root: UiPartValue; option: UiPartValue; indicator: UiPartValue }>
  }
  tabs?: { ui?: Partial<{ list: UiPartValue; item: UiPartValue; indicator: UiPartValue }> }
  stepper?: {
    ui?: Partial<{
      root: UiPartValue
      step: UiPartValue
      trigger: UiPartValue
      circle: UiPartValue
      content: UiPartValue
      label: UiPartValue
      description: UiPartValue
      connector: UiPartValue
    }>
  }
  breadcrumb?: { ui?: Partial<{ root: UiPartValue; list: UiPartValue; icon: UiPartValue }> }
  breadcrumbItem?: {
    ui?: Partial<{ item: UiPartValue; link: UiPartValue; current: UiPartValue }>
  }
  breadcrumbSeparator?: { ui?: Partial<{ root: UiPartValue; icon: UiPartValue }> }
  toolbar?: {
    ui?: Partial<{
      root: UiPartValue
      group: UiPartValue
      overflowTrigger: UiPartValue
      indicator: UiPartValue
    }>
  }
  accordion?: { ui?: Partial<{ root: UiPartValue }> }
  accordionItem?: {
    ui?: Partial<{
      item: UiPartValue
      header: UiPartValue
      trigger: UiPartValue
      title: UiPartValue
      panel: UiPartValue
      body: UiPartValue
      chevron: UiPartValue
    }>
  }
  collapsible?: {
    ui?: Partial<{ root: UiPartValue; trigger: UiPartValue; panel: UiPartValue; body: UiPartValue }>
  }
  bottomSheet?: {
    ui?: Partial<{
      root: UiPartValue
      overlay: UiPartValue
      panel: UiPartValue
      handleZone: UiPartValue
      handle: UiPartValue
      header: UiPartValue
      title: UiPartValue
      close: UiPartValue
      content: UiPartValue
    }>
  }
  pullToRefresh?: {
    ui?: Partial<{
      root: UiPartValue
      zone: UiPartValue
      indicator: UiPartValue
      bubble: UiPartValue
      label: UiPartValue
      arrow: UiPartValue
      track: UiPartValue
    }>
  }
  popover?: { ui?: Partial<{ positioner: UiPartValue; panel: UiPartValue; body: UiPartValue }> }
  menu?: {
    ui?: Partial<{
      positioner: UiPartValue
      panel: UiPartValue
      header: UiPartValue
      footer: UiPartValue
      body: UiPartValue
      item: UiPartValue
      icon: UiPartValue
      chevron: UiPartValue
      shortcut: UiPartValue
      group: UiPartValue
      groupLabel: UiPartValue
      separator: UiPartValue
      check: UiPartValue
      empty: UiPartValue
      itemLabel: UiPartValue
    }>
  }
  menuList?: {
    ui?: Partial<{
      root: UiPartValue
      item: UiPartValue
      separator: UiPartValue
      icon: UiPartValue
      indicator: UiPartValue
      shortcut: UiPartValue
      itemLabel: UiPartValue
    }>
  }
  tooltip?: { ui?: Partial<{ positioner: UiPartValue; panel: UiPartValue }> }
  knob?: {
    ui?: Partial<{
      root: UiPartValue
      dial: UiPartValue
      track: UiPartValue
      fill: UiPartValue
      indicator: UiPartValue
      face: UiPartValue
    }>
  }
  dial?: {
    ui?: Partial<{
      root: UiPartValue
      dial: UiPartValue
      track: UiPartValue
      fill: UiPartValue
      ticks: UiPartValue
      face: UiPartValue
      value: UiPartValue
    }>
  }
  cascadeSelect?: {
    ui?: Partial<{
      trigger: UiPartValue
      value: UiPartValue
      positioner: UiPartValue
      panel: UiPartValue
      header: UiPartValue
      filter: UiPartValue
      footer: UiPartValue
      start: UiPartValue
      end: UiPartValue
      clear: UiPartValue
      chevron: UiPartValue
      filterIcon: UiPartValue
      control: UiPartValue
      placeholder: UiPartValue
      chips: UiPartValue
      path: UiPartValue
      option: UiPartValue
      optionLabel: UiPartValue
      empty: UiPartValue
    }>
  }
  select?: {
    ui?: Partial<{
      trigger: UiPartValue
      value: UiPartValue
      positioner: UiPartValue
      panel: UiPartValue
      header: UiPartValue
      filter: UiPartValue
      list: UiPartValue
      option: UiPartValue
      group: UiPartValue
      groupLabel: UiPartValue
      empty: UiPartValue
      footer: UiPartValue
      optionLabel: UiPartValue
      start: UiPartValue
      end: UiPartValue
      clear: UiPartValue
      chevron: UiPartValue
      filterIcon: UiPartValue
      control: UiPartValue
      placeholder: UiPartValue
      chips: UiPartValue
    }>
  }
  combobox?: {
    ui?: Partial<{
      root: UiPartValue
      input: UiPartValue
      positioner: UiPartValue
      panel: UiPartValue
      header: UiPartValue
      list: UiPartValue
      option: UiPartValue
      group: UiPartValue
      groupLabel: UiPartValue
      empty: UiPartValue
      footer: UiPartValue
      optionLabel: UiPartValue
      clear: UiPartValue
      chevron: UiPartValue
      createIcon: UiPartValue
      chips: UiPartValue
      display: UiPartValue
    }>
  }
  slider?: {
    ui?: Partial<{ root: UiPartValue; track: UiPartValue; fill: UiPartValue; thumb: UiPartValue }>
  }
  chip?: { ui?: Partial<{ root: UiPartValue; label: UiPartValue; remove: UiPartValue }> }
  fileUpload?: {
    ui?: Partial<{
      root: UiPartValue
      dropzone: UiPartValue
      browse: UiPartValue
      list: UiPartValue
      item: UiPartValue
      remove: UiPartValue
      text: UiPartValue
      itemName: UiPartValue
      itemSize: UiPartValue
    }>
  }
  pagination?: {
    ui?: Partial<{
      root: UiPartValue
      list: UiPartValue
      button: UiPartValue
      ellipsis: UiPartValue
      sizeSelect: UiPartValue
    }>
  }
  resizable?: { ui?: Partial<{ root: UiPartValue; handle: UiPartValue }> }
  scrollArea?: { ui?: Partial<{ root: UiPartValue; viewport: UiPartValue }> }
  treeSelect?: {
    ui?: Partial<{
      trigger: UiPartValue
      value: UiPartValue
      positioner: UiPartValue
      panel: UiPartValue
      header: UiPartValue
      filter: UiPartValue
      list: UiPartValue
      node: UiPartValue
      line: UiPartValue
      empty: UiPartValue
      footer: UiPartValue
      start: UiPartValue
      end: UiPartValue
      clear: UiPartValue
      chevron: UiPartValue
      control: UiPartValue
    }>
  }
  tree?: {
    ui?: Partial<{
      list: UiPartValue
      node: UiPartValue
      branch: UiPartValue
      group: UiPartValue
      filter: UiPartValue
      empty: UiPartValue
      chevron: UiPartValue
      label: UiPartValue
      line: UiPartValue
      filterIcon: UiPartValue
    }>
  }
  dock?: { ui?: Partial<{ root: UiPartValue; item: UiPartValue; badge: UiPartValue }> }
  calendar?: {
    ui?: Partial<{
      root: UiPartValue
      header: UiPartValue
      navButton: UiPartValue
      label: UiPartValue
      weekdays: UiPartValue
      weekday: UiPartValue
      grid: UiPartValue
      cell: UiPartValue
      weekNumber: UiPartValue
      monthCell: UiPartValue
      yearCell: UiPartValue
    }>
  }
  datePicker?: {
    ui?: Partial<{
      root: UiPartValue
      input: UiPartValue
      positioner: UiPartValue
      panel: UiPartValue
      header: UiPartValue
      navButton: UiPartValue
      label: UiPartValue
      weekdays: UiPartValue
      weekday: UiPartValue
      grid: UiPartValue
      cell: UiPartValue
      time: UiPartValue
      timeField: UiPartValue
      ampm: UiPartValue
      footer: UiPartValue
      icon: UiPartValue
      weekNumber: UiPartValue
      monthCell: UiPartValue
      yearCell: UiPartValue
      display: UiPartValue
    }>
  }
  /** Forwarded straight into the wrapped `<Menu>`'s own `ui` prop — same positioner/panel keys, themeable separately from plain `theme.menu`. */
  contextMenu?: {
    ui?: Partial<{
      positioner: UiPartValue
      panel: UiPartValue
      header: UiPartValue
      footer: UiPartValue
      body: UiPartValue
      item: UiPartValue
      icon: UiPartValue
      itemLabel: UiPartValue
      shortcut: UiPartValue
      chevron: UiPartValue
      group: UiPartValue
      groupLabel: UiPartValue
      separator: UiPartValue
      check: UiPartValue
      empty: UiPartValue
    }>
  }
  speedDial?: {
    ui?: Partial<{
      root: UiPartValue
      trigger: UiPartValue
      action: UiPartValue
      icon: UiPartValue
    }>
  }
  swipeToReveal?: {
    ui?: Partial<{ root: UiPartValue; content: UiPartValue; actions: UiPartValue }>
  }
  commandPalette?: {
    ui?: Partial<{
      panel: UiPartValue
      body: UiPartValue
      input: UiPartValue
      list: UiPartValue
      groupLabel: UiPartValue
      item: UiPartValue
      empty: UiPartValue
      footer: UiPartValue
      icon: UiPartValue
      itemLabel: UiPartValue
      itemDescription: UiPartValue
      itemShortcut: UiPartValue
    }>
  }
  tour?: {
    ui?: Partial<{
      spotlight: UiPartValue
      positioner: UiPartValue
      panel: UiPartValue
      header: UiPartValue
      title: UiPartValue
      description: UiPartValue
      progress: UiPartValue
      actions: UiPartValue
      back: UiPartValue
      skip: UiPartValue
      next: UiPartValue
    }>
  }
  sortable?: {
    ui?: Partial<{
      root: UiPartValue
      item: UiPartValue
      handle: UiPartValue
      content: UiPartValue
    }>
  }
  rating?: { ui?: Partial<{ root: UiPartValue; item: UiPartValue; icon: UiPartValue }> }
  timeline?: {
    ui?: Partial<{
      root: UiPartValue
      item: UiPartValue
      opposite: UiPartValue
      marker: UiPartValue
      connector: UiPartValue
      content: UiPartValue
      dot: UiPartValue
    }>
  }
  toaster?: {
    ui?: Partial<{
      root: UiPartValue
      toast: UiPartValue
      icon: UiPartValue
      content: UiPartValue
      title: UiPartValue
      description: UiPartValue
      action: UiPartValue
      close: UiPartValue
    }>
  }
  dataTable?: {
    ui?: Partial<{
      root: UiPartValue
      toolbar: UiPartValue
      table: UiPartValue
      thead: UiPartValue
      th: UiPartValue
      thInner: UiPartValue
      thLabel: UiPartValue
      sortButton: UiPartValue
      sortChevron: UiPartValue
      grip: UiPartValue
      resizeHandle: UiPartValue
      tbody: UiPartValue
      tr: UiPartValue
      td: UiPartValue
      expansionRow: UiPartValue
      expansionContent: UiPartValue
      expandChevron: UiPartValue
      footer: UiPartValue
      headScroll: UiPartValue
    }>
  }
}

/** The theme a ConfigProvider takes: seeds, colours, dark, and the components it styles. */
export type UiTheme = UiThemeBase & UiThemeParts

// Each component's `ui` prop type, read off the theme so the two never drift apart.
type ThemeUi<K extends keyof UiTheme> = NonNullable<
  NonNullable<UiTheme[K]> extends { ui?: infer U } ? U : never
>

/** Button's `ui` prop: class and style overrides by part name. */
export type ButtonUi = ThemeUi<'button'>
/** ButtonGroup's `ui` prop: class and style overrides by part name. */
export type ButtonGroupUi = ThemeUi<'buttonGroup'>
/** SplitButton's `ui` prop: class and style overrides by part name. */
export type SplitButtonUi = ThemeUi<'splitButton'>
/** Loader's `ui` prop: class and style overrides by part name. */
export type LoaderUi = ThemeUi<'loader'>
/** Skeleton's `ui` prop: class and style overrides by part name. */
export type SkeletonUi = ThemeUi<'skeleton'>
/** Badge's `ui` prop: class and style overrides by part name. */
export type BadgeUi = ThemeUi<'badge'>
/** Tag's `ui` prop: class and style overrides by part name. */
export type TagUi = ThemeUi<'tag'>
/** Kbd's `ui` prop: class and style overrides by part name. */
export type KbdUi = ThemeUi<'kbd'>
/** AnimatedNumber's `ui` prop: class and style overrides by part name. */
export type AnimatedNumberUi = ThemeUi<'animatedNumber'>
/** AnimatedText's `ui` prop: class and style overrides by part name. */
export type AnimatedTextUi = ThemeUi<'animatedText'>
/** Avatar's `ui` prop: class and style overrides by part name. */
export type AvatarUi = ThemeUi<'avatar'>
/** AvatarGroup's `ui` prop: class and style overrides by part name. */
export type AvatarGroupUi = ThemeUi<'avatarGroup'>
/** Card's `ui` prop: class and style overrides by part name. */
export type CardUi = ThemeUi<'card'>
/** Dialog's `ui` prop: class and style overrides by part name. */
export type DialogUi = ThemeUi<'dialog'>
/** `theme.drawer.ui`: Drawer's parts. */
export type DrawerUi = ThemeUi<'drawer'>
/** Separator's `ui` prop: class and style overrides by part name. */
export type SeparatorUi = ThemeUi<'separator'>
/** Progress's `ui` prop: class and style overrides by part name. */
export type ProgressUi = ThemeUi<'progress'>
/** Message's `ui` prop: class and style overrides by part name. */
export type MessageUi = ThemeUi<'message'>
/** Field's `ui` prop: class and style overrides by part name. */
export type FieldUi = ThemeUi<'field'>
/** Input's `ui` prop: class and style overrides by part name. */
export type InputUi = ThemeUi<'input'>
/** InputNumber's `ui` prop: class and style overrides by part name. */
export type InputNumberUi = ThemeUi<'inputNumber'>
/** Editable's `ui` prop: class and style overrides by part name. */
export type EditableUi = ThemeUi<'editable'>
/** ColorPicker's `ui` prop: class and style overrides by part name. */
export type ColorPickerUi = ThemeUi<'colorPicker'>
/** OtpInput's `ui` prop: class and style overrides by part name. */
export type OtpInputUi = ThemeUi<'otpInput'>
/** PasswordInput's `ui` prop: class and style overrides by part name. */
export type PasswordInputUi = ThemeUi<'passwordInput'>
/** Textarea's `ui` prop: class and style overrides by part name. */
export type TextareaUi = ThemeUi<'textarea'>
/** Checkbox's `ui` prop: class and style overrides by part name. */
export type CheckboxUi = ThemeUi<'checkbox'>
/** Switch's `ui` prop: class and style overrides by part name. */
export type SwitchUi = ThemeUi<'switch'>
/** RadioGroup's `ui` prop: class and style overrides by part name. */
export type RadioGroupUi = ThemeUi<'radioGroup'>
/** Radio's `ui` prop: class and style overrides by part name. */
export type RadioUi = ThemeUi<'radio'>
/** SelectButton's `ui` prop: class and style overrides by part name. */
export type SelectButtonUi = ThemeUi<'selectButton'>
/** Tabs's `ui` prop: class and style overrides by part name. */
export type TabsUi = ThemeUi<'tabs'>
/** Stepper's `ui` prop: class and style overrides by part name. */
export type StepperUi = ThemeUi<'stepper'>
/** Breadcrumb's `ui` prop: class and style overrides by part name. */
export type BreadcrumbUi = ThemeUi<'breadcrumb'>
/** BreadcrumbItem's `ui` prop: class and style overrides by part name. */
export type BreadcrumbItemUi = ThemeUi<'breadcrumbItem'>
/** BreadcrumbSeparator's `ui` prop: class and style overrides by part name. */
export type BreadcrumbSeparatorUi = ThemeUi<'breadcrumbSeparator'>
/** Toolbar's `ui` prop: class and style overrides by part name. */
export type ToolbarUi = ThemeUi<'toolbar'>
/** Accordion's `ui` prop: class and style overrides by part name. */
export type AccordionUi = ThemeUi<'accordion'>
/** AccordionItem's `ui` prop: class and style overrides by part name. */
export type AccordionItemUi = ThemeUi<'accordionItem'>
/** Collapsible's `ui` prop: class and style overrides by part name. */
export type CollapsibleUi = ThemeUi<'collapsible'>
/** BottomSheet's `ui` prop: class and style overrides by part name. */
export type BottomSheetUi = ThemeUi<'bottomSheet'>
/** PullToRefresh's `ui` prop: class and style overrides by part name. */
export type PullToRefreshUi = ThemeUi<'pullToRefresh'>
/** Popover's `ui` prop: class and style overrides by part name. */
export type PopoverUi = ThemeUi<'popover'>
/** Menu's `ui` prop: class and style overrides by part name. */
export type MenuUi = ThemeUi<'menu'>
/** MenuList's `ui` prop: class and style overrides by part name. */
export type MenuListUi = ThemeUi<'menuList'>
/** Tooltip's `ui` prop: class and style overrides by part name. */
export type TooltipUi = ThemeUi<'tooltip'>
/** Knob's `ui` prop: class and style overrides by part name. */
export type KnobUi = ThemeUi<'knob'>
/** Dial's `ui` prop: class and style overrides by part name. */
export type DialUi = ThemeUi<'dial'>
/** CascadeSelect's `ui` prop: class and style overrides by part name. */
export type CascadeSelectUi = ThemeUi<'cascadeSelect'>
/** Select's `ui` prop: class and style overrides by part name. */
export type SelectUi = ThemeUi<'select'>
/** Combobox's `ui` prop: class and style overrides by part name. */
export type ComboboxUi = ThemeUi<'combobox'>
/** Slider's `ui` prop: class and style overrides by part name. */
export type SliderUi = ThemeUi<'slider'>
/** Chip's `ui` prop: class and style overrides by part name. */
export type ChipUi = ThemeUi<'chip'>
/** FileUpload's `ui` prop: class and style overrides by part name. */
export type FileUploadUi = ThemeUi<'fileUpload'>
/** Pagination's `ui` prop: class and style overrides by part name. */
export type PaginationUi = ThemeUi<'pagination'>
/** Resizable's `ui` prop: class and style overrides by part name. */
export type ResizableUi = ThemeUi<'resizable'>
/** ScrollArea's `ui` prop: class and style overrides by part name. */
export type ScrollAreaUi = ThemeUi<'scrollArea'>
/** TreeSelect's `ui` prop: class and style overrides by part name. */
export type TreeSelectUi = ThemeUi<'treeSelect'>
/** Tree's `ui` prop: class and style overrides by part name. */
export type TreeUi = ThemeUi<'tree'>
/** Dock's `ui` prop: class and style overrides by part name. */
export type DockUi = ThemeUi<'dock'>
/** Calendar's `ui` prop: class and style overrides by part name. */
export type CalendarUi = ThemeUi<'calendar'>
/** DatePicker's `ui` prop: class and style overrides by part name. */
export type DatePickerUi = ThemeUi<'datePicker'>
/** ContextMenu's `ui` prop: class and style overrides by part name. */
export type ContextMenuUi = ThemeUi<'contextMenu'>
/** SpeedDial's `ui` prop: class and style overrides by part name. */
export type SpeedDialUi = ThemeUi<'speedDial'>
/** SwipeToReveal's `ui` prop: class and style overrides by part name. */
export type SwipeToRevealUi = ThemeUi<'swipeToReveal'>
/** CommandPalette's `ui` prop: class and style overrides by part name. */
export type CommandPaletteUi = ThemeUi<'commandPalette'>
/** Tour's `ui` prop: class and style overrides by part name. */
export type TourUi = ThemeUi<'tour'>
/** Sortable's `ui` prop: class and style overrides by part name. */
export type SortableUi = ThemeUi<'sortable'>
/** Rating's `ui` prop: class and style overrides by part name. */
export type RatingUi = ThemeUi<'rating'>
/** Timeline's `ui` prop: class and style overrides by part name. */
export type TimelineUi = ThemeUi<'timeline'>
/** Toaster's `ui` prop: class and style overrides by part name. */
export type ToasterUi = ThemeUi<'toaster'>
/** DataTable's `ui` prop: class and style overrides by part name. */
export type DataTableUi = ThemeUi<'dataTable'>

export const themeKey: InjectionKey<ComputedRef<UiTheme | undefined>> = Symbol('ui-theme')

/**
 * The nearest ConfigProvider's scope attribute value (`data-ui-theme`), if
 * it has an active theme. Components that Teleport their real root out of
 * the document flow — Dialog, Toaster — inject this and re-apply it to
 * their own Teleported root, since Teleport moves the DOM node out from
 * under the scope wrapper and breaks normal CSS inheritance.
 */
export const themeScopeKey: InjectionKey<ComputedRef<string | undefined>> = Symbol('ui-theme-scope')

// One part from the theme and one from the instance: classes join (theme first), styles merge (instance wins per property).
function mergePart(
  cx: (...classes: ClassValue[]) => string,
  base: UiPartValue,
  over: UiPartValue,
): UiPartValue {
  const a = splitUiPart(base)
  const b = resolveUiPart(cx, over, a.class)
  const style =
    a.style == null
      ? b.style
      : b.style == null
        ? a.style
        : (normalizeStyle([a.style, b.style]) as StyleValue)
  return style == null ? b.class : { class: b.class, style }
}

/**
 * Merges an app-wide `theme.<component>.ui` default with the component's own
 * local `ui` prop, per part: classes join (theme first, so the instance wins
 * through a `classMerge`), inline styles merge with the instance winning per
 * property. Every component calls this instead of reading `props.ui` directly.
 */
export function useThemedUi<T extends Record<string, UiPartValue | undefined>>(
  slice: (theme: UiTheme) => { ui?: Partial<T> } | undefined,
  localUi: () => Partial<T> | undefined,
): () => Partial<T> | undefined {
  const theme = inject(themeKey, undefined)
  // Without a theme above, nothing merges.
  const cx = theme && useClassMerge()
  return () => {
    const fromTheme = theme?.value && slice(theme.value)?.ui
    const local = localUi()
    if (!fromTheme || !local) return fromTheme || local
    const merged: Record<string, UiPartValue | undefined> = { ...fromTheme, ...local }
    for (const key in local) {
      const base = fromTheme[key]
      const over = local[key]
      if (base != null && over != null) merged[key] = mergePart(cx!, base, over)
    }
    return merged as Partial<T>
  }
}

// A channel as written: a number, a percentage of `full`, or `none`.
const channel = (raw: string | undefined, full: number) =>
  !raw || raw === 'none'
    ? 0
    : raw.endsWith('%')
      ? (Number.parseFloat(raw) / 100) * full
      : Number(raw)
const toByte = (linear: number) => {
  const c = Math.min(1, Math.max(0, linear))
  return 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)
}
function fromOklab(l: number, a: number, b: number): [number, number, number] {
  const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    toByte(4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S),
    toByte(-1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S),
    toByte(-0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S),
  ]
}
function fromHsl(h: number, sat: number, light: number): [number, number, number] {
  const k = (n: number) => (n + h / 30) % 12
  const a = sat * Math.min(light, 1 - light)
  const f = (n: number) => 255 * (light - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)))
  return [f(0), f(8), f(4)]
}

// Degrees in [0, 360) from a CSS hue: `deg`, `turn`, `rad`, `grad` or a bare number, any sign.
const HUE_UNITS: Record<string, number> = { turn: 360, rad: 180 / Math.PI, grad: 0.9 }
function hueOf(raw: string | undefined): number {
  const deg = (Number.parseFloat(raw ?? '') || 0) * (HUE_UNITS[/[a-z]*$/.exec(raw ?? '')![0]] ?? 1)
  return ((deg % 360) + 360) % 360
}

/**
 * A CSS colour's sRGB channels, parsed the same way on the server and in the browser (hex, `rgb()`,
 * `hsl()`, `oklch()`, `oklab()`), so the contrast text server-renders as it hydrates. Anything else
 * (a colour name) goes through a canvas in the browser.
 */
export function resolveRgb(color: string): [number, number, number] {
  const value = color.trim().toLowerCase()
  const hex = /^#([\da-f]{3,8})$/.exec(value)?.[1]
  if (hex) {
    const full = hex.length <= 4 ? [...hex].map((c) => c + c).join('') : hex
    return [0, 2, 4].map((i) => Number.parseInt(full.slice(i, i + 2), 16)) as [
      number,
      number,
      number,
    ]
  }
  const fn = /^(rgba?|hsla?|oklch|oklab)\(([^)]*)\)$/.exec(value)
  if (fn) {
    const [a, b, c] = fn[2]!.split(/[\s,/]+/).filter(Boolean)
    if (fn[1]!.startsWith('rgb')) return [channel(a, 255), channel(b, 255), channel(c, 255)]
    if (fn[1]!.startsWith('hsl')) return fromHsl(hueOf(a), channel(b, 1), channel(c, 1))
    const l = channel(a, 1)
    if (fn[1] === 'oklab') return fromOklab(l, channel(b, 0.4), channel(c, 0.4))
    const chroma = channel(b, 0.4)
    const hue = (hueOf(c) * Math.PI) / 180
    return fromOklab(l, chroma * Math.cos(hue), chroma * Math.sin(hue))
  }
  if (typeof document === 'undefined') return [128, 128, 128]
  const ctx = document.createElement('canvas').getContext('2d')
  if (!ctx) return [128, 128, 128]
  ctx.fillStyle = color
  return /^#[\da-f]{6}$/i.test(ctx.fillStyle) ? resolveRgb(ctx.fillStyle) : [128, 128, 128]
}

/** WCAG relative luminance. */
function luminance(color: string): number {
  const [R, G, B] = resolveRgb(color).map((c) => {
    const s = c / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * R! + 0.7152 * G! + 0.0722 * B!
}
const DARK_INK = '#18181b'
const LIGHT_INK = '#fafafa'
/**
 * WCAG relative luminance, thresholded to pick the library's own near-black
 * or near-white text token — not pure #000/#fff, so themed contrast text
 * still matches the rest of the design system's ink color.
 */
function pickContrast(color: string): string {
  const own = luminance(color)
  // Whichever ink reads better on it, by WCAG contrast.
  return (own + 0.05) / (luminance(DARK_INK) + 0.05) > (luminance(LIGHT_INK) + 0.05) / (own + 0.05)
    ? DARK_INK
    : LIGHT_INK
}

/** The colours a theme seeds: each brings its hover shade and a readable text colour. */
export const SEEDS = ['primary', 'danger', 'success', 'warning', 'info'] as const

export function seedBlock(token: (typeof SEEDS)[number], seed: string) {
  const contrast = pickContrast(seed)
  // A seeded danger fills buttons as-is; the dark preset's own darker fill
  // (--ui-danger-solid) is only for the default light-red danger.
  const solid = (hover: string) =>
    token === 'danger'
      ? [`--ui-danger-solid: ${seed};`, `--ui-danger-solid-hover: ${hover};`]
      : token === 'info'
        ? [`--ui-info-solid: ${seed};`]
        : []
  const lightHover = `color-mix(in oklch, ${seed} 85%, black)`
  const darkHover = `color-mix(in oklch, ${seed} 85%, white)`
  return {
    root: [
      `--ui-${token}: ${seed};`,
      `--ui-${token}-contrast: ${contrast};`,
      // Light surfaces: darken on hover. The seed itself never flips between
      // schemes (brand hue stays constant) — only the hover mix direction does.
      `--ui-${token}-hover: ${lightHover};`,
      ...solid(lightHover),
    ],
    // Re-declaring seed + contrast (not just -hover) matters: the dark
    // preset's attribute selector has higher specificity than plain `:root`,
    // so without repeating the seed here dark mode would fall back to the
    // library default regardless of the `:root` override.
    dark: [
      `--ui-${token}: ${seed};`,
      `--ui-${token}-contrast: ${contrast};`,
      `--ui-${token}-hover: ${darkHover};`,
      ...solid(darkHover),
    ],
  }
}

const LIGHT_SECTION = "[data-ui-theme~='light']"
const DARK_SECTION = "[data-ui-theme~='dark']"
/**
 * Where a theme's colours go in each scheme. A scoped one follows the page, unless it sits in a
 * section with a scheme of its own (ConfigProvider `colorScheme`), which carries it in its scope.
 * `light` also lands on such a section inside, so its colours come back there.
 */
export function schemeSelectors(scope: string): { light: string; media: string; attr: string } {
  if (scope === ':root')
    return {
      light: ':root',
      media: ":root:not([data-theme='light'])",
      attr: ":root[data-theme='dark']",
    }
  return {
    light: `:where(${scope}) ${LIGHT_SECTION}`,
    media: `:where(:root:not([data-theme='light'])) ${scope}:not(${LIGHT_SECTION})`,
    attr: `:where(:root[data-theme='dark']) ${scope}:not(${LIGHT_SECTION}), ${scope}${DARK_SECTION}, :where(${scope}) ${DARK_SECTION}`,
  }
}

/**
 * Generates a `--ui-*` custom-property override block from seed colors. Only
 * overrides one token per color plus its two derived tokens (-hover via
 * color-mix(), -contrast via computed luminance).
 *
 * `scope` defaults to `:root` (one ConfigProvider at the app root).
 * `ConfigProvider` itself always passes a unique per-instance attribute
 * selector for nested providers, so the theme doesn't leak to the whole page.
 */
export function generateThemeCss(theme: UiTheme, scope: string = ':root'): string {
  const root: string[] = []
  const dark: string[] = []

  for (const token of SEEDS) {
    const seed = theme[token]
    if (!seed || unsafeCss(seed)) continue
    const block = seedBlock(token, seed)
    root.push(...block.root)
    dark.push(...block.dark)
  }
  const colours = [...root]
  if (theme.radius && !unsafeCss(theme.radius)) root.push(`--ui-radius: ${theme.radius};`)
  if (theme.fontSize && !unsafeCss(theme.fontSize)) {
    root.push(`font-size: ${theme.fontSize};`)
    root.push(`--ui-font-size: ${theme.fontSize};`)
  }

  if (root.length === 0) return ''

  const parts = [`${scope} { ${root.join(' ')} }`]
  const at = schemeSelectors(scope)
  // A light section inside gets the colours back (not the size: a relative one would compound).
  if (scope !== ':root' && colours.length) parts.push(`${at.light} { ${colours.join(' ')} }`)
  if (dark.length > 0) {
    // Same dual dark-mode hook as the library's own tokens, plus a section's own scheme.
    parts.push(
      `@media (prefers-color-scheme: dark) { ${at.media} { ${dark.join(' ')} } }`,
      `${at.attr} { ${dark.join(' ')} }`,
    )
  }
  return parts.join('\n')
}

// The seeds and the `ui` classes are the core path. Everything else a theme can say (colours, dark,
// component parts) is its own chunk, fetched the first time a theme asks for it.
/** Whether a theme says more than seeds and `ui` classes. */
export function needsExtras(theme: UiTheme | undefined): boolean {
  if (!theme) return false
  // Built here: a module-level spread stays in every component's bundle.
  const core: readonly string[] = [...SEEDS, 'radius', 'fontSize']
  return Object.entries(theme).some(
    ([key, value]) =>
      !core.includes(key) &&
      value !== undefined &&
      (typeof value !== 'object' ||
        (value !== null && Object.keys(value).some((part) => part !== 'ui'))),
  )
}
