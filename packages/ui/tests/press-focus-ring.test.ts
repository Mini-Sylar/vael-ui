import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { nextTick } from 'vue'
import type { Component } from 'vue'
import ColorPicker from '../src/components/ColorPicker/ColorPicker.vue'
import Dial from '../src/components/Dial/Dial.vue'
import Knob from '../src/components/Knob/Knob.vue'
import Rating from '../src/components/Rating/Rating.vue'
import Slider from '../src/components/Slider/Slider.vue'

const cases: [string, Component, Record<string, unknown>, string][] = [
  ['Slider', Slider, { modelValue: 40 }, '.ui-slider-thumb'],
  ['Knob', Knob, { modelValue: 40 }, '.ui-knob-dial'],
  ['Dial', Dial, { modelValue: 40 }, '.ui-dial-dial'],
  ['Rating', Rating, { modelValue: 2 }, '.ui-rating'],
  ['ColorPicker', ColorPicker, { modelValue: '#3366cc', open: true }, '.ui-color-picker-area'],
]

// A theme's `focus` reads `:focus-visible`, so a press must not turn it on.
test.each(cases)(
  'a press on %s takes focus without the ring',
  async (_, component, props, part) => {
    render(component, { props: { ...props, 'aria-label': 'Amount' } as never })
    await nextTick()
    await expect.poll(() => document.querySelector(part)).toBeTruthy()
    const el = document.querySelector<HTMLElement>(part)!
    ;(document.activeElement as HTMLElement | null)?.blur()
    await userEvent.click(el)
    expect(document.activeElement).toBe(el)
    expect(el.matches(':focus-visible')).toBe(false)
  },
)
