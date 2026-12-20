// What a template ref to each component gives you: `useTemplateRef<SortableExposed>('list')`.
// Derived from the component itself, so it can't drift from what it exposes.
import type { ComponentExposed } from './componentExposed'
import type { TreeNode } from './components/Tree/Tree.vue'
import type { TreeSelectNode } from './components/TreeSelect/TreeSelect.vue'
import type Button from './components/Button/Button.vue'
import type ButtonGroup from './components/ButtonGroup/ButtonGroup.vue'
import type SplitButton from './components/SplitButton/SplitButton.vue'
import type Loader from './components/Loader/Loader.vue'
import type Skeleton from './components/Skeleton/Skeleton.vue'
import type Badge from './components/Badge/Badge.vue'
import type Tag from './components/Tag/Tag.vue'
import type Kbd from './components/Kbd/Kbd.vue'
import type AnimatedNumber from './components/AnimatedNumber/AnimatedNumber.vue'
import type AnimatedText from './components/AnimatedText/AnimatedText.vue'
import type Avatar from './components/Avatar/Avatar.vue'
import type AvatarGroup from './components/AvatarGroup/AvatarGroup.vue'
import type Card from './components/Card/Card.vue'
import type Separator from './components/Separator/Separator.vue'
import type Progress from './components/Progress/Progress.vue'
import type Message from './components/Message/Message.vue'
import type Field from './components/Field/Field.vue'
import type Input from './components/Input/Input.vue'
import type Textarea from './components/Textarea/Textarea.vue'
import type InputNumber from './components/InputNumber/InputNumber.vue'
import type OtpInput from './components/OtpInput/OtpInput.vue'
import type Editable from './components/Editable/Editable.vue'
import type ColorPicker from './components/ColorPicker/ColorPicker.vue'
import type PasswordInput from './components/PasswordInput/PasswordInput.vue'
import type Checkbox from './components/Checkbox/Checkbox.vue'
import type Switch from './components/Switch/Switch.vue'
import type RadioGroup from './components/RadioGroup/RadioGroup.vue'
import type Radio from './components/Radio/Radio.vue'
import type SelectButton from './components/SelectButton/SelectButton.vue'
import type Knob from './components/Knob/Knob.vue'
import type Dial from './components/Dial/Dial.vue'
import type Chip from './components/Chip/Chip.vue'
import type Select from './components/Select/Select.vue'
import type Combobox from './components/Combobox/Combobox.vue'
import type Slider from './components/Slider/Slider.vue'
import type FileUpload from './components/FileUpload/FileUpload.vue'
import type Pagination from './components/Pagination/Pagination.vue'
import type Resizable from './components/Resizable/Resizable.vue'
import type ScrollArea from './components/ScrollArea/ScrollArea.vue'
import type DataTable from './components/DataTable/DataTable.vue'
import type CommandPalette from './components/CommandPalette/CommandPalette.vue'
import type BottomSheet from './components/BottomSheet/BottomSheet.vue'
import type Drawer from './components/Drawer/Drawer.vue'
import type Tabs from './components/Tabs/Tabs.vue'
import type Stepper from './components/Stepper/Stepper.vue'
import type Tour from './components/Tour/Tour.vue'
import type Breadcrumb from './components/Breadcrumb/Breadcrumb.vue'
import type BreadcrumbItem from './components/BreadcrumbItem/BreadcrumbItem.vue'
import type BreadcrumbSeparator from './components/BreadcrumbSeparator/BreadcrumbSeparator.vue'
import type Toolbar from './components/Toolbar/Toolbar.vue'
import type Accordion from './components/Accordion/Accordion.vue'
import type AccordionItem from './components/AccordionItem/AccordionItem.vue'
import type Collapsible from './components/Collapsible/Collapsible.vue'
import type Menu from './components/Menu/Menu.vue'
import type MenuList from './components/MenuList/MenuList.vue'
import type ContextMenu from './components/ContextMenu/ContextMenu.vue'
import type Tooltip from './components/Tooltip/Tooltip.vue'
import type CascadeSelect from './components/CascadeSelect/CascadeSelect.vue'
import type TreeSelect from './components/TreeSelect/TreeSelect.vue'
import type TooltipHost from './components/TooltipHost/TooltipHost.vue'
import type Toaster from './components/Toaster/Toaster.vue'
import type PullToRefresh from './components/PullToRefresh/PullToRefresh.vue'
import type Dock from './components/Dock/Dock.vue'
import type Calendar from './components/Calendar/Calendar.vue'
import type DatePicker from './components/DatePicker/DatePicker.vue'
import type SwipeToReveal from './components/SwipeToReveal/SwipeToReveal.vue'
import type Sortable from './components/Sortable/Sortable.vue'
import type Rating from './components/Rating/Rating.vue'
import type Timeline from './components/Timeline/Timeline.vue'
import type Tree from './components/Tree/Tree.vue'
import type SpeedDial from './components/SpeedDial/SpeedDial.vue'

