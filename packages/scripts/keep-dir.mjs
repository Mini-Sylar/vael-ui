/**
 * `:dir(rtl)` for the published CSS. App bundlers (Lightning CSS, so Vite 8) rewrite `:dir()` to a list
 * of languages, which misses `dir="rtl"` on its own and catches `dir="ltr"` in an Arabic page. This
 * selector goes through untouched, weighs the same, and leaves out an ltr part of an rtl page.
 */
const RTL =
  ":is([dir='rtl'],[dir='rtl'] *):not(:where([dir='rtl'] [dir='ltr'],[dir='rtl'] [dir='ltr'] *))"

export const keepDir = (css) => css.replaceAll(':dir(rtl)', RTL)

/** For the build: every CSS file it writes. */
export const keepDirInBuild = () => ({
  name: 'vael-ui:keep-dir',
  generateBundle: {
    order: 'post',
    handler(_, bundle) {
      for (const file of Object.values(bundle)) {
        if (file.type !== 'asset' || !file.fileName.endsWith('.css')) continue
        file.source = keepDir(String(file.source))
        if (file.source.includes(':dir('))
          this.error(`${file.fileName} still has a :dir() selector`)
      }
    },
  },
})

/** For the tests, so they run the selector that ships. */
export const keepDirInTests = () => ({
  postcssPlugin: 'vael-ui:keep-dir',
  Rule(rule) {
    if (rule.selector.includes(':dir(rtl)')) rule.selector = keepDir(rule.selector)
  },
})
