import '../src/style.css'
import { describe, expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, nextTick, shallowRef } from 'vue'
import Checkbox from '../src/components/Checkbox/Checkbox.vue'
import CascadeSelect from '../src/components/CascadeSelect/CascadeSelect.vue'
import ColorPicker from '../src/components/ColorPicker/ColorPicker.vue'
import Combobox from '../src/components/Combobox/Combobox.vue'
import DatePicker from '../src/components/DatePicker/DatePicker.vue'
import Dial from '../src/components/Dial/Dial.vue'
import FileUpload from '../src/components/FileUpload/FileUpload.vue'
import Input from '../src/components/Input/Input.vue'
import InputNumber from '../src/components/InputNumber/InputNumber.vue'
import Knob from '../src/components/Knob/Knob.vue'
import OtpInput from '../src/components/OtpInput/OtpInput.vue'
import PasswordInput from '../src/components/PasswordInput/PasswordInput.vue'
import Radio from '../src/components/Radio/Radio.vue'
import RadioGroup from '../src/components/RadioGroup/RadioGroup.vue'
import Rating from '../src/components/Rating/Rating.vue'
import Select from '../src/components/Select/Select.vue'
import SelectButton from '../src/components/SelectButton/SelectButton.vue'
import Slider from '../src/components/Slider/Slider.vue'
import Switch from '../src/components/Switch/Switch.vue'
import Textarea from '../src/components/Textarea/Textarea.vue'
import TreeSelect from '../src/components/TreeSelect/TreeSelect.vue'

// A control outside its `<form>`, tied to it by `form="id"`, posts and resets as it would inside.

const global = { stubs: { transition: false, 'transition-group': false } }
const fruits = [
  { label: 'Apple', value: 'apple' },
  { label: 'Banana', value: 'banana' },
]
const radios = () => [h(Radio, { value: 'a', label: 'A' }), h(Radio, { value: 'b', label: 'B' })]

interface Case {
  name: string
  component: unknown
  props?: Record<string, unknown>
  model?: string
  initial: unknown
  next?: unknown
  children?: () => unknown
}

const cases: Case[] = [
  { name: 'Checkbox', component: Checkbox, initial: true, next: false },
  { name: 'Switch', component: Switch, initial: true, next: false },
  { name: 'RadioGroup', component: RadioGroup, initial: 'a', next: 'b', children: radios },
  { name: 'Select', component: Select, props: { items: fruits }, initial: 'apple', next: 'banana' },
  {
    name: 'Select multiple',
    component: Select,
    props: { items: fruits, multiple: true },
    initial: ['apple', 'banana'],
    next: ['apple'],
  },
  {
    name: 'Combobox',
    component: Combobox,
    props: { items: fruits },
    initial: 'apple',
    next: 'banana',
  },
  {
    name: 'TreeSelect',
    component: TreeSelect,
    props: { items: fruits },
    initial: 'apple',
    next: 'banana',
  },
  {
    name: 'CascadeSelect',
    component: CascadeSelect,
    props: { items: fruits },
    initial: 'apple',
    next: 'banana',
  },
  {
    name: 'SelectButton',
    component: SelectButton,
    props: { items: fruits },
    initial: 'apple',
    next: 'banana',
  },
  {
    name: 'DatePicker',
    component: DatePicker,
    initial: new Date(2026, 0, 5),
    next: new Date(2026, 1, 9),
  },
  { name: 'Slider', component: Slider, initial: 30, next: 60 },
  { name: 'Slider range', component: Slider, initial: [20, 70], next: [10, 90] },
  { name: 'Rating', component: Rating, initial: 3, next: 1 },
  { name: 'Knob', component: Knob, initial: 30, next: 60 },
  { name: 'Dial', component: Dial, initial: 30, next: 60 },
  { name: 'ColorPicker', component: ColorPicker, initial: '#ff0000', next: '#00ff00' },
  { name: 'OtpInput', component: OtpInput, initial: '123456', next: '654321' },
  { name: 'Input', component: Input, initial: 'Alex', next: 'Sam' },
  { name: 'Textarea', component: Textarea, initial: 'Alex', next: 'Sam' },
  { name: 'InputNumber', component: InputNumber, initial: 4, next: 8 },
  { name: 'PasswordInput', component: PasswordInput, initial: 'secret', next: 'other' },
  { name: 'FileUpload', component: FileUpload, model: 'files', initial: [] },
]