export type ButtonExposed = ComponentExposed<typeof Button>
export type ButtonGroupExposed = ComponentExposed<typeof ButtonGroup>
export type SplitButtonExposed = ComponentExposed<typeof SplitButton>
export type LoaderExposed = ComponentExposed<typeof Loader>
export type SkeletonExposed = ComponentExposed<typeof Skeleton>
export type BadgeExposed = ComponentExposed<typeof Badge>
export type TagExposed = ComponentExposed<typeof Tag>
export type KbdExposed = ComponentExposed<typeof Kbd>
export type AnimatedNumberExposed = ComponentExposed<typeof AnimatedNumber>
export type AnimatedTextExposed = ComponentExposed<typeof AnimatedText>
export type AvatarExposed = ComponentExposed<typeof Avatar>
export type AvatarGroupExposed = ComponentExposed<typeof AvatarGroup>
export type CardExposed = ComponentExposed<typeof Card>
export type SeparatorExposed = ComponentExposed<typeof Separator>
export type ProgressExposed = ComponentExposed<typeof Progress>
export type MessageExposed = ComponentExposed<typeof Message>
export type FieldExposed = ComponentExposed<typeof Field>
export type InputExposed = ComponentExposed<typeof Input>
export type TextareaExposed = ComponentExposed<typeof Textarea>
export type InputNumberExposed = ComponentExposed<typeof InputNumber>
export type OtpInputExposed = ComponentExposed<typeof OtpInput>
export type EditableExposed = ComponentExposed<typeof Editable>
export type ColorPickerExposed = ComponentExposed<typeof ColorPicker>
export type PasswordInputExposed = ComponentExposed<typeof PasswordInput>
export type CheckboxExposed = ComponentExposed<typeof Checkbox>
export type SwitchExposed = ComponentExposed<typeof Switch>
export type RadioGroupExposed = ComponentExposed<typeof RadioGroup>
export type RadioExposed = ComponentExposed<typeof Radio>
export type SelectButtonExposed = ComponentExposed<typeof SelectButton>
export type KnobExposed = ComponentExposed<typeof Knob>
export type DialExposed = ComponentExposed<typeof Dial>
export type ChipExposed = ComponentExposed<typeof Chip>
export type SelectExposed = ComponentExposed<typeof Select>
export type ComboboxExposed = ComponentExposed<typeof Combobox>
export type SliderExposed = ComponentExposed<typeof Slider>
export type FileUploadExposed = ComponentExposed<typeof FileUpload>
export type PaginationExposed = ComponentExposed<typeof Pagination>
export type ResizableExposed = ComponentExposed<typeof Resizable>
export type ScrollAreaExposed = ComponentExposed<typeof ScrollArea>
export type DataTableExposed = ComponentExposed<typeof DataTable>
export type CommandPaletteExposed = ComponentExposed<typeof CommandPalette>
export type BottomSheetExposed = ComponentExposed<typeof BottomSheet>
export type DrawerExposed = ComponentExposed<typeof Drawer>
export type TabsExposed = ComponentExposed<typeof Tabs>
export type StepperExposed = ComponentExposed<typeof Stepper>
export type TourExposed = ComponentExposed<typeof Tour>
export type BreadcrumbExposed = ComponentExposed<typeof Breadcrumb>
export type BreadcrumbItemExposed = ComponentExposed<typeof BreadcrumbItem>
export type BreadcrumbSeparatorExposed = ComponentExposed<typeof BreadcrumbSeparator>
export type ToolbarExposed = ComponentExposed<typeof Toolbar>
export type AccordionExposed = ComponentExposed<typeof Accordion>
export type AccordionItemExposed = ComponentExposed<typeof AccordionItem>
export type CollapsibleExposed = ComponentExposed<typeof Collapsible>
export type MenuExposed = ComponentExposed<typeof Menu>
export type MenuListExposed = ComponentExposed<typeof MenuList>
export type ContextMenuExposed = ComponentExposed<typeof ContextMenu>
export type TooltipExposed = ComponentExposed<typeof Tooltip>
export type CascadeSelectExposed = ComponentExposed<typeof CascadeSelect>
export type TreeSelectExposed<T extends TreeSelectNode = TreeSelectNode> = ComponentExposed<
  typeof TreeSelect<T>
>
export type TooltipHostExposed = ComponentExposed<typeof TooltipHost>
export type ToasterExposed = ComponentExposed<typeof Toaster>
export type PullToRefreshExposed = ComponentExposed<typeof PullToRefresh>
export type DockExposed = ComponentExposed<typeof Dock>
export type CalendarExposed = ComponentExposed<typeof Calendar>
export type DatePickerExposed = ComponentExposed<typeof DatePicker>
export type SwipeToRevealExposed = ComponentExposed<typeof SwipeToReveal>
export type SortableExposed = ComponentExposed<typeof Sortable>
export type RatingExposed = ComponentExposed<typeof Rating>
export type TimelineExposed = ComponentExposed<typeof Timeline>
export type TreeExposed<T extends TreeNode = TreeNode> = ComponentExposed<typeof Tree<T>>
export type SpeedDialExposed = ComponentExposed<typeof SpeedDial>
