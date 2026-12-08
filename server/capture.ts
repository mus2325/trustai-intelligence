import { createHash, randomUUID } from 'node:crypto'
import { mkdir, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { benchmark, integer, maxOutputTokens, promptMessages, promptVersion, strategies, text } from '../experiments/benchmark.ts'
import { validatePublished, validateRun, type Run } from '../experiments/evidence.ts'
import { completionBody, type foundryConfig, type ModelProvider } from './provider.ts'

const sha256 = (value: string) => createHash('sha256').update(value, 'utf8').digest('hex')
const benchmarkHash = sha256(JSON.stringify(benchmark))
const generation = { temperature: 0, maxOutputTokens } as const
export const privateDirectory = '.trustai'
export const publicationPath = 'experiments/public-capture.json'

export function planRequests(maxRequests: number, offset = 0) {
  if (!integer(offset) || offset >= benchmark.scenarios.length || !integer(maxRequests) ||
    maxRequests < 2 || maxRequests > (benchmark.scenarios.length - offset) * 2 || maxRequests % 2 !== 0) {
    throw new Error('Use an even --max-requests from 2 to the number of remaining paired requests (at most 60).')
  }
  const scenarios = benchmark.scenarios.slice(offset, offset + maxRequests / 2)
  return scenarios.flatMap(scenario => strategies.map(strategy => {
    const messages = promptMessages(scenario, strategy)
    // UTF-8 bytes plus allowance for chat framing. An estimate, not provider usage or a verified billing bound.
    const estimatedInputTokens = Buffer.byteLength(JSON.stringify(messages), 'utf8') + 256
    return { scenarioId: scenario.id, strategy, messages, estimatedInputTokens }
  }))
}

function dollars(value: string | undefined, description: string) {
  if (!value || !/^\d{1,8}(\.\d{1,6})?$/.test(value)) throw new Error(`Set ${description} to a verified positive USD decimal (up to six decimal places).`)
  const [whole, fraction = ''] = value.split('.')
  const micros = BigInt(whole) * 1_000_000n + BigInt(fraction.padEnd(6, '0'))
  if (micros === 0n) throw new Error(`Set ${description} to a positive amount.`)
  return micros
}

export function checkBudget(plan: ReturnType<typeof planRequests>, ceiling: string | undefined, env: NodeJS.ProcessEnv) {
  const cap = dollars(ceiling, '--max-cost-usd')
  const input = dollars(env.TRUSTAI_INPUT_USD_PER_MILLION, 'TRUSTAI_INPUT_USD_PER_MILLION')
  const output = dollars(env.TRUSTAI_OUTPUT_USD_PER_MILLION, 'TRUSTAI_OUTPUT_USD_PER_MILLION')
  const bound = Number(env.TRUSTAI_VERIFIED_MAX_INPUT_TOKENS)
  if (!text(env.TRUSTAI_PRICING_REFERENCE) || !integer(bound) || plan.some(item => item.estimatedInputTokens > bound)) {
    throw new Error('Provide a verified pricing reference and a verified per-request input token bound covering the entire plan.')
  }
  // Compare in millionths of a microdollar without rounding prices down.
  const worstCase = BigInt(plan.length) * (BigInt(bound) * input + BigInt(generation.maxOutputTokens) * output)
  if (worstCase > cap * 1_000_000n) throw new Error('Planned maximum usage exceeds the USD ceiling. No requests sent.')
  return bound
}

export function verifyProvenance(raw: unknown) {
  const run = validateRun(raw)
  if (run.benchmarkHash !== benchmarkHash) throw new Error('Benchmark manifest hash mismatch.')
  for (const capture of run.captures) {
    const scenario = benchmark.scenarios.find(item => item.id === capture.scenarioId)!
    const requestBody = completionBody(run.deployment, promptMessages(scenario, capture.strategy), run.generation)
    if (capture.requestHash !== sha256(JSON.stringify(requestBody)) || capture.responseHash !== sha256(capture.response)) {
      throw new Error('Capture request or response hash mismatch.')
    }
  }
  return run
}

export function verifyPublication(raw: unknown) {
  const evidence = validatePublished(raw)
  verifyProvenance(evidence.run)
  return evidence
}

export async function captureRun(
  plan: ReturnType<typeof planRequests>,
  config: ReturnType<typeof foundryConfig>,
  provider: ModelProvider,
  inputTokenBound: number,
  reportLocation: (path: string) => void,
  root = privateDirectory,
) {
  const run: Run = {
    schemaVersion: 1, source: 'foundry-capture', runId: randomUUID(), startedAt: new Date().toISOString(),
    benchmarkVersion: benchmark.benchmarkVersion, benchmarkHash, rubricVersion: benchmark.rubricVersion, promptVersion,
    provider: 'azure', deployment: config.deployment, model: 'Phi-4-mini-instruct',
    deploymentVersion: config.deploymentVersion, generation,
    plannedScenarioIds: [...new Set(plan.map(item => item.scenarioId))], captures: [],
  }
  await mkdir(root, { mode: 0o700, recursive: true })
  const directory = join(root, run.runId)
  await mkdir(directory, { mode: 0o700 })
  const path = join(directory, 'run.json')
  async function checkpoint() {
    const temporary = join(directory, 'checkpoint.tmp')
    await writeFile(temporary, JSON.stringify(run, null, 2) + '\n', { mode: 0o600, flag: 'wx' })
    await rename(temporary, path)
  }

  await checkpoint()
  reportLocation(path)
  for (const item of plan) {
    const result = await provider.capture(item.messages, generation)
    run.captures.push({
      ...result, scenarioId: item.scenarioId, strategy: item.strategy,
      requestHash: sha256(JSON.stringify(completionBody(config.deployment, item.messages, generation))),
      responseHash: sha256(result.response),
    })
    validateRun(run)
    await checkpoint()
    if ((result.inputTokens !== null && result.inputTokens > inputTokenBound) ||
      (result.outputTokens !== null && result.outputTokens > generation.maxOutputTokens)) {
      throw new Error('Reported usage exceeded the authorized token envelope. Capture stopped.')
    }
    if (result.finishReason !== 'stop') throw new Error('Completion did not finish normally. Capture stopped; inspect the saved response.')
  }
  return run
}
