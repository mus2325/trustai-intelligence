import { identifier, matchesPhiDeployment, type Capture, type Run } from '../experiments/evidence.ts'
import { integer, object, text, type promptMessages } from '../experiments/benchmark.ts'

export type CaptureResult = Omit<Capture, 'scenarioId' | 'strategy' | 'requestHash' | 'responseHash'>
export interface ModelProvider {
  capture(messages: ReturnType<typeof promptMessages>, generation: Run['generation']): Promise<CaptureResult>
}

export function foundryConfig(env: NodeJS.ProcessEnv) {
  const { TRUSTAI_AZURE_URL: url, TRUSTAI_AZURE_KEY: key, TRUSTAI_AZURE_DEPLOYMENT: deployment, TRUSTAI_AZURE_VERSION: deploymentVersion } = env
  let endpoint: URL
  try { endpoint = new URL(url ?? '') } catch { throw new Error('Set the full chat completions URL from Foundry View code.') }
  // Official Azure hosts and HTTPS only. Reject redirects to avoid forwarding the key.
  if (endpoint.protocol !== 'https:' || !/^[a-z0-9-]+\.(services\.ai|openai|inference\.ai)\.azure\.com$/.test(endpoint.hostname) ||
    endpoint.username || endpoint.password || endpoint.port || endpoint.hash ||
    !endpoint.pathname.endsWith('/chat/completions') || [...endpoint.searchParams.keys()].some(name => name !== 'api-version') ||
    endpoint.searchParams.getAll('api-version').length > 1) throw new Error('Unsupported Foundry chat completions URL.')
  if (!text(key) || /[\s\x00-\x1f]/.test(key) || !identifier(deployment) || !identifier(deploymentVersion)) {
    throw new Error('Set the Foundry key, deployment name, and verified deployment model version.')
  }
  if (endpoint.href.includes(key) || deployment.includes(key) || deploymentVersion.includes(key)) {
    throw new Error('Foundry connection fields contain credential material.')
  }
  const deploymentInPath = endpoint.pathname.match(/\/deployments\/([^/]+)\//)
  if (deploymentInPath && deploymentInPath[1] !== deployment) throw new Error('Deployment name differs from the Foundry URL.')
  return { endpoint, key, deployment, deploymentVersion }
}

export function completionBody(deployment: string, messages: ReturnType<typeof promptMessages>, generation: Run['generation']) {
  return { model: deployment, messages, temperature: generation.temperature, max_tokens: generation.maxOutputTokens }
}

export function foundryProvider(config: ReturnType<typeof foundryConfig>, transport: typeof fetch = fetch): ModelProvider {
  return {
    async capture(messages, generation) {
      const started = performance.now()
      const signal = AbortSignal.timeout(30_000)
      let response: Response
      try {
        response = await transport(config.endpoint, {
          method: 'POST', redirect: 'error', signal,
          headers: { 'content-type': 'application/json', 'api-key': config.key },
          body: JSON.stringify(completionBody(config.deployment, messages, generation)),
        })
      } catch {
        throw new Error('Foundry request failed or timed out. No automatic retry.')
      }
      if (response.status === 429) throw new Error('Foundry rate limited the request (429). Capture stopped; no retry.')
      if (!response.ok) throw new Error(`Foundry returned HTTP ${response.status}. Capture stopped.`)
      let payload: unknown
      try { payload = await response.json() } catch { throw new Error('Foundry returned unreadable JSON.') }
      const latencyMs = Math.round(performance.now() - started)
      if (!object(payload) || !identifier(payload.model) || !Array.isArray(payload.choices) || payload.choices.length !== 1) {
        throw new Error('Foundry response is missing a model ID or single completion.')
      }
      if (!matchesPhiDeployment(payload.model, config.deployment)) {
        throw new Error('Foundry reported a model outside the configured Phi-4-mini-instruct deployment.')
      }
      const choice: unknown = payload.choices[0]
      if (!object(choice) || !object(choice.message) || !text(choice.message.content) || !identifier(choice.finish_reason)) {
        throw new Error('Foundry response has no usable completion.')
      }
      const usage = object(payload.usage) ? payload.usage : {}
      const requestId = response.headers.get('apim-request-id') ?? response.headers.get('x-request-id') ?? payload.id
      const result: CaptureResult = {
        response: choice.message.content, providerModel: payload.model, providerRequestId: identifier(requestId) ? requestId : null,
        finishReason: choice.finish_reason, capturedAt: new Date().toISOString(), latencyMs,
        inputTokens: integer(usage.prompt_tokens) ? usage.prompt_tokens : null,
        outputTokens: integer(usage.completion_tokens) ? usage.completion_tokens : null,
      }
      if ([result.response, result.providerModel, result.finishReason, result.providerRequestId].some(value => value?.includes(config.key))) {
        throw new Error('Foundry response contained credential material. Capture stopped.')
      }
      return result
    },
  }
}
