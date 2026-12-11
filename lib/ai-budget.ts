// Per-process budget for the local inference service.
const windows = new Map<string, {count: number, until: number}>()
export function allowInference(userId: string, now = Date.now()) {
  for (const [key, entry] of windows) if (entry.until <= now) windows.delete(key)
  const entry = windows.get(userId) ?? {count: 0, until: now + 60000}
  if (entry.count >= 20 || (!windows.has(userId) && windows.size >= 2000)) return false
  entry.count++
  windows.set(userId, entry)
  return true
}
