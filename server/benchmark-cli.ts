import { parseArgs } from 'node:util'
import { readFile, writeFile } from 'node:fs/promises'
import { benchmark, maxOutputTokens, promptVersion } from '../experiments/benchmark.ts'
import { captureRun, checkBudget, planRequests, publicationPath, verifyPublication } from './capture.ts'
import { foundryConfig, foundryProvider } from './provider.ts'

async function main(args: string[]) {
  if (args[0] === 'publish') {
    const { values } = parseArgs({ args: args.slice(1), options: {
      run: { type: 'string' }, reviews: { type: 'string' }, reviewer: { type: 'string' }, 'confirm-consent-safe': { type: 'boolean' },
    } })
    if (!values.run || !values.reviewer || !values['confirm-consent-safe']) {
      throw new Error('Publishing requires --run, --reviewer (alias) and --confirm-consent-safe.')
    }
    const run: unknown = JSON.parse(await readFile(values.run, 'utf8'))
    const reviews: unknown = values.reviews ? JSON.parse(await readFile(values.reviews, 'utf8')) : {}
    const evidence = verifyPublication({
      schemaVersion: 1, publication: { consentSafe: true, reviewedBy: values.reviewer, reviewedAt: new Date().toISOString() },
      run, reviews,
    })
    const contents = JSON.stringify(evidence, null, 2) + '\n'
    const key = process.env.TRUSTAI_AZURE_KEY
    if (key && contents.includes(key)) throw new Error('Publication contains the configured credential.')
    await writeFile(publicationPath, contents, { flag: 'wx', mode: 0o600 })
    console.log(`Validated publication written to ${publicationPath}.`)
    return
  }

  const { values } = parseArgs({ args, options: {
    'dry-run': { type: 'boolean' }, execute: { type: 'boolean' }, provider: { type: 'string' },
    'max-requests': { type: 'string' }, 'max-cost-usd': { type: 'string' }, offset: { type: 'string' },
  } })
  if (values.provider !== undefined && values.provider !== 'azure') throw new Error('Supported provider: azure.')
  if (values.execute && values['dry-run']) throw new Error('Choose either --dry-run or --execute.')
  const offset = Number(values.offset ?? 0)
  const plan = planRequests(Number(values['max-requests'] ?? (benchmark.scenarios.length - offset) * 2), offset)
  if (!values.execute) {
    console.log(JSON.stringify({
      mode: 'dry-run', benchmarkVersion: benchmark.benchmarkVersion, promptVersion, plannedRequests: plan.length,
      estimatedInputTokenBudget: plan.reduce((sum, item) => sum + item.estimatedInputTokens, 0),
      maximumOutputTokenBudget: maxOutputTokens * plan.length,
      note: 'Estimated input and configured output token budgets only. No calls, measured usage, or dollar estimate.',
      requests: plan.map(({ scenarioId, strategy, estimatedInputTokens }) => ({ scenarioId, strategy, estimatedInputTokens, maxOutputTokens })),
    }, null, 2))
    return
  }

  if (values.provider !== 'azure' || !values['max-requests']) throw new Error('Execution requires --provider azure and an explicit --max-requests.')
  const bound = checkBudget(plan, values['max-cost-usd'], process.env)
  const config = foundryConfig(process.env)
  const run = await captureRun(plan, config, foundryProvider(config), bound, path => console.log(`Private checkpoint: ${path}`))
  console.log(`Captured ${run.captures.length} responses. Human review remains pending.`)
}

main(process.argv.slice(2)).catch(error => {
  // Unexpected filesystem/parser errors can include local paths or response data.
  const message = error instanceof Error && !(error instanceof SyntaxError) && !('code' in error && String(error.code).startsWith('E'))
    ? error.message : 'Unable to read or write the requested evidence file. Check the format, path and permissions.'
  console.error(message)
  process.exitCode = 1
})
