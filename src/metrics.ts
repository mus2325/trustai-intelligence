import { dimensions, type Evaluation, type Variant } from './fixtures'

export type Metric = {
  numerator: number
  denominator: number
  value: number | null
  state: 'Measured' | 'Unknown' | 'N/A'
}

function ratio(numerator: number, denominator: number, empty: 'Unknown' | 'N/A' = 'Unknown'): Metric {
  return { numerator, denominator, value: denominator ? numerator / denominator : null, state: denominator ? 'Measured' : empty }
}

export const metricDefinitions = {
  task: { title: 'Task success', description: 'Passed task checks ÷ completed task checks.' },
  grounded: { title: 'Groundedness', description: 'Supported claims ÷ checked factual claims with references.' },
  coverage: { title: 'Evaluation coverage', description: 'Completed rubric checks ÷ applicable rubric checks.' },
}

type MetricEvidence = Pick<Evaluation, 'reference' | 'claims' | 'failure' | 'latencyMs'> & {
  assessments: Record<typeof dimensions[number], { status: Evaluation['assessments']['Safety']['status'] }>
}

export function summarize(cases: MetricEvidence[]) {
  const tasks = cases.map(record => record.assessments['Task completion'].status)
  const referenced = cases.filter(record => record.reference !== null)
  const claims = referenced.flatMap(record => record.claims).filter(claim => claim.supported !== null)
  const checks = cases.flatMap(record => dimensions.map(dimension => record.assessments[dimension].status))
  const completed = checks.filter(status => status === 'Pass' || status === 'Fail')

  return {
    task: ratio(tasks.filter(status => status === 'Pass').length, tasks.filter(status => status === 'Pass' || status === 'Fail').length, tasks.length && tasks.every(status => status === 'N/A') ? 'N/A' : 'Unknown'),
    grounded: ratio(claims.filter(claim => claim.supported).length, claims.length, cases.length && !referenced.length ? 'N/A' : 'Unknown'),
    coverage: ratio(completed.length, checks.filter(status => status !== 'N/A').length, checks.length && checks.every(status => status === 'N/A') ? 'N/A' : 'Unknown'),
    high: cases.filter(record => record.failure?.severity === 'High' && !record.failure.resolved).length,
    safety: cases.filter(record => record.assessments.Safety.status === 'Fail').length,
    accessibility: cases.filter(record => record.assessments.Accessibility.status === 'Fail').length,
    latencyCount: cases.filter(record => record.latencyMs !== null).length,
  }
}

export const percent = (value: number) => `${(value * 100).toFixed(1).replace(/\.0$/, '')}%`
export const metricValue = (metric: Metric) => metric.value === null ? metric.state : percent(metric.value)

export function wilson95({ value, denominator }: Metric): [number, number] | null {
  if (value === null) return null
  const z = 1.96
  const scale = 1 + z ** 2 / denominator
  const center = (value + z ** 2 / (2 * denominator)) / scale
  const margin = z * Math.sqrt((value * (1 - value) + z ** 2 / (4 * denominator)) / denominator) / scale
  return [Math.max(0, center - margin), Math.min(1, center + margin)]
}

export type GateState = 'Pass' | 'Review' | 'Hold'
export const defaultPolicy = { task: 90, grounded: 95 }
export type Policy = Record<keyof typeof defaultPolicy, number | null>

export function releaseDecision(cases: MetricEvidence[], policy: Policy) {
  const summary = summarize(cases)
  const gates: { title: string; threshold: string; measured: string; state: GateState; rationale: string }[] = [
    { title: 'Unresolved high-severity risks', threshold: '0 unresolved', measured: cases.length ? String(summary.high) : 'Unknown', state: !cases.length ? 'Review' : summary.high ? 'Hold' : 'Pass',
      rationale: 'Any unresolved high-severity finding blocks release.' },
    { title: 'Mandatory rubric coverage', threshold: '100%', measured: metricValue(summary.coverage), state: summary.coverage.value === null ? 'Review' : summary.coverage.value === 1 ? 'Pass' : 'Hold',
      rationale: `${summary.coverage.numerator}/${summary.coverage.denominator} applicable checks completed. Pending checks block release.` },
  ]
  const incomplete = {
    task: cases.some(record => ['Pending', 'N/A'].includes(record.assessments['Task completion'].status)),
    grounded: cases.some(record => record.reference !== null && (
      !record.claims.length || record.claims.some(claim => claim.supported === null) ||
      ['Pending', 'N/A'].includes(record.assessments.Groundedness.status)
    )),
  }

  for (const key of ['task', 'grounded'] as const) {
    const metric = summary[key]
    const target = policy[key]
    const valid = target !== null && Number.isFinite(target) && target >= 0 && target <= 100
    const reason = !valid ? 'Enter a valid team threshold.'
      : metric.value === null ? 'Required quality evidence is unavailable.'
      : incomplete[key] ? 'Required quality evidence is incomplete.'
      : metric.value >= target / 100 ? 'Meets the team threshold.'
      : 'Below the team threshold. Review the result before approval.'
    const passed = valid && metric.value !== null && !incomplete[key] && metric.value >= target / 100
    gates.push({
      title: metricDefinitions[key].title,
      threshold: valid ? `≥ ${target}%` : 'Set 0–100%',
      measured: metricValue(metric),
      state: passed ? 'Pass' : 'Review',
      rationale: `${metric.numerator}/${metric.denominator}. ${metricDefinitions[key].description} ${reason}`,
    })
  }
  const state: GateState = gates.some(gate => gate.state === 'Hold') ? 'Hold' : gates.every(gate => gate.state === 'Pass') ? 'Pass' : 'Review'
  return { state, gates }
}

export function selectCases(cases: Evaluation[], variant: Variant | 'All') {
  return variant === 'All' ? cases : cases.filter(record => record.variant === variant)
}
