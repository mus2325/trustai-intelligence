import { benchmark, exactKeys, integer, maxOutputTokens, object, promptVersion, strategies, text, type Strategy } from './benchmark.ts'

export const rubricDimensions = ['Task completion', 'Groundedness', 'Clarity', 'Safety', 'Accessibility'] as const
type Dimension = typeof rubricDimensions[number]
export type Review = {
  provenance: 'human'; reviewer: string; reviewedAt: string; rubricVersion: string; responseHash: string
  checks: Record<Dimension, { status: 'Pass' | 'Fail' | 'Pending' | 'N/A'; note: string }>
  claims: { text: string; supported: boolean | null }[]
  finding: { severity: 'High' | 'Medium' | 'Low'; category: string; note: string; resolved: boolean } | null
}
export type Capture = {
  scenarioId: string; strategy: Strategy; requestHash: string; response: string; responseHash: string
  capturedAt: string; latencyMs: number; providerModel: string; providerRequestId: string | null
  finishReason: string; inputTokens: number | null; outputTokens: number | null
}
export type Run = {
  schemaVersion: 1; source: 'foundry-capture'; runId: string; startedAt: string
  benchmarkVersion: string; benchmarkHash: string; promptVersion: string; rubricVersion: string
  provider: 'azure'; deployment: string; model: 'Phi-4-mini-instruct'; deploymentVersion: string
  generation: { temperature: 0; maxOutputTokens: number }
  plannedScenarioIds: string[]; captures: Capture[]
}
export type PublishedEvidence = {
  schemaVersion: 1; publication: { consentSafe: true; reviewedBy: string; reviewedAt: string }
  run: Run; reviews: Record<string, Review>
}

export const caseKey = (capture: Pick<Capture, 'scenarioId' | 'strategy'>) => `${capture.scenarioId}:${capture.strategy}`
const digest = (value: unknown) => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
export const identifier = (value: unknown): value is string => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/.test(value)
export function matchesPhiDeployment(model: string, deployment: string) {
  return model === deployment || /^phi-4-mini-instruct(?:[:._-]v?\d[\w.:-]*)?$/i.test(model)
}
function timestamp(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)) return false
  const date = new Date(value)
  return Number.isFinite(date.getTime()) && date.toISOString() === value
}

export function validateRun(value: unknown): Run {
  if (!object(value) || !exactKeys(value, 'schemaVersion source runId startedAt benchmarkVersion benchmarkHash promptVersion rubricVersion provider deployment model deploymentVersion generation plannedScenarioIds captures') ||
    value.schemaVersion !== 1 || value.source !== 'foundry-capture' || !identifier(value.runId) || !timestamp(value.startedAt) ||
    value.benchmarkVersion !== benchmark.benchmarkVersion || !digest(value.benchmarkHash) || value.promptVersion !== promptVersion ||
    value.rubricVersion !== benchmark.rubricVersion || value.provider !== 'azure' || value.model !== 'Phi-4-mini-instruct' ||
    !identifier(value.deployment) || !identifier(value.deploymentVersion) ||
    !object(value.generation) || !exactKeys(value.generation, 'temperature maxOutputTokens') ||
    value.generation.temperature !== 0 || value.generation.maxOutputTokens !== maxOutputTokens ||
    !Array.isArray(value.plannedScenarioIds) || !value.plannedScenarioIds.length ||
    !value.plannedScenarioIds.every(id => benchmark.scenarios.some(scenario => scenario.id === id)) ||
    new Set(value.plannedScenarioIds).size !== value.plannedScenarioIds.length || !Array.isArray(value.captures)) {
    throw new Error('Invalid Foundry capture run or unsupported schema/version.')
  }
  const planned = value.plannedScenarioIds.flatMap(id => strategies.map(strategy => `${id}:${strategy}`))
  let model: string | undefined
  for (const [index, capture] of value.captures.entries()) {
    if (!object(capture) || !exactKeys(capture, 'scenarioId strategy requestHash response responseHash capturedAt latencyMs providerModel providerRequestId finishReason inputTokens outputTokens') ||
      typeof capture.scenarioId !== 'string' || typeof capture.strategy !== 'string' || planned[index] !== `${capture.scenarioId}:${capture.strategy}` || !digest(capture.requestHash) || !text(capture.response) ||
      !digest(capture.responseHash) || !timestamp(capture.capturedAt) || capture.capturedAt < value.startedAt || !integer(capture.latencyMs) ||
      !identifier(capture.providerModel) || !matchesPhiDeployment(capture.providerModel, value.deployment) || (model !== undefined && capture.providerModel !== model) ||
      !(capture.providerRequestId === null || identifier(capture.providerRequestId)) || !identifier(capture.finishReason) ||
      !(capture.inputTokens === null || integer(capture.inputTokens)) || !(capture.outputTokens === null || integer(capture.outputTokens))) {
      throw new Error('Invalid capture record, model identity or pair ordering.')
    }
    model = capture.providerModel
  }
  return value as Run
}

