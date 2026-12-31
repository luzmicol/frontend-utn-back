import { getCacheEpoch, onCacheClear } from './memoryCache.js'

const DEFAULT_UNDO_DELAY_MS = 4500
const pendingDeletes = new Map()

/**
 * Cola de eliminaciones diferidas a nivel de sesion (independiente del desmontaje de componentes).
 * - Preserva la ventana completa de 4500 ms incluso si el usuario navega o colapsa la vista.
 * - Garantiza que cada DELETE se ejecute como maximo una vez.
 * - Cancela todas las eliminaciones pendientes en logout / cambio de cuenta (onCacheClear).
 */
export function scheduleDeferredDelete({
  key,
  delayMs = DEFAULT_UNDO_DELAY_MS,
  commit,
  onCancel = null,
  onSuccess = null,
  onError = null
}) {
  if (!key || typeof commit !== 'function') return false
  const normalizedKey = String(key)
  if (pendingDeletes.has(normalizedKey)) return false

  const scheduledEpoch = getCacheEpoch()
  const entry = {
    key: normalizedKey,
    epoch: scheduledEpoch,
    status: 'pending',
    timer: null,
    onCancel
  }

  entry.timer = setTimeout(async () => {
    // Si ya fue cancelado, ejecutado o cambio la sesion, no hacer nada
    if (entry.status !== 'pending' || entry.epoch !== getCacheEpoch()) {
      pendingDeletes.delete(normalizedKey)
      return
    }

    entry.status = 'executing'
    pendingDeletes.delete(normalizedKey)

    try {
      await commit()
      entry.status = 'done'
      if (entry.epoch === getCacheEpoch() && typeof onSuccess === 'function') {
        onSuccess()
      }
    } catch (err) {
      entry.status = 'failed'
      if (entry.epoch === getCacheEpoch() && typeof onError === 'function') {
        onError(err)
      }
    }
  }, delayMs)

  pendingDeletes.set(normalizedKey, entry)
  return true
}

export function cancelDeferredDelete(key) {
  if (!key) return false
  const normalizedKey = String(key)
  const entry = pendingDeletes.get(normalizedKey)
  if (!entry || entry.status !== 'pending') {
    return false
  }

  entry.status = 'cancelled'
  clearTimeout(entry.timer)
  pendingDeletes.delete(normalizedKey)

  if (entry.epoch === getCacheEpoch() && typeof entry.onCancel === 'function') {
    entry.onCancel()
  }
  return true
}

export function isDeferredDeletePending(key) {
  if (!key) return false
  const entry = pendingDeletes.get(String(key))
  return Boolean(entry && entry.status === 'pending' && entry.epoch === getCacheEpoch())
}

export function clearAllDeferredDeletes() {
  for (const entry of pendingDeletes.values()) {
    entry.status = 'cancelled'
    clearTimeout(entry.timer)
  }
  pendingDeletes.clear()
}

// Al cerrar sesion o cambiar de cuenta, cancelar pendientes sin disparar DELETE
onCacheClear(clearAllDeferredDeletes)
