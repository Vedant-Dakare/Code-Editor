export class RequestBodyError extends Error {
  constructor(public status: number, message: string) { super(message) }
}

export async function readJsonObject(request: Request, maxBytes: number) {
  const reader = request.body?.getReader()
  if (!reader) throw new RequestBodyError(400, "A JSON body is required")
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    while (true) {
      const {done, value} = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > maxBytes) {
        await reader.cancel()
        throw new RequestBodyError(413, "Request body is too large")
      }
      chunks.push(value)
    }
    const data: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"))
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error()
    return data
  } catch (cause) {
    if (cause instanceof RequestBodyError) throw cause
    throw new RequestBodyError(400, "Invalid JSON object")
  } finally { reader.releaseLock() }
}
