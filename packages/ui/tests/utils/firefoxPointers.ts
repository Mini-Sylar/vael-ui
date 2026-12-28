// Firefox refuses to capture a pointer it has never seen, and a test's `new PointerEvent(…)` is one.
// Chromium and Safari take pointer 1 for the mouse. A real pointer still captures as usual.
for (const method of ['setPointerCapture', 'releasePointerCapture'] as const) {
  const original = Element.prototype[method]
  Element.prototype[method] = function (id) {
    try {
      original.call(this, id)
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'NotFoundError')) throw error
    }
  }
}
