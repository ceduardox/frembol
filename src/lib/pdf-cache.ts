import { createHash } from 'crypto'

type CacheEntry = {
  buffer: Uint8Array
  createdAt: number
}

const MAX_ENTRIES = 16
const TTL_MS = 10 * 60 * 1000
const cache = new Map<string, CacheEntry>()

export function pdfCacheKey(payload: unknown) {
  return createHash('sha256').update(JSON.stringify(payload)).digest('hex')
}

export function getCachedPdf(key: string): Uint8Array | null {
  const entry = cache.get(key)
  if (!entry) return null
  if (Date.now() - entry.createdAt > TTL_MS) {
    cache.delete(key)
    return null
  }
  cache.delete(key)
  cache.set(key, entry)
  return entry.buffer
}

export function setCachedPdf(key: string, buffer: Uint8Array) {
  cache.delete(key)
  cache.set(key, { buffer, createdAt: Date.now() })
  while (cache.size > MAX_ENTRIES) {
    const oldest = cache.keys().next().value
    if (oldest === undefined) break
    cache.delete(oldest)
  }
}
