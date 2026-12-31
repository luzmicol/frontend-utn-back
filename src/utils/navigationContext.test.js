import test from 'node:test'
import assert from 'node:assert/strict'
import { clearAllCache } from './memoryCache.js'
import {
  canGoBackInApp,
  clearNavigationContext,
  getSavedScrollPosition,
  getScreenSnapshot,
  goBackSafely,
  recordNavigation,
  saveScreenSnapshot,
  saveScrollPosition
} from './navigationContext.js'

test('navigationContext: entrada directa no tiene historial interno y goBackSafely usa fallback', () => {
  clearNavigationContext()
  recordNavigation('key-direct-1', 'POP')
  assert.equal(canGoBackInApp(), false)

  const calls = []
  const usedHistory = goBackSafely((target) => calls.push(target), '/communities')
  assert.equal(usedHistory, false)
  assert.deepEqual(calls, ['/communities'])
})

test('navigationContext: cadena Feed -> Perfil A -> Post B -> Perfil C conserva cada paso y hace POP en orden', () => {
  clearNavigationContext()
  recordNavigation('k-feed', 'POP')
  recordNavigation('k-perfil-a', 'PUSH')
  recordNavigation('k-post-b', 'PUSH')
  recordNavigation('k-perfil-c', 'PUSH')

  saveScrollPosition('k-feed', { x: 0, y: 640 })
  saveScrollPosition('k-perfil-a', { x: 0, y: 310 })
  saveScrollPosition('k-post-b', { x: 0, y: 120 })

  saveScreenSnapshot('k-perfil-a', { activeTab: 'reposts' })

  assert.equal(canGoBackInApp(), true)
  const navCalls = []
  assert.equal(goBackSafely((t) => navCalls.push(t), '/'), true)
  assert.deepEqual(navCalls, [-1])

  // Simular POP a Post B
  recordNavigation('k-post-b', 'POP')
  assert.equal(getSavedScrollPosition('k-post-b').y, 120)
  assert.equal(canGoBackInApp(), true)

  // Simular POP a Perfil A
  recordNavigation('k-perfil-a', 'POP')
  assert.equal(getSavedScrollPosition('k-perfil-a').y, 310)
  assert.equal(getScreenSnapshot('k-perfil-a').activeTab, 'reposts')
  assert.equal(canGoBackInApp(), true)

  // Simular POP a Feed (origen inicial)
  recordNavigation('k-feed', 'POP')
  assert.equal(getSavedScrollPosition('k-feed').y, 640)
  assert.equal(canGoBackInApp(), false)
})

test('navigationContext: REPLACE reemplaza la clave actual sin duplicar historial', () => {
  clearNavigationContext()
  recordNavigation('k-feed', 'POP')
  recordNavigation('k-explore-1', 'PUSH')
  recordNavigation('k-explore-2', 'REPLACE')
  assert.equal(canGoBackInApp(), true)

  // Volver a Feed debe dejarnos en el origen (sin pasar por k-explore-1)
  recordNavigation('k-feed', 'POP')
  assert.equal(canGoBackInApp(), false)
})

test('navigationContext: clearAllCache (logout / cambio de cuenta) borra snapshots, scroll e historial', () => {
  clearNavigationContext()
  recordNavigation('k-feed', 'POP')
  recordNavigation('k-explore', 'PUSH')
  saveScrollPosition('k-explore', { x: 0, y: 880 })
  saveScreenSnapshot('k-explore', { activeTab: 'people', peopleQuery: 'ana' })

  // Al cerrar sesion o cambiar de cuenta AuthContext ejecuta clearAllCache()
  clearAllCache()

  assert.equal(canGoBackInApp(), false)
  assert.equal(getSavedScrollPosition('k-explore'), null)
  assert.equal(getScreenSnapshot('k-explore'), null)
})
