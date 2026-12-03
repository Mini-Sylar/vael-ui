import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'

// Oracles run in node: @tanstack/oracles needs AsyncLocalStorage, and they own pure code.
export default defineConfig({
  plugins: [vue()],
  test: {
    include: ['tests/oracles/**/*.oracle.test.ts'],
    environment: 'node',
  },
})
