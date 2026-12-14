import { defineComponent, h } from 'vue'
import type { Component } from 'vue'
import PhPaletteSvg from '@phosphor-icons/core/assets/regular/palette.svg?raw'
import PhPencilRulerSvg from '@phosphor-icons/core/assets/regular/pencil-ruler.svg?raw'
import PhMagicWandSvg from '@phosphor-icons/core/assets/regular/magic-wand.svg?raw'
import PhTextboxSvg from '@phosphor-icons/core/assets/regular/textbox.svg?raw'
import PhArrowsClockwiseSvg from '@phosphor-icons/core/assets/regular/arrows-clockwise.svg?raw'
import PhArrowsOutLineHorizontalSvg from '@phosphor-icons/core/assets/regular/arrows-out-line-horizontal.svg?raw'
import PhChartBarSvg from '@phosphor-icons/core/assets/regular/chart-bar.svg?raw'
import PhBellSvg from '@phosphor-icons/core/assets/regular/bell.svg?raw'
import PhBrowsersSvg from '@phosphor-icons/core/assets/regular/browsers.svg?raw'
import PhCalendarBlankSvg from '@phosphor-icons/core/assets/regular/calendar-blank.svg?raw'
import PhCalendarDotsSvg from '@phosphor-icons/core/assets/regular/calendar-dots.svg?raw'
import PhCaretCircleDownSvg from '@phosphor-icons/core/assets/regular/caret-circle-down.svg?raw'
import PhCaretDownSvg from '@phosphor-icons/core/assets/regular/caret-down.svg?raw'
import PhCardsSvg from '@phosphor-icons/core/assets/regular/cards.svg?raw'
import PhChatCenteredTextSvg from '@phosphor-icons/core/assets/regular/chat-centered-text.svg?raw'
import PhCheckSquareSvg from '@phosphor-icons/core/assets/regular/check-square.svg?raw'
import PhCircleNotchSvg from '@phosphor-icons/core/assets/regular/circle-notch.svg?raw'
import PhCommandSvg from '@phosphor-icons/core/assets/regular/command.svg?raw'
import PhCompassSvg from '@phosphor-icons/core/assets/regular/compass.svg?raw'
import PhCursorClickSvg from '@phosphor-icons/core/assets/regular/cursor-click.svg?raw'
import PhDiceFiveSvg from '@phosphor-icons/core/assets/regular/dice-five.svg?raw'
import PhDotsNineSvg from '@phosphor-icons/core/assets/regular/dots-nine.svg?raw'
import PhDotsSixVerticalSvg from '@phosphor-icons/core/assets/regular/dots-six-vertical.svg?raw'
import PhDotsThreeOutlineSvg from '@phosphor-icons/core/assets/regular/dots-three-outline.svg?raw'
import PhFlowArrowSvg from '@phosphor-icons/core/assets/regular/flow-arrow.svg?raw'
import PhGaugeSvg from '@phosphor-icons/core/assets/regular/gauge.svg?raw'
import PhSpeedometerSvg from '@phosphor-icons/core/assets/regular/speedometer.svg?raw'
import PhGearSixSvg from '@phosphor-icons/core/assets/regular/gear-six.svg?raw'
import PhHandSwipeLeftSvg from '@phosphor-icons/core/assets/regular/hand-swipe-left.svg?raw'
import PhHashSvg from '@phosphor-icons/core/assets/regular/hash.svg?raw'
import PhIdentificationCardSvg from '@phosphor-icons/core/assets/regular/identification-card.svg?raw'
import PhKeySvg from '@phosphor-icons/core/assets/regular/key.svg?raw'
import PhLayoutSvg from '@phosphor-icons/core/assets/regular/layout.svg?raw'
import PhListBulletsSvg from '@phosphor-icons/core/assets/regular/list-bullets.svg?raw'
import PhListChecksSvg from '@phosphor-icons/core/assets/regular/list-checks.svg?raw'
import PhListDashesSvg from '@phosphor-icons/core/assets/regular/list-dashes.svg?raw'
import PhListMagnifyingGlassSvg from '@phosphor-icons/core/assets/regular/list-magnifying-glass.svg?raw'
import PhMinusSvg from '@phosphor-icons/core/assets/regular/minus.svg?raw'
import PhNumberCircleOneSvg from '@phosphor-icons/core/assets/regular/number-circle-one.svg?raw'
import PhPaintBrushSvg from '@phosphor-icons/core/assets/regular/paint-brush.svg?raw'
import PhPencilSimpleLineSvg from '@phosphor-icons/core/assets/regular/pencil-simple-line.svg?raw'
import PhPlusSvg from '@phosphor-icons/core/assets/regular/plus.svg?raw'
import PhPushPinSvg from '@phosphor-icons/core/assets/regular/push-pin.svg?raw'
import PhQuestionSvg from '@phosphor-icons/core/assets/regular/question.svg?raw'
import PhRadioButtonSvg from '@phosphor-icons/core/assets/regular/radio-button.svg?raw'
import PhRectangleSvg from '@phosphor-icons/core/assets/regular/rectangle.svg?raw'
import PhRowsSvg from '@phosphor-icons/core/assets/regular/rows.svg?raw'
import PhScrollSvg from '@phosphor-icons/core/assets/regular/scroll.svg?raw'
import PhSparkleSvg from '@phosphor-icons/core/assets/regular/sparkle.svg?raw'
import PhWaveSineSvg from '@phosphor-icons/core/assets/regular/wave-sine.svg?raw'
import PhSelectionSvg from '@phosphor-icons/core/assets/regular/selection.svg?raw'
import PhSidebarSvg from '@phosphor-icons/core/assets/regular/sidebar.svg?raw'
import PhSignpostSvg from '@phosphor-icons/core/assets/regular/signpost.svg?raw'
import PhSlidersHorizontalSvg from '@phosphor-icons/core/assets/regular/sliders-horizontal.svg?raw'
import PhSpinnerGapSvg from '@phosphor-icons/core/assets/regular/spinner-gap.svg?raw'
import PhSquareHalfBottomSvg from '@phosphor-icons/core/assets/regular/square-half-bottom.svg?raw'
import PhSquaresFourSvg from '@phosphor-icons/core/assets/regular/squares-four.svg?raw'
import PhStackSimpleSvg from '@phosphor-icons/core/assets/regular/stack-simple.svg?raw'
import PhStarSvg from '@phosphor-icons/core/assets/regular/star.svg?raw'
import PhTableSvg from '@phosphor-icons/core/assets/regular/table.svg?raw'
import PhTabsSvg from '@phosphor-icons/core/assets/regular/tabs.svg?raw'
import PhTagSvg from '@phosphor-icons/core/assets/regular/tag.svg?raw'
import PhTagSimpleSvg from '@phosphor-icons/core/assets/regular/tag-simple.svg?raw'
import PhTextAaSvg from '@phosphor-icons/core/assets/regular/text-aa.svg?raw'
import PhTextTSvg from '@phosphor-icons/core/assets/regular/text-t.svg?raw'
import PhToggleRightSvg from '@phosphor-icons/core/assets/regular/toggle-right.svg?raw'
import PhTreeStructureSvg from '@phosphor-icons/core/assets/regular/tree-structure.svg?raw'
import PhUploadSimpleSvg from '@phosphor-icons/core/assets/regular/upload-simple.svg?raw'
import PhUserSvg from '@phosphor-icons/core/assets/regular/user.svg?raw'
import PhUsersThreeSvg from '@phosphor-icons/core/assets/regular/users-three.svg?raw'
import PhWarningCircleSvg from '@phosphor-icons/core/assets/regular/warning-circle.svg?raw'
import PhCaretUpDownSvg from '@phosphor-icons/core/assets/regular/caret-up-down.svg?raw'

