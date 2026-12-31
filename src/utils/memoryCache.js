const DEFAULT_TTL_MS = 30000
const MAX_CACHE_ENTRIES = 150

export const CACHE_TTL = {
  FEED: 60 * 1000,
  SUGGESTIONS: 120 * 1000,
  EXPLORE_POSTS: 120 * 1000,
  TRENDING: 120 * 1000,
  COMMUNITIES: 180 * 1000,
  PROFILE: 90 * 1000,
  NOTIFICATIONS: 30 * 1000
}

export const SHARED_CACHE_KEYS = {
  PUBLIC_USERS_PAGE1: 'users:public:p1:15',
  COMMUNITIES_ALL: 'communities:all',
  COMMUNITIES_ME: 'communities:me',
  FEED_POSTS: 'feed:posts',
  NOTIFICATIONS_LIST: 'notifications:list'
}

const cacheStore = new Map()
const inFlightRequests = new Map()
const cacheClearListeners = new Set()
let cacheEpoch = 0

export function getCacheEpoch() {
  return cacheEpoch
}

export function onCacheClear(listener) {
  if (typeof listener !== 'function') return () => {}
  cacheClearListeners.add(listener)
  return () => {
    cacheClearListeners.delete(listener)
  }
}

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
  for (const [key, flight] of inFlightRequests.entries()) {
    if (key === keyOrPrefix || key.startsWith(keyOrPrefix)) {
      flight.invalid = true
      inFlightRequests.delete(key)
    }
  }
}

export function clearAllCache() {
  cacheEpoch += 1
  cacheStore.clear()
  for (const flight of inFlightRequests.values()) {
    flight.invalid = true
  }
  inFlightRequests.clear()
  for (const listener of cacheClearListeners) {
    try {
      listener()
    } catch {
      // No interrumpir la limpieza si un listener falla
    }
  }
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

  const existingFlight = inFlightRequests.get(key)
  if (existingFlight) {
    return existingFlight.promise
  }

  const requestEpoch = cacheEpoch
  const flight = { promise: null, invalid: false }
  const promise = Promise.resolve()
    .then(() => fetcher())
    .then((result) => {
      // Evita contaminar la cache tras logout/cambio de cuenta o invalidacion ocurrida durante el request
      if (requestEpoch === cacheEpoch && !flight.invalid) {
        setCachedData(key, result, ttlMs)
      }
      return result
    })
    .finally(() => {
      if (inFlightRequests.get(key) === flight) {
        inFlightRequests.delete(key)
      }
    })

  flight.promise = promise
  inFlightRequests.set(key, flight)
  return promise
}
