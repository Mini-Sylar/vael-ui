// Writes packages/ui/tests/timings.json, which splits the tests evenly over CI's machines, from a
// CI run's own log: node packages/scripts/test-timings.mjs <run id>
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const run = process.argv[2]
if (!/^\d+$/.test(run ?? '')) throw new Error('usage: test-timings.mjs <CI run id>')
const log = execFileSync('gh', ['run', 'view', run, '--log'], {
  encoding: 'utf8',
  maxBuffer: 1 << 28,
})
const timings = {}
// gh prints the colour codes raw or as ^[.
// oxlint-disable-next-line no-control-regex
for (const line of log.replace(/(?:\u001B|\^\[)\[[\d;]*m/g, '').split('\n')) {
  const match = / tests\/(\S+\.test\.ts) \(\d+ tests?[^)]*\) (\d+)ms/.exec(line)
  if (match && match[2] >= 2000) timings[match[1]] = Math.round(match[2] / 1000)
}
const slowest = Object.entries(timings).sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1))
if (!slowest.length) throw new Error('no test timings in that run')
writeFileSync(
  new URL('../ui/tests/timings.json', import.meta.url),
  `${JSON.stringify(Object.fromEntries(slowest), null, 2)}\n`,
)
console.log(`${slowest.length} slow files, ${slowest.reduce((sum, [, s]) => sum + s, 0)} s`)