// Regular weight only, from the plain SVGs: each @phosphor-icons/vue component carries all six
// weights, and the sidebar's ~70 icons are in the first paint.
function regular(svg: string): Component {
  const inner = svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '')
  return defineComponent({
    props: { size: { type: [Number, String], default: '1em' } },
    setup: (props) => () =>
      h('svg', {
        xmlns: 'http://www.w3.org/2000/svg',
        viewBox: '0 0 256 256',
        width: props.size,
        height: props.size,
        fill: 'currentColor',
        innerHTML: inner,
      }),
  })
}

const PhPalette = regular(PhPaletteSvg)
const PhPencilRuler = regular(PhPencilRulerSvg)
const PhMagicWand = regular(PhMagicWandSvg)
const PhTextbox = regular(PhTextboxSvg)
const PhArrowsClockwise = regular(PhArrowsClockwiseSvg)
const PhArrowsOutLineHorizontal = regular(PhArrowsOutLineHorizontalSvg)
const PhBell = regular(PhBellSvg)
const PhBrowsers = regular(PhBrowsersSvg)
const PhCalendarBlank = regular(PhCalendarBlankSvg)
const PhCalendarDots = regular(PhCalendarDotsSvg)
const PhCaretCircleDown = regular(PhCaretCircleDownSvg)
const PhCaretDown = regular(PhCaretDownSvg)
const PhCards = regular(PhCardsSvg)
const PhChatCenteredText = regular(PhChatCenteredTextSvg)
const PhCheckSquare = regular(PhCheckSquareSvg)
const PhCircleNotch = regular(PhCircleNotchSvg)
const PhCommand = regular(PhCommandSvg)
const PhCompass = regular(PhCompassSvg)
const PhCursorClick = regular(PhCursorClickSvg)
const PhDiceFive = regular(PhDiceFiveSvg)
const PhDotsNine = regular(PhDotsNineSvg)
const PhDotsSixVertical = regular(PhDotsSixVerticalSvg)
const PhDotsThreeOutline = regular(PhDotsThreeOutlineSvg)
const PhFlowArrow = regular(PhFlowArrowSvg)
const PhGauge = regular(PhGaugeSvg)
const PhSpeedometer = regular(PhSpeedometerSvg)
const PhGearSix = regular(PhGearSixSvg)
const PhHandSwipeLeft = regular(PhHandSwipeLeftSvg)
const PhHash = regular(PhHashSvg)
const PhIdentificationCard = regular(PhIdentificationCardSvg)
const PhKey = regular(PhKeySvg)
const PhLayout = regular(PhLayoutSvg)
const PhListBullets = regular(PhListBulletsSvg)
const PhListChecks = regular(PhListChecksSvg)
const PhListDashes = regular(PhListDashesSvg)
const PhListMagnifyingGlass = regular(PhListMagnifyingGlassSvg)
const PhMinus = regular(PhMinusSvg)
const PhNumberCircleOne = regular(PhNumberCircleOneSvg)
const PhPaintBrush = regular(PhPaintBrushSvg)
const PhPencilSimpleLine = regular(PhPencilSimpleLineSvg)
const PhPlus = regular(PhPlusSvg)
const PhPushPin = regular(PhPushPinSvg)
const PhQuestion = regular(PhQuestionSvg)
const PhRadioButton = regular(PhRadioButtonSvg)
const PhRectangle = regular(PhRectangleSvg)
const PhRows = regular(PhRowsSvg)
const PhScroll = regular(PhScrollSvg)
const PhSparkle = regular(PhSparkleSvg)
const PhWaveSine = regular(PhWaveSineSvg)
const PhSelection = regular(PhSelectionSvg)
const PhSidebar = regular(PhSidebarSvg)
const PhSignpost = regular(PhSignpostSvg)
const PhSlidersHorizontal = regular(PhSlidersHorizontalSvg)
const PhSpinnerGap = regular(PhSpinnerGapSvg)
const PhSquareHalfBottom = regular(PhSquareHalfBottomSvg)
const PhSquaresFour = regular(PhSquaresFourSvg)
const PhStackSimple = regular(PhStackSimpleSvg)
const PhStar = regular(PhStarSvg)
const PhTable = regular(PhTableSvg)
const PhTabs = regular(PhTabsSvg)
const PhTag = regular(PhTagSvg)
const PhChartBar = regular(PhChartBarSvg)
const PhTagSimple = regular(PhTagSimpleSvg)
const PhTextAa = regular(PhTextAaSvg)
const PhTextT = regular(PhTextTSvg)
const PhToggleRight = regular(PhToggleRightSvg)
const PhTreeStructure = regular(PhTreeStructureSvg)
const PhUploadSimple = regular(PhUploadSimpleSvg)
const PhUser = regular(PhUserSvg)
const PhUsersThree = regular(PhUsersThreeSvg)
const PhWarningCircle = regular(PhWarningCircleSvg)
const PhCaretUpDown = regular(PhCaretUpDownSvg)

