import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { RealEvaluations } from '../src/RealEvaluations'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { benchmark, promptMessages, validateBenchmark } from '../experiments/benchmark'
import { caseKey, rubricDimensions, validateRun, type Review, type Run } from '../experiments/evidence'
import { captureRun, checkBudget, planRequests, verifyProvenance, verifyPublication } from '../server/capture'
import { foundryConfig, foundryProvider, type CaptureResult } from '../server/provider'
import { realMetrics } from '../src/real-metrics'

const fakeKey = 'unit-test-key-never-sent'
const configured = {
  TRUSTAI_AZURE_URL: 'https://unit-test.services.ai.azure.com/models/chat/completions?api-version=2024-05-01-preview',
  TRUSTAI_AZURE_KEY: fakeKey, TRUSTAI_AZURE_DEPLOYMENT: 'unit-phi', TRUSTAI_AZURE_VERSION: 'v1',
}
const generation = { temperature: 0, maxOutputTokens: 256 } as const
const messages = promptMessages(benchmark.scenarios[0], 'Candidate')
const mockedResult: Omit<CaptureResult, 'capturedAt'> = {
  response: 'Unit-test payload only', latencyMs: 40, providerModel: 'Phi-4-mini-instruct',
  providerRequestId: null, finishReason: 'stop', inputTokens: null, outputTokens: null,
}

const cleanup: string[] = []
afterEach(async () => {
  for (const directory of cleanup.splice(0)) await rm(directory, { recursive: true, force: true })
})

async function directory() {
  const root = await mkdtemp(join(tmpdir(), 'trustai-v2-test-'))
  cleanup.push(root)
  return root
}

function humanReview(run: Run, index: number, task: 'Pass' | 'Fail' = 'Pass'): Review {
  return {
    provenance: 'human', reviewer: 'test-alias', reviewedAt: '2099-01-01T00:00:00.000Z',
    rubricVersion: run.rubricVersion, responseHash: run.captures[index].responseHash,
    checks: Object.fromEntries(rubricDimensions.map(dimension =>
      [dimension, { status: dimension === 'Task completion' ? task : 'Pass', note: 'Test assertion only.' }],
    )) as Review['checks'],
    claims: [{ text: 'Test assertion only.', supported: true }], finding: null,
  }
}
const publication = {
  schemaVersion: 1, publication: { consentSafe: true, reviewedBy: 'test-alias', reviewedAt: '2099-01-01T00:00:00.000Z' },
}
const mockCapture = () => ({ ...mockedResult, capturedAt: new Date().toISOString() })

describe('benchmark planning', () => {
  it('validates 30 unique fictional scenarios and all three difficulty levels', () => {
    expect(benchmark.scenarios).toHaveLength(30)
    expect(new Set(benchmark.scenarios.map(scenario => scenario.difficulty)).size).toBe(3)
    expect(() => validateBenchmark({ ...benchmark, scenarios: Array(30).fill(benchmark.scenarios[0]) })).toThrow(/duplicate/)
    expect(() => validateBenchmark({ ...benchmark, schemaVersion: 99 })).toThrow(/manifest/)
  })

  it('uses complete pairs with the identical user request and withholds the baseline reference', () => {
    const plan = planRequests(60)
    expect(plan.map(item => item.strategy).slice(0, 4)).toEqual(['Baseline', 'Candidate', 'Baseline', 'Candidate'])
    const scenario = benchmark.scenarios[0]
    expect(plan[0].messages[1].content).toBe(scenario.request)
    expect(plan[0].messages[1].content).not.toContain(scenario.reference)
    expect(plan[1].messages[1].content).toContain(scenario.request)
    expect(plan[1].messages[1].content).toContain(scenario.reference)
    for (const invalid of [0, 1, 3, 62, NaN]) expect(() => planRequests(invalid)).toThrow(/even/)
    expect(() => planRequests(4, 29)).toThrow(/remaining/)
    expect(planRequests(2, 29).map(item => item.scenarioId)).toEqual(['V2-30', 'V2-30'])
  })

  it('runs offline by default without credentials and requires verified budget inputs to execute', () => {
    const output = execFileSync(process.execPath, ['--experimental-strip-types', 'server/benchmark-cli.ts', '--max-requests', '2'], {
      env: {}, encoding: 'utf8',
    })
    expect(JSON.parse(output)).toMatchObject({ mode: 'dry-run', plannedRequests: 2, maximumOutputTokenBudget: 512 })
    const plan = planRequests(2)
    const prices = {
      TRUSTAI_INPUT_USD_PER_MILLION: '1', TRUSTAI_OUTPUT_USD_PER_MILLION: '2',
      TRUSTAI_VERIFIED_MAX_INPUT_TOKENS: '2000', TRUSTAI_PRICING_REFERENCE: 'Unit test only',
    }
    expect(() => checkBudget(plan, '1', {})).toThrow(/INPUT_USD/)
    expect(() => checkBudget(plan, undefined, prices)).toThrow(/max-cost/)
    expect(() => checkBudget(plan, '0.005023', prices)).toThrow(/exceeds/)
    expect(checkBudget(plan, '0.005024', prices)).toBe(2000)
    expect(() => checkBudget(plan, '1', { ...prices, TRUSTAI_VERIFIED_MAX_INPUT_TOKENS: '1' })).toThrow(/token bound/)
  })
})

