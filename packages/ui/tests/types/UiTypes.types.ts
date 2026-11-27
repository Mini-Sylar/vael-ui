// Type tests for the exported `ui` types: checked by `pnpm typecheck`, never run.
// Each <Name>Ui must equal the component's own `ui` prop, so the theme and the props can't drift.
import type { ComponentProps } from 'vue-component-type-helpers'
import type * as Ui from '../../src/theme'

import type Button from '../../src/components/Button/Button.vue'
import type ButtonGroup from '../../src/components/ButtonGroup/ButtonGroup.vue'
import type SplitButton from '../../src/components/SplitButton/SplitButton.vue'
import type Loader from '../../src/components/Loader/Loader.vue'
import type Skeleton from '../../src/components/Skeleton/Skeleton.vue'
import type Badge from '../../src/components/Badge/Badge.vue'
import type Tag from '../../src/components/Tag/Tag.vue'
import type Kbd from '../../src/components/Kbd/Kbd.vue'
import type AnimatedNumber from '../../src/components/AnimatedNumber/AnimatedNumber.vue'
import type AnimatedText from '../../src/components/AnimatedText/AnimatedText.vue'
import type Avatar from '../../src/components/Avatar/Avatar.vue'
import type AvatarGroup from '../../src/components/AvatarGroup/AvatarGroup.vue'
import type Card from '../../src/components/Card/Card.vue'
import type Dialog from '../../src/components/Dialog/Dialog.vue'
import type Separator from '../../src/components/Separator/Separator.vue'
import type Progress from '../../src/components/Progress/Progress.vue'
import type Message from '../../src/components/Message/Message.vue'
import type Field from '../../src/components/Field/Field.vue'
import type Input from '../../src/components/Input/Input.vue'
import type InputNumber from '../../src/components/InputNumber/InputNumber.vue'
import type Editable from '../../src/components/Editable/Editable.vue'
import type ColorPicker from '../../src/components/ColorPicker/ColorPicker.vue'
import type OtpInput from '../../src/components/OtpInput/OtpInput.vue'
import type PasswordInput from '../../src/components/PasswordInput/PasswordInput.vue'
import type Textarea from '../../src/components/Textarea/Textarea.vue'
import type Checkbox from '../../src/components/Checkbox/Checkbox.vue'
import type Switch from '../../src/components/Switch/Switch.vue'
import type RadioGroup from '../../src/components/RadioGroup/RadioGroup.vue'
import type Radio from '../../src/components/Radio/Radio.vue'
import type SelectButton from '../../src/components/SelectButton/SelectButton.vue'
import type Tabs from '../../src/components/Tabs/Tabs.vue'
import type Stepper from '../../src/components/Stepper/Stepper.vue'
import type Breadcrumb from '../../src/components/Breadcrumb/Breadcrumb.vue'
import type BreadcrumbItem from '../../src/components/BreadcrumbItem/BreadcrumbItem.vue'
import type BreadcrumbSeparator from '../../src/components/BreadcrumbSeparator/BreadcrumbSeparator.vue'
import type Toolbar from '../../src/components/Toolbar/Toolbar.vue'
import type Accordion from '../../src/components/Accordion/Accordion.vue'
import type AccordionItem from '../../src/components/AccordionItem/AccordionItem.vue'
import type Collapsible from '../../src/components/Collapsible/Collapsible.vue'
import type BottomSheet from '../../src/components/BottomSheet/BottomSheet.vue'
import type PullToRefresh from '../../src/components/PullToRefresh/PullToRefresh.vue'
import type Popover from '../../src/components/Popover/Popover.vue'
import type Menu from '../../src/components/Menu/Menu.vue'
import type MenuList from '../../src/components/MenuList/MenuList.vue'
import type Tooltip from '../../src/components/Tooltip/Tooltip.vue'
import type Knob from '../../src/components/Knob/Knob.vue'
import type Dial from '../../src/components/Dial/Dial.vue'
import type CascadeSelect from '../../src/components/CascadeSelect/CascadeSelect.vue'
import type Select from '../../src/components/Select/Select.vue'
import type Combobox from '../../src/components/Combobox/Combobox.vue'
import type Slider from '../../src/components/Slider/Slider.vue'
import type Chip from '../../src/components/Chip/Chip.vue'
import type FileUpload from '../../src/components/FileUpload/FileUpload.vue'
import type Pagination from '../../src/components/Pagination/Pagination.vue'
import type Resizable from '../../src/components/Resizable/Resizable.vue'
import type ScrollArea from '../../src/components/ScrollArea/ScrollArea.vue'
import type TreeSelect from '../../src/components/TreeSelect/TreeSelect.vue'
import type Tree from '../../src/components/Tree/Tree.vue'
import type Dock from '../../src/components/Dock/Dock.vue'
import type Calendar from '../../src/components/Calendar/Calendar.vue'
import type DatePicker from '../../src/components/DatePicker/DatePicker.vue'
import type ContextMenu from '../../src/components/ContextMenu/ContextMenu.vue'
import type SpeedDial from '../../src/components/SpeedDial/SpeedDial.vue'
import type SwipeToReveal from '../../src/components/SwipeToReveal/SwipeToReveal.vue'
import type CommandPalette from '../../src/components/CommandPalette/CommandPalette.vue'
import type Tour from '../../src/components/Tour/Tour.vue'
import type Sortable from '../../src/components/Sortable/Sortable.vue'
import type Rating from '../../src/components/Rating/Rating.vue'
import type Timeline from '../../src/components/Timeline/Timeline.vue'
import type Toaster from '../../src/components/Toaster/Toaster.vue'
import type DataTable from '../../src/components/DataTable/DataTable.vue'

