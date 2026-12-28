import { beforeAll } from 'vitest'
import { commands } from 'vitest/browser'

declare module 'vitest/browser' {
  interface BrowserCommands {
    parkMouse: () => Promise<void>
  }
}

// The mouse stays where the last file left it, and whatever this one renders there is hovered.
beforeAll(() => commands.parkMouse())
