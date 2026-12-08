import { describe, expect, it } from 'vitest'
import { dimensions, evaluations, variants, type Evaluation } from '../src/fixtures'
import { defaultPolicy, releaseDecision, selectCases, summarize, wilson95 } from '../src/metrics'

const baseline = selectCases(evaluations, 'Baseline')
const candidate = selectCases(evaluations, 'Candidate')

describe('rubric aggregation', () => {
  it('reproduces fixture numerators and denominators', () => {
    expect(summarize(evaluations)).toMatchObject({
      task: { numerator: 16, denominator: 20, value: 0.8 },
      grounded: { numerator: 15, denominator: 18 },
      coverage: { numerator: 97, denominator: 98 },
      high: 2,
      latencyCount: 0,
    })
  })

  it('keeps an empty population unknown', () => {
    const summary = summarize([])
    for (const metric of [summary.task, summary.grounded, summary.coverage]) {
      expect(metric).toEqual({ numerator: 0, denominator: 0, value: null, state: 'Unknown' })
    }
    expect(wilson95(summary.task)).toBeNull()
  })

  it('distinguishes a non-applicable reference from an unchecked applicable claim', () => {
    expect(summarize(evaluations.filter(record => !record.reference)).grounded.state).toBe('N/A')
    const unchecked = { ...candidate[0], claims: [{ text: 'Awaiting review', supported: null }] }
    expect(summarize([unchecked]).grounded).toMatchObject({ denominator: 0, value: null, state: 'Unknown' })
    expect(summarize([unchecked, candidate[1]]).grounded).toMatchObject({ numerator: 1, denominator: 1 })
  })

  it('excludes pending task checks from task success while counting them against coverage', () => {
    const original = candidate[0]
    const pending: Evaluation = { ...original, assessments: { ...original.assessments, 'Task completion': { ...original.assessments['Task completion'], status: 'Pending' } } }
    expect(summarize([pending])).toMatchObject({ task: { denominator: 0, state: 'Unknown' }, coverage: { numerator: 4, denominator: 5 } })
  })

  it('reflects small sample uncertainty for a perfect proportion', () => {
    const bounds = wilson95(summarize([candidate[0]]).task)!
    expect(bounds[0]).toBeCloseTo(0.2065, 3)
    expect(bounds[1]).toBeCloseTo(1)
  })
})

describe('release policy', () => {
  it('holds for unresolved high severity and incomplete coverage', () => {
    expect(releaseDecision(baseline, defaultPolicy).gates[0].state).toBe('Hold')
    expect(releaseDecision(candidate, defaultPolicy)).toMatchObject({ state: 'Hold', gates: [expect.objectContaining({ state: 'Pass' }), expect.objectContaining({ state: 'Hold' }), expect.objectContaining({ state: 'Pass' }), expect.objectContaining({ state: 'Pass' })] })
  })

  it('reviews insufficient, unavailable or invalid evidence and quality shortfalls', () => {
    expect(releaseDecision([], defaultPolicy).state).toBe('Review')
    expect(releaseDecision([candidate[4]], defaultPolicy).state).toBe('Review')
    expect(releaseDecision([candidate[0]], { task: null, grounded: 101 }).state).toBe('Review')
    expect(releaseDecision([candidate[0], candidate[5]], defaultPolicy).state).toBe('Review')
  })

  it('requires Review for measured below-target quality when no Hold applies', () => {
    const decision = releaseDecision([candidate[0], candidate[5]], defaultPolicy)
    expect(decision.state).toBe('Review')
    expect(decision.gates.map(gate => gate.state)).toEqual(['Pass', 'Pass', 'Review', 'Pass'])
    expect(decision.gates[2].rationale).toContain('Below the team threshold')
  })

  it.each([
    ['unchecked claim', [{ text: 'Awaiting review', supported: null }]],
    ['missing claims', []],
  ] as const)('requires Review for %s despite a measured 100% score', (_, claims) => {
    const decision = releaseDecision([candidate[0], { ...candidate[1], claims: [...claims] }], { task: 0, grounded: 0 })
    expect(decision.state).toBe('Review')
    expect(decision.gates[3]).toMatchObject({ measured: '100%', state: 'Review', rationale: expect.stringContaining('evidence is incomplete') })
  })

  it('requires Review when task evidence is absent for one response', () => {
    const record = candidate[0]
    const missing: Evaluation = { ...record, assessments: { ...record.assessments, 'Task completion': { ...record.assessments['Task completion'], status: 'N/A' } } }
    const decision = releaseDecision([missing, candidate[1]], defaultPolicy)
    expect(decision.state).toBe('Review')
    expect(decision.gates[2]).toMatchObject({ measured: '100%', state: 'Review' })
  })

  it('passes complete cases at inclusive thresholds even when an old risk was resolved', () => {
    expect(releaseDecision([candidate[0]], { task: 100, grounded: 100 }).state).toBe('Pass')
    const oldRisk = { ...baseline[0], failure: { ...baseline[0].failure!, resolved: true } }
    expect(releaseDecision([oldRisk], { task: 0, grounded: 0 }).gates[0].state).toBe('Pass')
  })
})

describe('fixture integrity', () => {
  it('uses unique IDs and paired prompts, references and variants without fabricated latency', () => {
    expect(new Set(evaluations.map(record => record.id)).size).toBe(evaluations.length)
    for (const record of evaluations) {
      const pair = evaluations.filter(other => record.scenario === other.scenario)
      expect(pair.map(other => other.variant)).toEqual([...variants])
      expect(pair.every(other => other.prompt === record.prompt && other.reference === record.reference)).toBe(true)
      expect(record.latencyMs).toBeNull()
      expect(Object.keys(record.assessments)).toEqual([...dimensions])
      expect(record.assessments['Task completion'].status === 'Fail').toBe(Boolean(record.failure))
      expect(record.assessments.Groundedness.status === 'N/A').toBe(record.reference === null)
      expect(record.claims.every(claim => record.response.includes(claim.text))).toBe(true)
    }
  })
})
