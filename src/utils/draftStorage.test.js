import test from 'node:test'
import assert from 'node:assert/strict'
import { clearAllCache, getCacheEpoch } from './memoryCache.js'
import { clearAllDrafts, clearDraft, getDraft, setDraft } from './draftStorage.js'

test('draftStorage: conserva borradores separados por conversacion y por scope', () => {
  clearAllDrafts()
  setDraft('user-1', 'chat', 'conv-a', 'Hola Mateo, te escribo en un rato')
  setDraft('user-1', 'chat', 'conv-b', 'Nos vemos en la comunidad')
  setDraft('user-1', 'comment', 'post-1', 'Excelente aporte!')

  assert.equal(getDraft('user-1', 'chat', 'conv-a'), 'Hola Mateo, te escribo en un rato')
  assert.equal(getDraft('user-1', 'chat', 'conv-b'), 'Nos vemos en la comunidad')
  assert.equal(getDraft('user-1', 'comment', 'post-1'), 'Excelente aporte!')
  assert.equal(getDraft('user-1', 'chat', 'conv-c'), '')
})

test('draftStorage: clearDraft elimina solo el borrador enviado y espacios vacios limpian el borrador', () => {
  clearAllDrafts()
  setDraft('user-1', 'chat', 'conv-a', 'Mensaje pendiente')
  setDraft('user-1', 'chat', 'conv-b', 'Otro borrador')

  clearDraft('user-1', 'chat', 'conv-a')
  assert.equal(getDraft('user-1', 'chat', 'conv-a'), '')
  assert.equal(getDraft('user-1', 'chat', 'conv-b'), 'Otro borrador')

  setDraft('user-1', 'chat', 'conv-b', '   ')
  assert.equal(getDraft('user-1', 'chat', 'conv-b'), '')
})

test('draftStorage: aislamiento estricto entre cuentas y limpieza automatica con clearAllCache()', () => {
  clearAllDrafts()
  setDraft('user-a', 'chat', 'conv-1', 'Borrador privado de A')

  // Usuario B nunca ve el borrador de Usuario A aunque coincida el ID de conversacion
  assert.equal(getDraft('user-b', 'chat', 'conv-1'), '')

  // Al cerrar sesion / cambiar cuenta AuthContext ejecuta clearAllCache()
  clearAllCache()
  assert.equal(getDraft('user-a', 'chat', 'conv-1'), '')
})

test('draftStorage: clearAllCache() seguido de cleanup con epoch obsoleto NO re-escribe el borrador', () => {
  clearAllDrafts()
  const sessionAEpoch = getCacheEpoch()
  setDraft('user-a', 'chat', 'conv-secret', 'Mensaje privado de A', {
    expectedEpoch: sessionAEpoch
  })
  assert.equal(getDraft('user-a', 'chat', 'conv-secret'), 'Mensaje privado de A')

  // Logout limpia cache e incrementa cacheEpoch
  clearAllCache()
  assert.equal(getDraft('user-a', 'chat', 'conv-secret'), '')

  // Cleanup tardio del componente desmontado intenta guardar con el epoch capturado de la sesion A
  const written = setDraft('user-a', 'chat', 'conv-secret', 'Mensaje privado de A', {
    expectedEpoch: sessionAEpoch
  })
  assert.equal(written, false)
  assert.equal(getDraft('user-a', 'chat', 'conv-secret'), '')
})
