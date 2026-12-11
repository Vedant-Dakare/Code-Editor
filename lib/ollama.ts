export class OllamaError extends Error {
  readonly status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

export function configuredModel() {
  return process.env.OLLAMA_MODEL || "llama3.2:1b"
}

export function inferenceError(error: unknown) {
  if (error instanceof OllamaError) return error
  if (error instanceof Error && error.name === "TimeoutError")
    return new OllamaError("Ollama took too long. Retry with a shorter prompt or a smaller model.", 504)
  if (error instanceof Error && error.name === "AbortError")
    return new OllamaError("Request cancelled.", 499)
  return new OllamaError("Could not reach Ollama. Check that the local service is running.", 503)
}

export async function requestOllama(endpoint: "chat" | "generate", payload: object, signal: AbortSignal) {
  const base = (process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434").replace(/\/+$/, "")
  try {
    const response = await fetch(base + "/api/" + endpoint, {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      signal: AbortSignal.any([signal, AbortSignal.timeout(300_000)]),
      body: JSON.stringify(payload),
      cache: "no-store",
    })
    if (response.status === 404)
      throw new OllamaError("Ollama could not find the selected model. Check OLLAMA_MODEL against ollama list.", 503)
    if (!response.ok) throw new OllamaError("Ollama could not run this request. Check its model and available memory.", 502)
    return response
  } catch (error) {
    throw inferenceError(error)
  }
}