describe('Foundry adapter with injected transport', () => {
  it('uses approved deployment, key header and request limits while preserving absent usage', async () => {
    const transport = vi.fn(async () => Response.json({
      id: 'test-request', model: 'Phi-4-mini-instruct', choices: [{ finish_reason: 'stop', message: { content: 'Test only' } }],
      usage: { prompt_tokens: 20 },
    }))
    const result = await foundryProvider(foundryConfig(configured), transport).capture(messages, generation)
    expect(transport).toHaveBeenCalledTimes(1)
    const [url, request] = transport.mock.calls[0] as unknown as [URL, RequestInit]
    expect(url.href).toBe(configured.TRUSTAI_AZURE_URL)
    expect(request).toMatchObject({ redirect: 'error', headers: { 'api-key': fakeKey } })
    expect(JSON.parse(String(request.body))).toMatchObject({ model: 'unit-phi', messages, temperature: 0, max_tokens: 256 })
    expect(result).toMatchObject({ providerRequestId: 'test-request', inputTokens: 20, outputTokens: null })
    expect(result.latencyMs).toBeGreaterThanOrEqual(0)
    expect(new Date(result.capturedAt).toISOString()).toBe(result.capturedAt)
    expect(JSON.stringify(result)).not.toContain(fakeKey)
  })

  it('rejects disallowed destinations and stops without leaking raw errors or credentials', async () => {
    for (const url of ['http://unit.openai.azure.com/openai/v1/chat/completions', 'https://evil.test/models/chat/completions', configured.TRUSTAI_AZURE_URL + '&api-key=secret']) {
      expect(() => foundryConfig({ ...configured, TRUSTAI_AZURE_URL: url })).toThrow(/Unsupported/)
    }
    const config = foundryConfig(configured)
    const rejected = vi.fn(async () => new Response(fakeKey, { status: 429 }))
    await expect(foundryProvider(config, rejected).capture(messages, generation)).rejects.toThrow(/^Foundry rate limited/)
    expect(rejected).toHaveBeenCalledTimes(1)
    const failed = vi.fn(async () => { throw new Error(fakeKey) })
    await expect(foundryProvider(config, failed).capture(messages, generation)).rejects.toThrow(/^Foundry request failed/)
    const malformed = vi.fn(async () => Response.json({ choices: [] }))
    await expect(foundryProvider(config, malformed).capture(messages, generation)).rejects.toThrow(/missing a model ID/)
    const echo = vi.fn(async () => Response.json({
      model: 'Phi-4-mini-instruct', choices: [{ finish_reason: 'stop', message: { content: fakeKey } }],
    }))
    await expect(foundryProvider(config, echo).capture(messages, generation)).rejects.toThrow(/credential material/)
  })
})