type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false
type PropUi<C> = NonNullable<ComponentProps<C> extends { ui?: infer U } ? U : never>

export const uiTypesMatchProps: {
  Button: Equal<PropUi<typeof Button>, Ui.ButtonUi>
  ButtonGroup: Equal<PropUi<typeof ButtonGroup>, Ui.ButtonGroupUi>
  SplitButton: Equal<PropUi<typeof SplitButton>, Ui.SplitButtonUi>
  Loader: Equal<PropUi<typeof Loader>, Ui.LoaderUi>
  Skeleton: Equal<PropUi<typeof Skeleton>, Ui.SkeletonUi>
  Badge: Equal<PropUi<typeof Badge>, Ui.BadgeUi>
  Tag: Equal<PropUi<typeof Tag>, Ui.TagUi>
  Kbd: Equal<PropUi<typeof Kbd>, Ui.KbdUi>
  AnimatedNumber: Equal<PropUi<typeof AnimatedNumber>, Ui.AnimatedNumberUi>
  AnimatedText: Equal<PropUi<typeof AnimatedText>, Ui.AnimatedTextUi>
  Avatar: Equal<PropUi<typeof Avatar>, Ui.AvatarUi>
  AvatarGroup: Equal<PropUi<typeof AvatarGroup>, Ui.AvatarGroupUi>
  Card: Equal<PropUi<typeof Card>, Ui.CardUi>
  Dialog: Equal<PropUi<typeof Dialog>, Ui.DialogUi>
  Separator: Equal<PropUi<typeof Separator>, Ui.SeparatorUi>
  Progress: Equal<PropUi<typeof Progress>, Ui.ProgressUi>
  Message: Equal<PropUi<typeof Message>, Ui.MessageUi>
  Field: Equal<PropUi<typeof Field>, Ui.FieldUi>
  Input: Equal<PropUi<typeof Input>, Ui.InputUi>
  InputNumber: Equal<PropUi<typeof InputNumber>, Ui.InputNumberUi>
  Editable: Equal<PropUi<typeof Editable>, Ui.EditableUi>
  ColorPicker: Equal<PropUi<typeof ColorPicker>, Ui.ColorPickerUi>
  OtpInput: Equal<PropUi<typeof OtpInput>, Ui.OtpInputUi>
  PasswordInput: Equal<PropUi<typeof PasswordInput>, Ui.PasswordInputUi>
  Textarea: Equal<PropUi<typeof Textarea>, Ui.TextareaUi>
  Checkbox: Equal<PropUi<typeof Checkbox>, Ui.CheckboxUi>
  Switch: Equal<PropUi<typeof Switch>, Ui.SwitchUi>
  RadioGroup: Equal<PropUi<typeof RadioGroup>, Ui.RadioGroupUi>
  Radio: Equal<PropUi<typeof Radio>, Ui.RadioUi>
  SelectButton: Equal<PropUi<typeof SelectButton>, Ui.SelectButtonUi>
  Tabs: Equal<PropUi<typeof Tabs>, Ui.TabsUi>
  Stepper: Equal<PropUi<typeof Stepper>, Ui.StepperUi>
  Breadcrumb: Equal<PropUi<typeof Breadcrumb>, Ui.BreadcrumbUi>
  BreadcrumbItem: Equal<PropUi<typeof BreadcrumbItem>, Ui.BreadcrumbItemUi>
  BreadcrumbSeparator: Equal<PropUi<typeof BreadcrumbSeparator>, Ui.BreadcrumbSeparatorUi>
  Toolbar: Equal<PropUi<typeof Toolbar>, Ui.ToolbarUi>
  Accordion: Equal<PropUi<typeof Accordion>, Ui.AccordionUi>
  AccordionItem: Equal<PropUi<typeof AccordionItem>, Ui.AccordionItemUi>
  Collapsible: Equal<PropUi<typeof Collapsible>, Ui.CollapsibleUi>
  BottomSheet: Equal<PropUi<typeof BottomSheet>, Ui.BottomSheetUi>
  PullToRefresh: Equal<PropUi<typeof PullToRefresh>, Ui.PullToRefreshUi>
  Popover: Equal<PropUi<typeof Popover>, Ui.PopoverUi>
  Menu: Equal<PropUi<typeof Menu>, Ui.MenuUi>
  MenuList: Equal<PropUi<typeof MenuList>, Ui.MenuListUi>
  Tooltip: Equal<PropUi<typeof Tooltip>, Ui.TooltipUi>
  Knob: Equal<PropUi<typeof Knob>, Ui.KnobUi>
  Dial: Equal<PropUi<typeof Dial>, Ui.DialUi>
  CascadeSelect: Equal<PropUi<typeof CascadeSelect>, Ui.CascadeSelectUi>
  Select: Equal<PropUi<typeof Select>, Ui.SelectUi>
  Combobox: Equal<PropUi<typeof Combobox>, Ui.ComboboxUi>
  Slider: Equal<PropUi<typeof Slider>, Ui.SliderUi>
  Chip: Equal<PropUi<typeof Chip>, Ui.ChipUi>
  FileUpload: Equal<PropUi<typeof FileUpload>, Ui.FileUploadUi>
  Pagination: Equal<PropUi<typeof Pagination>, Ui.PaginationUi>
  Resizable: Equal<PropUi<typeof Resizable>, Ui.ResizableUi>
  ScrollArea: Equal<PropUi<typeof ScrollArea>, Ui.ScrollAreaUi>
  TreeSelect: Equal<PropUi<typeof TreeSelect>, Ui.TreeSelectUi>
  Tree: Equal<PropUi<typeof Tree>, Ui.TreeUi>
  Dock: Equal<PropUi<typeof Dock>, Ui.DockUi>
  Calendar: Equal<PropUi<typeof Calendar>, Ui.CalendarUi>
  DatePicker: Equal<PropUi<typeof DatePicker>, Ui.DatePickerUi>
  ContextMenu: Equal<PropUi<typeof ContextMenu>, Ui.ContextMenuUi>
  SpeedDial: Equal<PropUi<typeof SpeedDial>, Ui.SpeedDialUi>
  SwipeToReveal: Equal<PropUi<typeof SwipeToReveal>, Ui.SwipeToRevealUi>
  CommandPalette: Equal<PropUi<typeof CommandPalette>, Ui.CommandPaletteUi>
  Tour: Equal<PropUi<typeof Tour>, Ui.TourUi>
  Sortable: Equal<PropUi<typeof Sortable>, Ui.SortableUi>
  Rating: Equal<PropUi<typeof Rating>, Ui.RatingUi>
  Timeline: Equal<PropUi<typeof Timeline>, Ui.TimelineUi>
  Toaster: Equal<PropUi<typeof Toaster>, Ui.ToasterUi>
  DataTable: Equal<PropUi<typeof DataTable>, Ui.DataTableUi>
} = {
  Button: true,
  ButtonGroup: true,
  SplitButton: true,
  Loader: true,
  Skeleton: true,
  Badge: true,
  Tag: true,
  Kbd: true,
  AnimatedNumber: true,
  AnimatedText: true,
  Avatar: true,
  AvatarGroup: true,
  Card: true,
  Dialog: true,
  Separator: true,
  Progress: true,
  Message: true,
  Field: true,
  Input: true,
  InputNumber: true,
  Editable: true,
  ColorPicker: true,
  OtpInput: true,
  PasswordInput: true,
  Textarea: true,
  Checkbox: true,
  Switch: true,
  RadioGroup: true,
  Radio: true,
  SelectButton: true,
  Tabs: true,
  Stepper: true,
  Breadcrumb: true,
  BreadcrumbItem: true,
  BreadcrumbSeparator: true,
  Toolbar: true,
  Accordion: true,
  AccordionItem: true,
  Collapsible: true,
  BottomSheet: true,
  PullToRefresh: true,
  Popover: true,
  Menu: true,
  MenuList: true,
  Tooltip: true,
  Knob: true,
  Dial: true,
  CascadeSelect: true,
  Select: true,
  Combobox: true,
  Slider: true,
  Chip: true,
  FileUpload: true,
  Pagination: true,
  Resizable: true,
  ScrollArea: true,
  TreeSelect: true,
  Tree: true,
  Dock: true,
  Calendar: true,
  DatePicker: true,
  ContextMenu: true,
  SpeedDial: true,
  SwipeToReveal: true,
  CommandPalette: true,
  Tour: true,
  Sortable: true,
  Rating: true,
  Timeline: true,
  Toaster: true,
  DataTable: true,
}

// A wrong part name is an error.
// @ts-expect-error 'triggr' is not a Select part
export const typo: Ui.SelectUi = { triggr: 'x' }
export const select = { trigger: 'h-9', panel: { class: 'shadow-lg' } } satisfies Ui.SelectUi
