import type * as Motion from 'vael-ui/motion'

// What vael-ui/motion exports, as names only (llms.mjs runs this in Node, where its CSS can't load).
const MOTION = [
  'vAnimate',
  'vAnimateVapor',
  'animate',
  'useAnimate',
  'useMotion',
  'useScrollProgress',
  'useScrollLength',
  'useScrollVelocity',
  'settled',
  'mapRange',
  'springEasing',
  'useSpringValue',
  'useTween',
  'createSpring',
  'stepSpring',
  'parseMotionStyle',
  'prefersReducedMotion',
] as const satisfies readonly (keyof typeof Motion)[]
// vue-tsc fails here when vael-ui/motion gains an export the list above lacks.
const unlisted: Record<Exclude<keyof typeof Motion, (typeof MOTION)[number]>, never> = {}
void unlisted
const fromMotion = new Set<string>(MOTION)

// Components on an optional peer have their own entry (packages/scripts/component-names.mjs).
const OWN_ENTRY: Record<string, string> = { Chart: 'chart' }

/** The import lines for these names: `vael-ui`, `vael-ui/motion` for motion's, `vael-ui/chart` for Chart. */
export function importCode(names: readonly string[], pkg = 'vael-ui'): string {
  const motionNames = names.filter((name) => fromMotion.has(name))
  const own = names.filter((name) => OWN_ENTRY[name])
  const rest = names.filter((name) => !fromMotion.has(name) && !OWN_ENTRY[name])
  return [
    rest.length ? `import { ${rest.join(', ')} } from '${pkg}'` : '',
    ...own.map((name) => `import { ${name} } from '${pkg}/${OWN_ENTRY[name]}'`),
    motionNames.length ? `import { ${motionNames.join(', ')} } from 'vael-ui/motion'` : '',
  ]
    .filter(Boolean)
    .join('\n')
}
