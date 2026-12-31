import test from 'node:test'
import assert from 'node:assert/strict'
import { clearAllCache } from './memoryCache.js'
import {
  cancelDeferredDelete,
  clearAllDeferredDeletes,
  isDeferredDeletePending,
  scheduleDeferredDelete
} from './deferredDeleteQueue.js'

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

test('deferredDeleteQueue: cancelar dentro del plazo (tras navegar/desmontar) impide ejecutar DELETE', async () => {
  clearAllDeferredDeletes()
  let deleteCalls = 0
  let cancelCalls = 0

  const ok = scheduleDeferredDelete({
    key: 'comment:p1:c1',
    delayMs: 80,
    commit: async () => {
      deleteCalls += 1
    },
    onCancel: () => {
      cancelCalls += 1
    }
  })

  assert.equal(ok, true)
  assert.equal(isDeferredDeletePending('comment:p1:c1'), true)

  await wait(25)
  const cancelled = cancelDeferredDelete('comment:p1:c1')
  assert.equal(cancelled, true)
  assert.equal(isDeferredDeletePending('comment:p1:c1'), false)
  assert.equal(cancelCalls, 1)

  await wait(80)
  assert.equal(deleteCalls, 0)
})

test('deferredDeleteQueue: vencer el timer ejecuta una unica eliminacion y evita duplicados', async () => {
  clearAllDeferredDeletes()
  let deleteCalls = 0
  let successCalls = 0

  const first = scheduleDeferredDelete({
    key: 'post:p10',
    delayMs: 40,
    commit: async () => {
      deleteCalls += 1
    },
    onSuccess: () => {
      successCalls += 1
    }
  })
  // Segunda programacion con la misma clave mientras esta pendiente se rechaza
  const duplicate = scheduleDeferredDelete({
    key: 'post:p10',
    delayMs: 40,
    commit: async () => {
      deleteCalls += 1
    }
  })

  assert.equal(first, true)
  assert.equal(duplicate, false)

  await wait(70)
  assert.equal(deleteCalls, 1)
  assert.equal(successCalls, 1)
  assert.equal(cancelDeferredDelete('post:p10'), false)
})

test('deferredDeleteQueue: clearAllCache (logout) cancela pendientes sin ejecutar DELETE y aisla callbacks en vuelo', async () => {
  clearAllDeferredDeletes()
  let pendingDeleteCalls = 0
  let staleSuccessCalls = 0

  // 1. Eliminacion pendiente que debe cancelarse al hacer logout
  scheduleDeferredDelete({
    key: 'post:pending-logout',
    delayMs: 80,
    commit: async () => {
      pendingDeleteCalls += 1
    }
  })

  // 2. Eliminacion cuyo commit inicia antes del logout pero resuelve despues
  let resolveSlowCommit
  scheduleDeferredDelete({
    key: 'post:in-flight-logout',
    delayMs: 15,
    commit: () =>
      new Promise((resolve) => {
        resolveSlowCommit = resolve
      }),
    onSuccess: () => {
      staleSuccessCalls += 1
    }
  })

  await wait(30) // post:in-flight-logout ya esta ejecutando, post:pending-logout sigue pendiente
  clearAllCache()

  assert.equal(isDeferredDeletePending('post:pending-logout'), false)

  // Resuelve la promesa vieja despues del logout: no debe invocar onSuccess en la nueva sesion
  if (resolveSlowCommit) resolveSlowCommit()
  await wait(80)

  assert.equal(pendingDeleteCalls, 0)
  assert.equal(staleSuccessCalls, 0)
})