// An outlined icon per component in the sidebar, by what it is rather than how it's built.
export const componentIcons: Record<string, Component> = {
  ConfigProvider: PhGearSix,
  Button: PhCursorClick,
  ButtonGroup: PhSquaresFour,
  SplitButton: PhCaretCircleDown,
  Toolbar: PhDotsThreeOutline,
  SpeedDial: PhPlus,
  Dial: PhGauge,
  SelectButton: PhSelection,
  Input: PhTextT,
  Textarea: PhTextAa,
  InputNumber: PhHash,
  OtpInput: PhDotsNine,
  PasswordInput: PhKey,
  Editable: PhPencilSimpleLine,
  ColorPicker: PhPaintBrush,
  Checkbox: PhCheckSquare,
  Radio: PhRadioButton,
  RadioGroup: PhListBullets,
  Switch: PhToggleRight,
  Slider: PhSlidersHorizontal,
  Knob: PhDiceFive,
  Field: PhIdentificationCard,
  DatePicker: PhCalendarDots,
  Calendar: PhCalendarBlank,
  FileUpload: PhUploadSimple,
  Rating: PhStar,
  Select: PhCaretDown,
  Combobox: PhListMagnifyingGlass,
  CascadeSelect: PhFlowArrow,
  Tree: PhTreeStructure,
  TreeSelect: PhCaretUpDown,
  Dialog: PhBrowsers,
  Drawer: PhSidebar,
  Popover: PhChatCenteredText,
  Tooltip: PhQuestion,
  BottomSheet: PhSquareHalfBottom,
  ContextMenu: PhListDashes,
  CommandPalette: PhCommand,
  Tour: PhCompass,
  Menu: PhListChecks,
  MenuList: PhRows,
  Tabs: PhTabs,
  Stepper: PhNumberCircleOne,
  Breadcrumb: PhSignpost,
  Toaster: PhBell,
  Message: PhWarningCircle,
  Progress: PhCircleNotch,
  Loader: PhSpinnerGap,
  Skeleton: PhRectangle,
  DataTable: PhTable,
  Pagination: PhDotsThreeOutline,
  Card: PhCards,
  Avatar: PhUser,
  AvatarGroup: PhUsersThree,
  Badge: PhPushPin,
  Tag: PhTag,
  Chart: PhChartBar,
  Chip: PhTagSimple,
  Kbd: PhCommand,
  AnimatedNumber: PhHash,
  AnimatedText: PhTextAa,
  Timeline: PhStackSimple,
  Accordion: PhListBullets,
  Collapsible: PhCaretDown,
  Separator: PhMinus,
  Resizable: PhArrowsOutLineHorizontal,
  ScrollArea: PhScroll,
  SwipeToReveal: PhHandSwipeLeft,
  PullToRefresh: PhArrowsClockwise,
  Dock: PhLayout,
  Sortable: PhDotsSixVertical,
  // Guides with an icon: the AI agent skill, Benchmarks and the theme builder are unlike the rest, and Motion, Forms, Theming and Agent UI, as in the mode switcher.
  'guide:guide-skill': PhSparkle,
  'guide:guide-benchmarks': PhSpeedometer,
  'guide:motion-overview': PhWaveSine,
  'guide:charts-overview': PhChartBar,
  'guide:forms-overview': PhTextbox,
  'guide:theming-overview': PhPalette,
  'guide:theming-builder': PhPencilRuler,
  'guide:agent-overview': PhMagicWand,
}
