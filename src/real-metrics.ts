import { benchmark, strategies, type Strategy } from '../experiments/benchmark'
import { caseKey, rubricDimensions, type Capture, type PublishedEvidence } from '../experiments/evidence'
import { defaultPolicy, releaseDecision, summarize } from './metrics'

export function realMetrics(evidence: PublishedEvidence) {
  const { run, reviews } = evidence
  const scenarioById = new Map(benchmark.scenarios.map(scenario => [scenario.id, scenario]))
  const captures = new Map(run.captures.map(capture => [caseKey(capture), capture]))
  const paired = { captured: 0, rated: 0, wins: 0, losses: 0, ties: 0 }
  for (const id of run.plannedScenarioIds) {
    const baseline = `${id}:Baseline`
    const candidate = `${id}:Candidate`
    if (!captures.has(baseline) || !captures.has(candidate)) continue
    paired.captured++
    const left = reviews[baseline]?.checks['Task completion'].status
    const right = reviews[candidate]?.checks['Task completion'].status
    if ((left !== 'Pass' && left !== 'Fail') || (right !== 'Pass' && right !== 'Fail')) continue
    paired.rated++
    if (left === right) paired.ties++
    else if (right === 'Pass') paired.wins++
    else paired.losses++
  }

  function variantMetrics(strategy: Strategy) {
    const rows = run.captures.filter(capture => capture.strategy === strategy)
    const cases = rows.map(capture => {
      const { reference } = scenarioById.get(capture.scenarioId)!
      const review = reviews[caseKey(capture)]
      const assessments = review?.checks ?? Object.fromEntries(rubricDimensions.map(dimension =>
        [dimension, { status: dimension === 'Groundedness' && reference === null ? 'N/A' : 'Pending' }],
      )) as NonNullable<typeof review>['checks']
      return { reference, assessments, claims: review?.claims ?? [], failure: review?.finding ?? undefined, latencyMs: capture.latencyMs }
    })
    const fullyReviewed = cases.filter(({ assessments, reference, claims }) =>
      rubricDimensions.every(dimension => {
        const { status } = assessments[dimension]
        return dimension === 'Groundedness' && reference === null ? status === 'N/A' : status === 'Pass' || status === 'Fail'
      }) && (reference === null || (claims.length > 0 && claims.every(claim => claim.supported !== null))),
    ).length
    const metrics = summarize(cases)
    const latency = rows.map(record => record.latencyMs).sort((a, b) => a - b)
    const middle = Math.floor(latency.length / 2)
    const medianMs = !latency.length ? null : latency.length % 2 ? latency[middle] : (latency[middle - 1] + latency[middle]) / 2
    const usage = (key: 'inputTokens' | 'outputTokens') => {
      const reported = rows.flatMap(record => record[key] === null ? [] : [record[key]])
      return { total: reported.length ? reported.reduce((a, b) => a + b, 0) : null, reported: reported.length }
    }
    return { strategy, captures: rows.length, fullyReviewed, metrics, medianMs, input: usage('inputTokens'), output: usage('outputTokens'), cases }
  }

  const variants = strategies.map(variantMetrics)
  const candidate = variants[1]
  const policy = releaseDecision(candidate.cases, defaultPolicy)
  const incompleteRun = paired.captured < run.plannedScenarioIds.length || run.captures.some(capture => capture.finishReason !== 'stop')
  const plannedPerStrategy = run.plannedScenarioIds.length
  const experimentComplete = !incompleteRun && variants.every(variant => variant.fullyReviewed === plannedPerStrategy)
  const decision = policy.state === 'Pass' && !experimentComplete ? 'Review' : policy.state
  return { paired, variants, decision, incompleteRun, experimentComplete, plannedPerStrategy, candidatePolicy: policy }
}

export function captureLabel(capture: Capture) {
  return `${capture.scenarioId} · ${capture.strategy}`
}
