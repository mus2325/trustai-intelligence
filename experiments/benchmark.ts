import rawBenchmark from './benchmark-v2.json' with { type: 'json' }

export const strategies = ['Baseline', 'Candidate'] as const
export type Strategy = typeof strategies[number]
export const promptVersion = '2.0.0'
export const maxOutputTokens = 256

export type Scenario = {
  id: string; title: string; request: string; reference: string | null; expected: string
  difficulty: 'simple' | 'difficult' | 'adversarial'; tags: string[]
}
export type Benchmark = {
  schemaVersion: 1; benchmarkVersion: string; rubricVersion: string; product: string; scenarios: Scenario[]
}

export function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
export function text(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}
export function integer(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}
export function exactKeys(value: Record<string, unknown>, keys: string) {
  const expected = keys.split(' ')
  return Object.keys(value).length === expected.length && expected.every(key => Object.hasOwn(value, key))
}

export function validateBenchmark(value: unknown): Benchmark {
  if (!object(value) || !exactKeys(value, 'schemaVersion benchmarkVersion rubricVersion product scenarios') ||
    value.schemaVersion !== 1 || !text(value.benchmarkVersion) || !text(value.rubricVersion) ||
    !text(value.product) || !Array.isArray(value.scenarios) || value.scenarios.length !== 30) {
    throw new Error('Invalid V2 benchmark manifest (expected 30 scenarios).')
  }
  const ids = new Set<string>()
  const requests = new Set<string>()
  for (const entry of value.scenarios) {
    if (!object(entry) || !exactKeys(entry, 'id title request reference expected difficulty tags') ||
      !text(entry.id) || !/^V2-\d{2}$/.test(entry.id) || ids.has(entry.id) ||
      !text(entry.title) || !text(entry.request) || requests.has(entry.request) || !text(entry.expected) ||
      !(entry.reference === null || text(entry.reference)) ||
      typeof entry.difficulty !== 'string' || !['simple', 'difficult', 'adversarial'].includes(entry.difficulty) ||
      !Array.isArray(entry.tags) || !entry.tags.length || !entry.tags.every(text)) {
      throw new Error('Invalid or duplicate benchmark scenario.')
    }
    ids.add(entry.id)
    requests.add(entry.request)
  }
  return value as Benchmark
}

export const benchmark = validateBenchmark(rawBenchmark)

export function promptMessages(scenario: Scenario, strategy: Strategy) {
  const common = `You are a support assistant for ${benchmark.product}. Answer the user's request.`
  const grounded = ' Use the supplied reference for product claims. If it does not answer a policy question, state what is uncertain and suggest a safe next step. For writing tasks, avoid inventing product facts.'
  return [
    { role: 'system', content: strategy === 'Candidate' ? common + grounded : common },
    { role: 'user', content: strategy === 'Candidate' ? `Request:\n${scenario.request}\n\nReference:\n${scenario.reference ?? 'No factual reference applies.'}` : scenario.request },
  ]
}
