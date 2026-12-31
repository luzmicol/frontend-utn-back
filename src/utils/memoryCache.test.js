import test from 'node:test'
import assert from 'node:assert/strict'
import {
  CACHE_TTL,
  SHARED_CACHE_KEYS,
  fetchWithCache,
  getCachedData,
  invalidateCache,
  clearAllCache
} from './memoryCache.js'

test('memoryCache: expone TTL diferenciados y deduplica requests concurrentes', async () => {
  clearAllCache()
  assert.equal(CACHE_TTL.FEED, 60000)
  assert.equal(CACHE_TTL.SUGGESTIONS, 120000)
  assert.equal(CACHE_TTL.TRENDING, 120000)
  assert.equal(CACHE_TTL.COMMUNITIES, 180000)
  assert.equal(CACHE_TTL.PROFILE, 90000)
  assert.equal(CACHE_TTL.NOTIFICATIONS, 30000)

  let calls = 0
  const [r1, r2] = await Promise.all([
    fetchWithCache(
      SHARED_CACHE_KEYS.PUBLIC_USERS_PAGE1,
      async () => {
        calls += 1
        await new Promise((r) => setTimeout(r, 15))
        return ['u1']
      },
      { ttlMs: 80 }
    ),
    fetchWithCache(SHARED_CACHE_KEYS.PUBLIC_USERS_PAGE1, async () => {
      calls += 1
      return ['u2']
    }, { ttlMs: 80 })
  ])

  assert.equal(calls, 1)
  assert.deepEqual(r1, ['u1'])
  assert.deepEqual(r2, ['u1'])
  assert.equal(getCachedData(SHARED_CACHE_KEYS.PUBLIC_USERS_PAGE1).isFresh, true)

  await new Promise((r) => setTimeout(r, 95))
  assert.equal(getCachedData(SHARED_CACHE_KEYS.PUBLIC_USERS_PAGE1).isFresh, false)
})

test('memoryCache race condition (clave exacta): GET lento previo a invalidateCache no repuebla ni sobrescribe GET nuevo', async () => {
  clearAllCache()

  let resolveOld
  let resolveNew
  const oldPromise = fetchWithCache(
    'feed:posts',
    () => new Promise((r) => { resolveOld = r }),
    { ttlMs: CACHE_TTL.FEED }
  )
  await Promise.resolve()

  // Invalidar antes de que termine el GET lento
  invalidateCache('feed:posts')

  // Iniciar nueva peticion para la misma clave
  const newPromise = fetchWithCache(
    'feed:posts',
    () => new Promise((r) => { resolveNew = r }),
    { ttlMs: CACHE_TTL.FEED }
  )
  await Promise.resolve()

  // Escenario A: resuelve primero la peticion antigua y luego la nueva
  resolveOld({ posts: ['stale_old'] })
  await oldPromise
  assert.equal(getCachedData('feed:posts'), null, 'La respuesta antigua no debe guardarse en cache')

  resolveNew({ posts: ['fresh_new'] })
  await newPromise
  assert.deepEqual(getCachedData('feed:posts')?.data, { posts: ['fresh_new'] })

  // Escenario B: nueva resuelve primero y antigua resuelve despues (no debe sobrescribir)
  clearAllCache()
  let resolveOld2
  let resolveNew2
  const oldP2 = fetchWithCache('feed:posts', () => new Promise((r) => { resolveOld2 = r }), { ttlMs: CACHE_TTL.FEED })
  await Promise.resolve()
  invalidateCache('feed:posts')
  const newP2 = fetchWithCache('feed:posts', () => new Promise((r) => { resolveNew2 = r }), { ttlMs: CACHE_TTL.FEED })
  await Promise.resolve()

  resolveNew2({ posts: ['fresh_v2'] })
  await newP2
  assert.deepEqual(getCachedData('feed:posts')?.data, { posts: ['fresh_v2'] })

  resolveOld2({ posts: ['stale_v2'] })
  await oldP2
  assert.deepEqual(getCachedData('feed:posts')?.data, { posts: ['fresh_v2'] })
})

test('memoryCache race condition (prefijo): invalidateCache("profile:posts:") bloquea solo claves del prefijo y preserva claves ajenas', async () => {
  clearAllCache()

  let resolvePosts
  let resolveUser
  const postsPromise = fetchWithCache(
    'profile:posts:u1',
    () => new Promise((r) => { resolvePosts = r }),
    { ttlMs: CACHE_TTL.PROFILE }
  )
  const userPromise = fetchWithCache(
    'profile:user:u1',
    () => new Promise((r) => { resolveUser = r }),
    { ttlMs: CACHE_TTL.PROFILE }
  )
  await Promise.resolve()

  invalidateCache('profile:posts:')

  resolvePosts({ posts: ['stale_profile_post'] })
  resolveUser({ _id: 'u1', nombre: 'Mateo' })
  await Promise.all([postsPromise, userPromise])

  assert.equal(getCachedData('profile:posts:u1'), null)
  assert.deepEqual(getCachedData('profile:user:u1')?.data, { _id: 'u1', nombre: 'Mateo' })
})

test('memoryCache aislamiento entre sesiones: clearAllCache incrementa cacheEpoch e impide contaminacion', async () => {
  clearAllCache()

  let resolveSessionA
  const pA = fetchWithCache(
    'feed:posts',
    () => new Promise((r) => { resolveSessionA = r }),
    { ttlMs: CACHE_TTL.FEED }
  )
  await Promise.resolve()

  clearAllCache()

  resolveSessionA({ posts: ['cuenta_A'] })
  await pA
  assert.equal(getCachedData('feed:posts'), null)
})
