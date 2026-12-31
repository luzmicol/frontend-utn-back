import { getCacheEpoch, onCacheClear } from './memoryCache.js'

const STORAGE_PREFIX = 'loop:draft:'
const MAX_MEMORY_DRAFTS = 80
const memoryDrafts = new Map()

function buildDraftKey(userId, scope, targetId) {
  if (!userId || !scope || !targetId) return null
  return `${STORAGE_PREFIX}${String(userId)}:${String(scope)}:${String(targetId)}`
}

function getStorage() {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage
    }
  } catch {
    // Fallback silencioso a memoria si sessionStorage esta restringido
  }
  return null
}

function setMemoryLru(key, value) {
  if (memoryDrafts.has(key)) {
    memoryDrafts.delete(key)
  } else if (memoryDrafts.size >= MAX_MEMORY_DRAFTS) {
    const oldest = memoryDrafts.keys().next().value
    if (oldest !== undefined) memoryDrafts.delete(oldest)
  }
  memoryDrafts.set(key, value)
}

export function getDraft(userId, scope, targetId) {
  const key = buildDraftKey(userId, scope, targetId)
  if (!key) return ''
  if (memoryDrafts.has(key)) {
    return memoryDrafts.get(key) || ''
  }
  const storage = getStorage()
  if (storage) {
    try {
      const stored = storage.getItem(key)
      if (typeof stored === 'string' && stored.length > 0) {
        setMemoryLru(key, stored)
        return stored
      }
    } catch {
      // Ignorar errores de cuota o permisos
    }
  }
  return ''
}

export function setDraft(userId, scope, targetId, value, { expectedEpoch } = {}) {
  if (expectedEpoch !== undefined && expectedEpoch !== getCacheEpoch()) {
    return false
  }
  const key = buildDraftKey(userId, scope, targetId)
  if (!key) return false
  const normalized = typeof value === 'string' ? value : ''
  if (!normalized.trim()) {
    clearDraft(userId, scope, targetId)
    return true
  }
  setMemoryLru(key, normalized)
  const storage = getStorage()
  if (storage) {
    try {
      storage.setItem(key, normalized)
    } catch {
      // Mantener en memoria si sessionStorage esta lleno
    }
  }
  return true
}

export function clearDraft(userId, scope, targetId) {
  const key = buildDraftKey(userId, scope, targetId)
  if (!key) return
  memoryDrafts.delete(key)
  const storage = getStorage()
  if (storage) {
    try {
      storage.removeItem(key)
    } catch {
      // Silencioso
    }
  }
}

export function clearAllDrafts() {
  memoryDrafts.clear()
  const storage = getStorage()
  if (storage) {
    try {
      const toRemove = []
      for (let i = 0; i < storage.length; i += 1) {
        const k = storage.key(i)
        if (k && k.startsWith(STORAGE_PREFIX)) {
          toRemove.push(k)
        }
      }
      for (const k of toRemove) {
        storage.removeItem(k)
      }
    } catch {
      // Silencioso
    }
  }
}

// Garantizar aislamiento total entre cuentas al cerrar sesion o cambiar de usuario
onCacheClear(clearAllDrafts)
