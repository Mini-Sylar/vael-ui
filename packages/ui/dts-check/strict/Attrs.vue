<template>
  <!-- Every component takes an id, listeners and aria attributes under strict templates. -->
  <ConfigProvider id="a" @click="noop">
    <Accordion id="a" @click="noop" @keydown="onKey">
      <AccordionItem id="a" value="one" title="One" @click="noop">Body</AccordionItem>
    </Accordion>
    <AnimatedNumber id="a" :value="1" @click="noop" />
    <AnimatedText id="a" value="Saved" @click="noop" />
    <Avatar id="a" name="Alex Morgan" @click="noop" />
    <AvatarGroup id="a" @click="noop" />
    <Badge id="a" @click="noop" />
    <BottomSheet id="a" @click="noop" />
    <Breadcrumb id="a" aria-label="Trail" @click="noop">
      <BreadcrumbItem id="a" as="a" href="/docs" @click="noop">Docs</BreadcrumbItem>
      <BreadcrumbItem :as="RouterLinkStub" to="/docs" replace>Docs</BreadcrumbItem>
      <BreadcrumbSeparator id="a" @click="noop" />
    </Breadcrumb>
    <Button id="a" aria-label="Save" @click="noop" @keydown="onKey" @focus="noop">Save</Button>
    <Button as="a" href="/docs" target="_blank" rel="noopener">Docs</Button>
    <Button :as="RouterLinkStub" to="/docs">Docs</Button>
    <ButtonGroup id="a" @click="noop" />
    <Calendar id="a" @click="noop" />
    <Card id="a" as="a" href="/docs" @click="noop" />
    <CascadeSelect id="a" form="f" :items="[]" @click="noop" />
    <Checkbox id="a" form="f" @click="noop" @focus="noop" />
    <Chip id="a" @click="noop" />
    <Collapsible id="a" @click="noop" />
    <ColorPicker id="a" @click="noop" />
    <Combobox id="a" :items="[]" autocomplete="email" maxlength="40" @click="noop" @blur="noop" />
    <CommandPalette id="a" :items="[]" @click="noop" />
    <ContextMenu id="a" :items="[]" @click="noop" />
    <DataTable id="a" :data="[]" row-key="id" @click="noop" />
    <DatePicker id="a" autocomplete="bday" @click="noop" />
    <Dial id="a" @click="noop" />
    <Dialog id="a" aria-describedby="b" @click="noop" />
    <Dock id="a" :items="[]" @click="noop" />
    <Drawer id="a" @click="noop" />
    <Editable id="a" @click="noop" />
    <Field id="a" @click="noop" />
    <FileUpload id="a" @click="noop" />
    <Input
      id="a"
      autocomplete="email"
      inputmode="email"
      maxlength="80"
      @click="noop"
      @paste="noop"
    />
    <InputNumber id="a" form="f" @click="noop" />
    <Kbd id="a" @click="noop" />
    <Knob id="a" @click="noop" />
    <Loader id="a" @click="noop" />
    <Menu id="a" :items="[]" @click="noop" />
    <MenuList id="a" :items="[]" @click="noop" />
    <Message id="a" @click="noop" />
    <OtpInput id="a" @click="noop" />
    <Pagination id="a" :total="10" @click="noop" />
    <PasswordInput id="a" @click="noop" />
    <Popover id="a" @click="noop" />
    <Progress id="a" @click="noop" />
    <PullToRefresh id="a" :on-refresh="noop" @click="noop" />
    <RadioGroup id="a" @click="noop">
      <Radio id="a" value="one" @click="noop" />
    </RadioGroup>
    <Rating id="a" @click="noop" />
    <Resizable id="a" :size="200" @click="noop" />
    <ScrollArea id="a" @click="noop" />
    <Select id="a" form="f" :items="[]" @click="noop" @keydown="onKey" />
    <SelectButton id="a" :items="[]" @click="noop" />
    <Separator id="a" @click="noop" />
    <Skeleton id="a" @click="noop" />
    <Slider id="a" form="f" aria-label="Volume" @click="noop" />
    <Sortable
      id="a"
      :items="[]"
      item-key="id"
      @click="noop"
      @drag-start="held = $event"
      @drag-end="held = null"
    />
    <SpeedDial id="a" :items="[]" @click="noop" />
    <SplitButton id="a" :items="[]" @click="noop">Save</SplitButton>
    <Stepper id="a" :items="[]" @click="noop" />
    <SwipeToReveal id="a" @click="noop" />
    <Switch id="a" @click="noop" />
    <Tabs id="a" active="one" :items="['one']" @click="noop" />
    <Tag id="a" @click="noop" />
    <Textarea id="a" maxlength="200" @click="noop" @paste="noop" />
    <Timeline id="a" :items="[]" @click="noop" />
    <Toaster id="a" aria-label="Alerts" />
    <Toolbar id="a" @click="noop" />
    <Tooltip id="a" @click="noop" />
    <TooltipHost id="a" />
    <Tour id="a" :steps="[]" @click="noop" />
    <Tree id="a" :items="[]" @click="noop" />
    <TreeSelect id="a" form="f" :items="[]" @click="noop" />
    <!-- Each suggestion works where it lands, so the rest are errors. -->
    <!-- @vue-expect-error a Select is not a link -->
    <Select :items="[]" href="/docs" />
    <!-- @vue-expect-error a Dialog posts nothing -->
    <Dialog form="f" />
    <!-- @vue-expect-error microdata is the app's to allow -->
    <Input itemprop="name" />
    <!-- @vue-expect-error text entry means nothing on a Button -->
    <Button placeholder="Save" />
  </ConfigProvider>
</template>

<script setup lang="ts">
import { defineComponent, h, ref } from 'vue'
// motion-v adds its own onDragStart to every element; Sortable's drag-start must still win.
import 'motion-v'
import {
  Accordion,
  AccordionItem,
  AnimatedNumber,
  AnimatedText,
  Avatar,
  AvatarGroup,
  Badge,
  BottomSheet,
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbSeparator,
  Button,
  ButtonGroup,
  Calendar,
  Card,
  CascadeSelect,
  Checkbox,
  Chip,
  Collapsible,
  ColorPicker,
  Combobox,
  CommandPalette,
  ConfigProvider,
  ContextMenu,
  DataTable,
  DatePicker,
  Dial,
  Dialog,
  Dock,
  Drawer,
  Editable,
  Field,
  FileUpload,
  Input,
  InputNumber,
  Kbd,
  Knob,
  Loader,
  Menu,
  MenuList,
  Message,
  OtpInput,
  Pagination,
  PasswordInput,
  Popover,
  Progress,
  PullToRefresh,
  Radio,
  RadioGroup,
  Rating,
  Resizable,
  ScrollArea,
  Select,
  SelectButton,
  Separator,
  Skeleton,
  Slider,
  Sortable,
  SpeedDial,
  SplitButton,
  Stepper,
  SwipeToReveal,
  Switch,
  Tabs,
  Tag,
  Textarea,
  Timeline,
  Toaster,
  Toolbar,
  Tooltip,
  TooltipHost,
  Tour,
  Tree,
  TreeSelect,
} from 'vael-ui'

// A router link's shape, without depending on vue-router.
const RouterLinkStub = defineComponent({ props: { to: String }, setup: () => () => h('a') })

const noop = () => {}
const held = ref<string | number | null>(null)
const onKey = (event: KeyboardEvent) => event.key
</script>
