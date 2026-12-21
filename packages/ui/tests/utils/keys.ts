import { userEvent } from 'vitest/browser'

// Safari's defaults: a click doesn't focus a button, a checkbox or a radio, and Tab passes over
// buttons and links, which Option+Tab reaches.
export const isWebKit =
  /AppleWebKit/.test(navigator.userAgent) && !/Chrom(e|ium)/.test(navigator.userAgent)

/** Tab to the next control of any kind, `times` over: Option+Tab in Safari. */
export async function tab({ shift = false, times = 1 } = {}) {
  const press = shift ? '{Shift>}{Tab}{/Shift}' : '{Tab}'
  for (let i = 0; i < times; i++)
    await userEvent.keyboard(isWebKit ? `{Alt>}${press}{/Alt}` : press)
}

/** Clicks, and gives it the focus Safari leaves out. */
export async function clickAndFocus(el: Element) {
  await userEvent.click(el)
  if (isWebKit) (el as HTMLElement).focus()
}
