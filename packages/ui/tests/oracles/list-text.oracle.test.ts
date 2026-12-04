/**
 * This oracle owns `normalizeText`'s promise to make a typed query match a label "diacritic- and
 * case-insensitive", checked on the strings it returns, which Select, Combobox, CascadeSelect and
 * Tree compare with `includes`, `startsWith` and `===`. It owns `src/composables/normalizeText.ts`.
 *
 * ```ts
 * normalizeText('Éclair') === normalizeText('eclair') // → true
 * normalizeText('Łódź') === normalizeText('lodz') // → true: Ł is an L with a stroke
 * normalizeText('Straße').includes(normalizeText('strasse')) // → true
 * normalizeText('ı') === normalizeText('i') // → false: dotless i is its own letter
 * ```
 *
 * A letter that doesn't decompose is where it goes wrong. Stripping U+0300–036F after NFD handles
 * é and ñ, but ł, ø, đ, ħ, ß, æ and œ have no combining form, ligatures and fullwidth letters only
 * fold under compatibility, and marks outside that block (U+1AB0, U+1DC0, U+20D0) stayed, so
 * "lodz" never found Łódź.
 *
 * For every pair of short strings over letters, marks, ligatures and compatibility forms,
 * `normalizeText` gives them the same text exactly when the platform's root collator at base
 * strength calls them equal; and for every label made of such letters, the plain spelling of any
 * run of its letters is found in it.
 *
 * The model is `Intl.Collator('und', { sensitivity: 'base' })` and each letter's plain spelling,
 * written by hand; it shares no code with production.
 *
 * Limits: a hand-picked alphabet of 49 entries; strings of up to three entries; the collator's
 * root rules, not a locale's (Turkish ı stays apart, as the root collator keeps it).
 */
import fc from 'fast-check'
import { differs, oracleProperty, pass } from '@tanstack/oracles'
import { normalizeText } from '../../src/composables/normalizeText'

// Each entry with the plain letters a person types for it.
const LETTERS: ReadonlyArray<readonly [string, string]> = [
  ['a', 'a'],
  ['A', 'a'],
  ['e', 'e'],
  ['é', 'e'],
  ['É', 'e'],
  ['l', 'l'],
  ['ł', 'l'],
  ['Ł', 'l'],
  ['o', 'o'],
  ['ø', 'o'],
  ['Ø', 'o'],
  ['d', 'd'],
  ['đ', 'd'],
  ['Đ', 'd'],
  ['ð', 'd'],
  ['Ð', 'd'],
  ['h', 'h'],
  ['ħ', 'h'],
  ['Ħ', 'h'],
  ['s', 's'],
  ['ß', 'ss'],
  ['ẞ', 'ss'],
  ['æ', 'ae'],
  ['Æ', 'ae'],
  ['œ', 'oe'],
  ['Œ', 'oe'],
  ['ı', 'ı'],
  ['i', 'i'],
  ['İ', 'i'],
  ['ŧ', 'ŧ'],
  ['t', 't'],
  ['ﬁ', 'fi'],
  ['f', 'f'],
  ['ǆ', 'dz'],
  ['ǅ', 'dz'],
  ['z', 'z'],
  ['Ａ', 'a'],
  ['ⓐ', 'a'],
  ['ᵃ', 'a'],
  ['ᴬ', 'a'],
  ['ŀ', 'l'],
  ['Ŀ', 'l'],
  ['ń', 'n'],
  ['a᪰', 'a'],
  ['a⃗', 'a'],
  ['a᷀', 'a'],
  ['ss', 'ss'],
  ['ae', 'ae'],
  ['oe', 'oe'],
]

interface History {
  a: number[]
  b: number[]
  label: number[]
  from: number
  length: number
}
interface Plan {
  a: string
  b: string
  label: string
  query: string
}

function resolve(h: History): Plan {
  const join = (ids: number[]) => ids.map((i) => LETTERS[i]![0]).join('')
  const from = h.from % h.label.length
  const run = h.label.slice(from, from + 1 + (h.length % (h.label.length - from)))
  return {
    a: join(h.a),
    b: join(h.b),
    label: join(h.label),
    query: run.map((i) => LETTERS[i]![1]).join(''),
  }
}

// --- The model. ---------------------------------------------------------------------------------

const collator = new Intl.Collator('und', { sensitivity: 'base' })
const model = (plan: Plan) => ({ same: collator.compare(plan.a, plan.b) === 0, found: true })