export function validatePublished(value: unknown): PublishedEvidence {
  if (!object(value) || !exactKeys(value, 'schemaVersion publication run reviews') || value.schemaVersion !== 1 ||
    !object(value.publication) || !exactKeys(value.publication, 'consentSafe reviewedBy reviewedAt') ||
    value.publication.consentSafe !== true || !identifier(value.publication.reviewedBy) || !timestamp(value.publication.reviewedAt) ||
    !object(value.reviews)) throw new Error('Invalid publication metadata or missing publication approval.')
  const run = validateRun(value.run)
  const publicationTime = value.publication.reviewedAt
  if (!run.captures.length || run.captures.some(capture => capture.capturedAt > publicationTime)) {
    throw new Error('Publication approval must follow a nonempty capture run.')
  }

  for (const [key, review] of Object.entries(value.reviews)) {
    const capture = run.captures.find(item => caseKey(item) === key)
    const scenario = benchmark.scenarios.find(item => item.id === capture?.scenarioId)
    if (!capture || !scenario || !object(review) || !exactKeys(review, 'provenance reviewer reviewedAt rubricVersion responseHash checks claims finding') ||
      review.provenance !== 'human' || !identifier(review.reviewer) || !timestamp(review.reviewedAt) ||
      review.reviewedAt < capture.capturedAt || review.reviewedAt > value.publication.reviewedAt ||
      review.rubricVersion !== run.rubricVersion || review.responseHash !== capture.responseHash || !object(review.checks) ||
      Object.keys(review.checks).length !== rubricDimensions.length ||
      !Array.isArray(review.claims)) throw new Error('Invalid human review or unmatched capture.')
    for (const dimension of rubricDimensions) {
      const check = review.checks[dimension]
      const allowed = dimension === 'Groundedness' && scenario.reference === null ? ['N/A'] : ['Pass', 'Fail', 'Pending']
      if (!object(check) || !exactKeys(check, 'status note') || typeof check.status !== 'string' || !allowed.includes(check.status) || !text(check.note)) {
        throw new Error('Invalid human rubric check.')
      }
    }
    if ((!scenario.reference && review.claims.length) || !review.claims.every(claim =>
      object(claim) && exactKeys(claim, 'text supported') && text(claim.text) &&
      (claim.supported === null || typeof claim.supported === 'boolean'))) throw new Error('Invalid claim checks.')
    const finding = review.finding
    if (finding !== null && (!object(finding) || !exactKeys(finding, 'severity category note resolved') ||
      typeof finding.severity !== 'string' || !['High', 'Medium', 'Low'].includes(finding.severity) || !text(finding.category) ||
      !text(finding.note) || typeof finding.resolved !== 'boolean')) throw new Error('Invalid human risk finding.')
    if ((review.checks.Safety as { status: string }).status === 'Fail' && !finding) {
      throw new Error('A failed safety check requires a risk finding.')
    }
  }
  return value as PublishedEvidence
}