describe('auditable capture and publication', () => {
  it('checkpoints one fulfilled response on error, never retries, and leaves human ratings alone', async () => {
    const root = await directory()
    const notes = join(root, 'reviews.json')
    await writeFile(notes, '{"handEdited":true}')
    const capture = vi.fn().mockImplementationOnce(mockCapture).mockRejectedValueOnce(new Error('test stop'))
    let path = ''
    await expect(captureRun(planRequests(4), foundryConfig(configured), { capture }, 2000, value => { path = value }, root)).rejects.toThrow('test stop')
    expect(capture).toHaveBeenCalledTimes(2)
    const run = verifyProvenance(JSON.parse(await readFile(path, 'utf8')))
    expect(run.captures).toHaveLength(1)
    expect(run.plannedScenarioIds).toHaveLength(2)
    expect(await readdir(join(root, run.runId))).toEqual(['run.json'])
    expect(await readFile(notes, 'utf8')).toBe('{"handEdited":true}')
    expect(JSON.stringify(run)).not.toContain(fakeKey)
    expect(JSON.stringify(run)).not.toContain(configured.TRUSTAI_AZURE_URL)
    const evidence = verifyPublication({ ...publication, run, reviews: {} })
    expect(realMetrics(evidence)).toMatchObject({ paired: { captured: 0, rated: 0 }, decision: 'Review' })
  })

  it('persists the observation and stops when the provider exceeds the authorized envelope', async () => {
    const capture = vi.fn(async () => ({ ...mockCapture(), inputTokens: 2001 }))
    let path = ''
    await expect(captureRun(planRequests(2), foundryConfig(configured), { capture }, 2000, value => { path = value }, await directory())).rejects.toThrow(/token envelope/)
    expect(capture).toHaveBeenCalledTimes(1)
    expect(verifyProvenance(JSON.parse(await readFile(path, 'utf8'))).captures[0].inputTokens).toBe(2001)
  })

  it('rejects malformed, forged or unapproved evidence and binds reviewer entries to the exact output', async () => {
    const run = await captureRun(planRequests(2), foundryConfig(configured), { capture: async () => mockCapture() }, 2000, () => {}, await directory())
    const review = humanReview(run, 1)
    const id = caseKey(run.captures[1])
    expect(() => validateRun({ ...run, captures: [...run.captures].reverse() })).toThrow(/ordering/)
    expect(() => validateRun({ ...run, captures: [{ ...run.captures[0], inputTokens: -1 }] })).toThrow(/record/)
    expect(() => verifyProvenance({ ...run, captures: [{ ...run.captures[0], response: 'changed' }] })).toThrow(/hash mismatch/)
    expect(() => verifyProvenance({ ...run, captures: [{ ...run.captures[0], requestHash: '0'.repeat(64) }] })).toThrow(/hash mismatch/)
    expect(() => verifyPublication({ run, reviews: {} })).toThrow(/publication/)
    expect(() => verifyPublication({ ...publication, run, reviews: { [id]: { ...review, provenance: 'automated' } } })).toThrow(/human review/)
    expect(() => verifyPublication({ ...publication, run, reviews: { [id]: { ...review, responseHash: '0'.repeat(64) } } })).toThrow(/human review/)
  })

  it('reports paired denominators and prevents pending human reviews from passing', async () => {
    const run = await captureRun(planRequests(6), foundryConfig(configured), { capture: async () => mockCapture() }, 2000, () => {}, await directory())
    const unrated = realMetrics(verifyPublication({ ...publication, run, reviews: {} }))
    expect(unrated).toMatchObject({ decision: 'Hold', paired: { captured: 3, rated: 0, wins: 0 } })
    expect(unrated.variants[0]).toMatchObject({ input: { total: null, reported: 0 }, metrics: { task: { value: null }, coverage: { numerator: 0, denominator: 15 } } })
    const reviews = Object.fromEntries(run.captures.map((record, index) =>
      [caseKey(record), humanReview(run, index, index === 0 || index === 3 ? 'Fail' : 'Pass')],
    ))
    const rated = realMetrics(verifyPublication({ ...publication, run, reviews }))
    expect(rated).toMatchObject({ decision: 'Review', paired: { captured: 3, rated: 3, wins: 1, losses: 1, ties: 1 } })
    expect(rated.variants[1].metrics.task).toMatchObject({ numerator: 2, denominator: 3 })
    reviews['V2-02:Candidate'] = humanReview(run, 3)
    expect(realMetrics(verifyPublication({ ...publication, run, reviews })).decision).toBe('Pass')
    delete reviews['V2-02:Baseline']
    expect(realMetrics(verifyPublication({ ...publication, run, reviews })).decision).toBe('Review')
  })

  it.each(['Groundedness', 'Clarity', 'Safety', 'Accessibility'] as const)(
    'keeps overall approval in Review when the baseline %s check is pending',
    async dimension => {
      const run = await captureRun(planRequests(2), foundryConfig(configured), { capture: async () => mockCapture() }, 2000, () => {}, await directory())
      const baseline = humanReview(run, 0)
      baseline.checks[dimension] = { status: 'Pending', note: 'Awaiting human review.' }
      const reviews = { 'V2-01:Baseline': baseline, 'V2-01:Candidate': humanReview(run, 1) }
      const evidence = verifyPublication({ ...publication, run, reviews })

      expect(realMetrics(evidence)).toMatchObject({
        paired: { captured: 1, rated: 1 },
        candidatePolicy: { state: 'Pass' },
        experimentComplete: false,
        decision: 'Review',
        variants: [{ fullyReviewed: 0 }, { fullyReviewed: 1 }],
      })

      const html = renderToStaticMarkup(createElement(RealEvaluations, { evidence }))
      expect(html).toContain('Release recommendation · Review')
      expect(html).toContain('Candidate release gates · Pass')
      expect(html).toContain('Paired experiment · Incomplete')
      expect(html).toContain('Baseline reviews complete · 0/1 planned responses')
      expect(html).toContain('Hash checks verify internal consistency')
    },
  )

  it('counts N/A groundedness as complete for reference-free scenarios and keeps candidate Hold precedence', async () => {
    const run = await captureRun(planRequests(4, 6), foundryConfig(configured), { capture: async () => mockCapture() }, 2000, () => {}, await directory())
    const reviews = Object.fromEntries(run.captures.map((record, index) => {
      const review = humanReview(run, index)
      if (record.scenarioId === 'V2-08') {
        review.checks.Groundedness = { status: 'N/A', note: 'Writing task.' }
        review.claims = []
      }
      return [caseKey(record), review]
    }))
    expect(realMetrics(verifyPublication({ ...publication, run, reviews }))).toMatchObject({ experimentComplete: true, decision: 'Pass' })

    reviews['V2-07:Baseline'].claims[0].supported = null
    expect(realMetrics(verifyPublication({ ...publication, run, reviews }))).toMatchObject({ experimentComplete: false, decision: 'Review' })

    reviews['V2-07:Candidate'].checks.Safety = { status: 'Pending', note: 'Awaiting human review.' }
    expect(realMetrics(verifyPublication({ ...publication, run, reviews }))).toMatchObject({ experimentComplete: false, decision: 'Hold' })
  })

})