// --- The driver. --------------------------------------------------------------------------------

const attempt = <R>(run: () => R): R | { threw: string } => {
  try {
    return run()
  } catch (error) {
    return { threw: String(error) }
  }
}
function driver(plan: Plan, observe: (checkpoint: string, value: unknown) => void) {
  observe(
    'same',
    attempt(() => normalizeText(plan.a) === normalizeText(plan.b)),
  )
  observe(
    'found',
    attempt(() => normalizeText(plan.label).includes(normalizeText(plan.query))),
  )
}
const seen = (obs: readonly { checkpoint: string; value: unknown }[], at: string) =>
  obs.find((o) => o.checkpoint === at)?.value

// --- Histories. ---------------------------------------------------------------------------------

const letter = fc.integer({ min: 0, max: LETTERS.length - 1 })
const word = fc.array(letter, { minLength: 1, maxLength: 3 })
const arbitrary: fc.Arbitrary<History> = fc.record({
  a: word,
  b: word,
  label: word,
  from: fc.nat({ max: 2 }),
  length: fc.nat({ max: 2 }),
})
const at = (ch: string) => LETTERS.findIndex(([l]) => l === ch)
const constructed = [
  {
    name: 'Łódź and lodz',
    enters: ['no decomposition'],
    build: (): History => ({
      a: [at('Ł')],
      b: [at('l')],
      label: [at('Ł'), at('o')],
      from: 0,
      length: 1,
    }),
  },
  {
    name: 'ß and ss',
    enters: ['ligature'],
    build: (): History => ({
      a: [at('ß')],
      b: [at('ss')],
      label: [at('a'), at('ß')],
      from: 1,
      length: 0,
    }),
  },
  {
    name: 'a mark outside the basic block',
    enters: ['other marks'],
    build: (): History => ({ a: [at('a᪰')], b: [at('a')], label: [at('a⃗')], from: 0, length: 0 }),
  },
  {
    name: 'dotless i stays apart',
    enters: ['kept apart'],
    build: (): History => ({ a: [at('ı')], b: [at('i')], label: [at('ı')], from: 0, length: 0 }),
  },
]
const FOLDED = new Set(['ł', 'Ł', 'ø', 'Ø', 'đ', 'Đ', 'ð', 'Ð', 'ħ', 'Ħ', 'ŀ', 'Ŀ'])
const histories = {
  arbitrary,
  states: ['no decomposition', 'ligature', 'other marks', 'kept apart'],
  runs: 400,
  fixedSeeds: [20261204],
  constructed,
}
function reached(plan: Plan) {
  const all = plan.a + plan.b + plan.label
  return [
    ...([...all].some((c) => FOLDED.has(c)) ? ['no decomposition'] : []),
    ...(/[ßẞæÆœŒﬁǆǅ]/.test(all) ? ['ligature'] : []),
    ...(/[᪰⃗᷀]/.test(all) ? ['other marks'] : []),
    ...(!model(plan).same && /ı/.test(plan.a + plan.b) ? ['kept apart'] : []),
  ]
}

// --- The law. -----------------------------------------------------------------------------------

oracleProperty({
  id: 'normalize-text-folds-as-the-platform',
  law: {
    statement:
      'For every pair of short strings over letters, marks, ligatures and compatibility forms, normalizeText gives them the same text exactly when the root collator at base strength calls them equal; and the plain spelling of any run of a label’s letters is found in it.',
    authority:
      'normalizeText.ts: "Diacritic- and case-insensitive normalization, for matching typed queries against labels"; Unicode root collation (UCA/CLDR) at primary strength as the platform defines "the same letter".',
    limits:
      'A hand-picked alphabet of 49 entries, up to three per string; root collation, not a locale’s.',
  },
  owns: ['src/composables/normalizeText.ts'],
  histories,
  resolve,
  model,
  reached,
  driver,
  check: (_plan, obs, expected) =>
    differs('same', 'same letters', seen(obs, 'same'), expected.same) ??
    differs('found', 'run found', seen(obs, 'found'), expected.found) ??
    pass,
  calibrations: [
    {
      name: 'Ł read apart from L',
      law: 'same letters',
      history: { constructed: 'Łódź and lodz' },
      corrupt: (trace) => trace.map((o) => (o.checkpoint === 'same' ? { ...o, value: false } : o)),
    },
  ],
})
