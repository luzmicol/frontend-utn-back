import { apiRequest } from './apiClient'

export async function createReport({ tipo_recurso, recurso_id, motivo, descripcion = '' }) {
  const response = await apiRequest('/api/reports', {
    method: 'POST',
    body: { tipo_recurso, recurso_id, motivo, descripcion }
  })
  return response.data.report
}

export async function getModerationStats() {
  const response = await apiRequest('/api/reports/moderation/stats')
  return response.data
}

export async function getModerationReports({ estado = '', tipo_recurso = '', page = 1, limit = 20 } = {}) {
  const params = new URLSearchParams()
  if (estado) params.set('estado', estado)
  if (tipo_recurso) params.set('tipo_recurso', tipo_recurso)
  params.set('page', String(page))
  params.set('limit', String(limit))
  const response = await apiRequest(`/api/reports/moderation?${params.toString()}`)
  return response.data
}

export async function resolveModerationReport(reportId, { estado, nota_resolucion = '' }) {
  const response = await apiRequest(`/api/reports/moderation/${reportId}`, {
    method: 'PATCH',
    body: { estado, nota_resolucion }
  })
  return response.data.report
}

export async function hideModeratedContent(tipo, recursoId, motivo = '') {
  const response = await apiRequest(`/api/reports/moderation/content/${tipo}/${recursoId}/hide`, {
    method: 'PATCH',
    body: { motivo }
  })
  return response.data
}

export async function getModerationLogs({ page = 1, limit = 20, accion = '' } = {}) {
  const params = new URLSearchParams()
  params.set('page', String(page))
  params.set('limit', String(limit))
  if (accion) params.set('accion', accion)
  const response = await apiRequest(`/api/reports/moderation/logs?${params.toString()}`)
  return response.data
}

export async function getModerationUsers({ q = '', rol = '', activo = '', page = 1, limit = 20 } = {}) {
  const params = new URLSearchParams()
  if (q) params.set('q', q)
  if (rol) params.set('rol', rol)
  if (activo !== '') params.set('activo', String(activo))
  params.set('page', String(page))
  params.set('limit', String(limit))
  const response = await apiRequest(`/api/reports/moderation/users?${params.toString()}`)
  return response.data
}

export async function deactivateModeratedUser(userId, motivo = '') {
  const response = await apiRequest(`/api/reports/moderation/users/${userId}/deactivate`, {
    method: 'PATCH',
    body: { motivo }
  })
  return response.data.user
}

export async function reactivateModeratedUser(userId, motivo = '') {
  const response = await apiRequest(`/api/reports/moderation/users/${userId}/reactivate`, {
    method: 'PATCH',
    body: { motivo }
  })
  return response.data.user
}

export async function revokeModeratedUserSessions(userId, motivo = '') {
  const response = await apiRequest(`/api/reports/moderation/users/${userId}/revoke-sessions`, {
    method: 'POST',
    body: { motivo }
  })
  return response.data
}

export async function updateModeratedUserRole(userId, { rol, motivo = '' }) {
  const response = await apiRequest(`/api/reports/moderation/users/${userId}/role`, {
    method: 'PATCH',
    body: { rol, motivo }
  })
  return response.data.user
}

export async function getBlockedUsers({ page = 1, limit = 50 } = {}) {
  const response = await apiRequest(`/api/users/me/blocked?page=${page}&limit=${limit}`)
  return response.data.blocked_users || []
}

export async function blockUser(userId) {
  const response = await apiRequest(`/api/users/${userId}/block`, { method: 'POST' })
  return response.data
}

export async function unblockUser(userId) {
  const response = await apiRequest(`/api/users/${userId}/block`, { method: 'DELETE' })
  return response.data
}