const entries = (form: HTMLFormElement) =>
  [...new FormData(form)].map(([key, value]) => [
    key,
    value instanceof File ? `file:${value.name}` : value,
  ])

function control(c: Case, model: { value: unknown }, extra: Record<string, unknown>) {
  const key = c.model ?? 'modelValue'
  return h(
    c.component as never,
    {
      name: 'field',
      ...c.props,
      ...extra,
      [key]: model.value,
      [`onUpdate:${key}`]: (value: unknown) => (model.value = value),
    },
    c.children ? { default: c.children } : undefined,
  )
}

describe('form attribute', () => {
  for (const c of cases) {
    test(`${c.name}: posts with the form it names, as it does inside one`, async () => {
      const inside = shallowRef(c.initial)
      const outside = shallowRef(c.initial)
      render(
        () =>
          h('div', [
            h('form', { id: 'inside' }, [control(c, inside, {})]),
            h('form', { id: 'named' }),
            h('form', { id: 'around' }, [control(c, outside, { form: 'named' })]),
          ]),
        { global },
      )
      await nextTick()
      const form = (id: string) => document.getElementById(id) as HTMLFormElement
      expect(entries(form('inside')).length).toBeGreaterThan(0)
      expect(entries(form('named'))).toEqual(entries(form('inside')))
      // The form it sits in doesn't get it.
      expect(entries(form('around'))).toEqual([])
    })

    if (c.next === undefined) continue
    test(`${c.name}: resets with the form it names`, async () => {
      const model = shallowRef(c.initial)
      render(() => h('div', [h('form', { id: 'named' }), control(c, model, { form: 'named' })]), {
        global,
      })
      await nextTick()
      model.value = c.next
      await nextTick()
      ;(document.getElementById('named') as HTMLFormElement).reset()
      await nextTick()
      expect(model.value).toEqual(c.initial)
    })
  }

  const required: [string, unknown, Record<string, unknown>, unknown, unknown][] = [
    ['Select', Select, { items: fruits }, null, 'apple'],
    ['Combobox', Combobox, { items: fruits }, null, 'apple'],
    ['TreeSelect', TreeSelect, { items: fruits }, null, 'apple'],
    ['CascadeSelect', CascadeSelect, { items: fruits }, null, 'apple'],
    ['DatePicker', DatePicker, {}, null, new Date(2026, 0, 5)],
    ['Rating', Rating, {}, 0, 3],
    ['OtpInput', OtpInput, {}, '', '123456'],
  ]
  for (const [name, component, props, empty, filled] of required) {
    test(`a required ${name} outside its form blocks that form until it has a value`, async () => {
      const model = shallowRef<unknown>(empty)
      const c = { name, component, props: { ...props, required: true }, initial: empty }
      render(() => h('div', [h('form', { id: 'named' }), control(c, model, { form: 'named' })]), {
        global,
      })
      await nextTick()
      const form = document.getElementById('named') as HTMLFormElement
      expect(form.checkValidity()).toBe(false)
      model.value = filled
      await nextTick()
      expect(form.checkValidity()).toBe(true)
    })
  }

  test("the attribute stays off a wrapper's root", async () => {
    const model = shallowRef<unknown>('apple')
    render(
      () =>
        control(
          { name: 'Select', component: SelectButton, props: { items: fruits }, initial: 'apple' },
          model,
          { form: 'named' },
        ),
      { global },
    )
    await nextTick()
    expect(document.querySelector('.ui-select-button')!.hasAttribute('form')).toBe(false)
  })
})
