import { basename } from 'node:path'
import { BaseSequencer, type TestSpecification } from 'vitest/node'
import timings from './tests/timings.json' with { type: 'json' }

// Seconds a file takes on GitHub: the slow ones are listed, the rest average under half of one.
// Refresh with `node packages/scripts/test-timings.mjs <CI run id>`.
const seconds = (spec: TestSpecification) =>
  (timings as Record<string, number>)[basename(spec.moduleId)] ?? 0.4
const slowestFirst = (specs: TestSpecification[]) =>
  [...specs].sort((a, b) => seconds(b) - seconds(a) || (a.moduleId < b.moduleId ? -1 : 1))

/** Splits the files so every shard takes about as long, and starts each shard with its slowest. */
export class BalancedSequencer extends BaseSequencer {
  override async shard(specs: TestSpecification[]): Promise<TestSpecification[]> {
    const { index, count } = this.ctx.config.shard!
    const shards = Array.from({ length: count }, () => ({
      total: 0,
      specs: [] as TestSpecification[],
    }))
    for (const spec of slowestFirst(specs)) {
      const lightest = shards.reduce((a, b) => (b.total < a.total ? b : a))
      lightest.total += seconds(spec)
      lightest.specs.push(spec)
    }
    return shards[index - 1]!.specs
  }

  // Locally Vitest already orders files by its own cache of the last run.
  override async sort(specs: TestSpecification[]): Promise<TestSpecification[]> {
    return process.env.CI ? slowestFirst(specs) : super.sort(specs)
  }
}
