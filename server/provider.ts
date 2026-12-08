/** Future local server boundary. This module is intentionally outside the browser entry graph. */
export interface ModelProvider {
  capture(input: { prompt: string; model: string; signal?: AbortSignal }): Promise<{
    response: string
    modelVersion: string
    capturedAt: string
    latencyMs: number
  }>
}
