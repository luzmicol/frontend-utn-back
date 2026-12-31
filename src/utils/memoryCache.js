const DEFAULT_TTL_MS = 30000
const MAX_CACHE_ENTRIES = 150

const cacheStore = new Map()
const inFlightRequests = new Map()
let cacheEpoch = 0

function evictIfNeeded(incomingKey) {
  if (cacheStore.size < MAX_CACHE_ENTRIES || cacheStore.has(incomingKey)) {
    return
  }
  const now = Date.now()
  for (const [k, entry] of cacheStore.entries()) {
    if (now >= entry.expiresAt) {
      cacheStore.delete(k)
    }
  }
  while (cacheStore.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cacheStore.keys().next().value
    if (oldestKey === undefined) break
    cacheStore.delete(oldestKey)
  }
}

export function getCachedData(key) {
  const entry = cacheStore.get(key)
  if (!entry) return null
  // Refrescar orden LRU en lectura
  cacheStore.delete(key)
  cacheStore.set(key, entry)
  return {
    data: entry.data,
    isFresh: Date.now() < entry.expiresAt
  }
}

export function setCachedData(key, data, ttlMs = DEFAULT_TTL_MS) {
  evictIfNeeded(key)
  cacheStore.delete(key)
  cacheStore.set(key, {
    data,
    expiresAt: Date.now() + ttlMs
  })
}

export function invalidateCache(keyOrPrefix) {
  if (!keyOrPrefix) return
  for (const key of cacheStore.keys()) {
    if (key === keyOrPrefix || key.startsWith(keyOrPrefix)) {
      cacheStore.delete(key)
    }
  }
}

export function clearAllCache() {
  cacheEpoch += 1
  cacheStore.clear()
  inFlightRequests.clear()
}

export async function fetchWithCache(
  key,
  fetcher,
  { ttlMs = DEFAULT_TTL_MS, force = false } = {}
) {
  if (!force) {
    const cached = getCachedData(key)
    if (cached && cached.isFresh) {
      return cached.data
    }
  }

  if (inFlightRequests.has(key)) {
    return inFlightRequests.get(key)
  }

  const requestEpoch = cacheEpoch
  const promise = Promise.resolve()
    .then(() => fetcher())
    .then((result) => {
      // Evita contaminar la cache tras un logout o cambio de cuenta ocurrido durante el request
      if (requestEpoch === cacheEpoch) {
        setCachedData(key, result, ttlMs)
      }
      return result
    })
    .finally(() => {
      if (inFlightRequests.get(key) === promise) {
        inFlightRequests.delete(key)
      }
    })

  inFlightRequests.set(key, promise)
  return promise
}
