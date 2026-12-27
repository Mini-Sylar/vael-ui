declare const __VAEL_UI_VERSION__: string

/** Part of en.json: the shell's text, or one guide's (scripts/split-messages.ts). */
declare module 'virtual:en/*' {
  const messages: Record<string, unknown>
  export default messages
}

/** Every component, and what each one's page shows (scripts/component-data.ts). */
declare module 'virtual:components' {
  export const names: string[]
  export const loaders: Record<
    string,
    () => Promise<{ default: import('./componentData').ComponentData }>
  >
}
