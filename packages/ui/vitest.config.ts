import vue from '@vitejs/plugin-vue'
import { playwright } from '@vitest/browser-playwright'
import { configDefaults, defineConfig } from 'vitest/config'
import { keepDirInTests } from '../scripts/keep-dir.mjs'
import { BalancedSequencer } from './shards.ts'

// These drive Chromium through its debug protocol (forced colors, garbage collection).
const CHROMIUM_ONLY = [
  '**/forced-colors-indicators.test.ts',
  '**/menu-trigger-heap.test.ts',
  '**/tree-lines-heap.test.ts',
  '**/animate-leave-heap.test.ts',
]
const browser = process.env.VITEST_BROWSER ?? 'chromium'

export default defineConfig({
  plugins: [vue()],
  css: { postcss: { plugins: [keepDirInTests()] } },
  // Without this, Vite prebundles motion-v with its own copy of the Vue
  // runtime and every motion component crashes in renderSlot (dual instance).
  // vue/server-renderer is included up front so the SSR tests don't trigger a re-optimize mid-run.
  optimizeDeps: { exclude: ['motion-v'], include: ['vue/server-renderer'] },
  test: {
    sequence: { sequencer: BalancedSequencer },
    // A test that fails on a CI runner runs again, up to twice, before it fails the build. The suite
    // watches real motion in a real browser, and a shared runner can be slow enough to miss a
    // frame. A real bug fails all three times; a test that needed a retry shows in the report.
    retry: process.env.CI ? 2 : 0,
    // Read in tests with `inject('ci')`: speed budgets get room on a shared runner (tests/utils/budget.ts).
    provide: { ci: !!process.env.CI },
    // Upstream (Vue/motion-v) sentinels run separately: `pnpm test:spikes`.
    // Oracles run in node under vitest.oracles.config.ts, through oracle-gaps.
    exclude: [
      ...configDefaults.exclude,
      '**/*.spike.test.ts',
      '**/*.oracle.test.ts',
      ...(browser === 'chromium' ? [] : CHROMIUM_ONLY),
    ],
    setupFiles: [
      './tests/utils/parkMouse.ts',
      ...(browser === 'firefox' ? ['./tests/utils/firefoxPointers.ts'] : []),
    ],
    browser: {
      enabled: true,
      provider: playwright(),
      // VITEST_BROWSER=webkit runs the suite in Safari's engine, VITEST_BROWSER=firefox in Firefox.
      instances: [{ browser: browser as 'chromium' }],
      headless: true,
      // Off the page, where it hovers nothing (tests/utils/parkMouse.ts).
      commands: { parkMouse: ({ page }) => page.mouse.move(-10, -10) },
    },
  },
})
