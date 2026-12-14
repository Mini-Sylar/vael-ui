import vue from '@vitejs/plugin-vue'
import { playwright } from '@vitest/browser-playwright'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [vue()],
  resolve: { dedupe: ['vue'] },
  // Found mid-run on a cold cache, they reload the page and load Vue twice ("not extensible").
  optimizeDeps: { include: ['vael-ui > @vueuse/core', 'vael-ui > @floating-ui/dom'] },
  test: {
    // As in packages/ui: a CI runner can be slow enough to miss a frame; a real bug fails all three.
    retry: process.env.CI ? 2 : 0,
    browser: {
      enabled: true,
      provider: playwright(),
      instances: [{ browser: 'chromium' }],
      headless: true,
    },
  },
})
