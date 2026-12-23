import { apiRequest, getAuthToken } from './apiClient'

const RAW_API_URL = import.meta.env.VITE_APP_URL_BACKEND
const API_URL = typeof RAW_API_URL === 'string' ? RAW_API_URL.trim().replace(/\/+$/, '') : ''

export async function downloadReportsCsv(period = '30d') {
  const token = getAuthToken()
  const url = `${API_URL}/api/trust-safety/analytics/export.csv?period=${encodeURIComponent(period)}`
  const res = await fetch(url, {
    headers: token ? { Authorization: `Bearer ${token}` } : {}
  })
  if (!res.ok) {
    throw new Error(`No se pudo exportar el CSV (HTTP ${res.status})`)
  }
  const blob = await res.blob()
  const objectUrl = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = `loop-trust-safety-${period}.csv`
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(objectUrl)
}

export async function getMyTrustContext() {
  const res = await apiRequest('/api/trust-safety/me')
  return res.data
}

export async function getTrustDashboard(period = '30d') {
  const res = await apiRequest(`/api/trust-safety/dashboard?period=${encodeURIComponent(period)}`)
  return res.data
}

export async function getTrustReports({ estado = '', tipo_recurso = '', motivo = '', gravedad = '', q = '', page = 1, limit = 20 } = {}) {
  const params = new URLSearchParams()
  if (estado) params.set('estado', estado)
  if (tipo_recurso) params.set('tipo_recurso', tipo_recurso)
  if (motivo) params.set('motivo', motivo)
  if (gravedad) params.set('gravedad', gravedad)
  if (q) params.set('q', q)
  params.set('page', String(page))
  params.set('limit', String(limit))
  const res = await apiRequest(`/api/trust-safety/reports?${params.toString()}`)
  return res.data
}

export async function getTrustReportDetail(reportId) {
  const res = await apiRequest(`/api/trust-safety/reports/${reportId}`)
  return res.data
}

export async function updateTrustReport(reportId, payload) {
  const res = await apiRequest(`/api/trust-safety/reports/${reportId}`, { method: 'PATCH', body: payload })
  return res.data.report
}

export async function mergeTrustReports(reportId, { duplicate_ids, motivo = '' }) {
  const res = await apiRequest(`/api/trust-safety/reports/${reportId}/merge`, {
    method: 'POST',
    body: { duplicate_ids, motivo }
  })
  return res.data
}

export async function getUserDossier(userId) {
  const res = await apiRequest(`/api/trust-safety/users/${userId}/dossier`)
  return res.data
}

export async function addUserNote(userId, contenido) {
  const res = await apiRequest(`/api/trust-safety/users/${userId}/notes`, {
    method: 'POST',
    body: { contenido }
  })
  return res.data.notas_internas
}

export async function updateGranularUserRole(userId, { rol, motivo = '' }) {
  const res = await apiRequest(`/api/trust-safety/users/${userId}/role`, {
    method: 'PATCH',
    body: { rol, motivo }
  })
  return res.data.user
}

export async function getSanctions({ estado = '', tipo = '', page = 1, limit = 20 } = {}) {
  const params = new URLSearchParams()
  if (estado) params.set('estado', estado)
  if (tipo) params.set('tipo', tipo)
  params.set('page', String(page))
  params.set('limit', String(limit))
  const res = await apiRequest(`/api/trust-safety/sanctions?${params.toString()}`)
  return res.data
}

export async function issueSanction(payload) {
  const res = await apiRequest('/api/trust-safety/sanctions', { method: 'POST', body: payload })
  return res.data.sanction
}

export async function revokeSanction(sanctionId, motivo = '') {
  const res = await apiRequest(`/api/trust-safety/sanctions/${sanctionId}/revoke`, {
    method: 'PATCH',
    body: { motivo }
  })
  return res.data.sanction
}

export async function moderateContentItem(tipo, recursoId, { accion, motivo = '' }) {
  const res = await apiRequest(`/api/trust-safety/content/${tipo}/${recursoId}`, {
    method: 'PATCH',
    body: { accion, motivo }
  })
  return res.data
}

export async function createAppeal({ fk_id_sancion, motivo, informacion_adicional = '' }) {
  const res = await apiRequest('/api/trust-safety/appeals', {
    method: 'POST',
    body: { fk_id_sancion, motivo, informacion_adicional }
  })
  return res.data.appeal
}

export async function getAppeals({ estado = '', page = 1, limit = 20 } = {}) {
  const params = new URLSearchParams()
  if (estado) params.set('estado', estado)
  params.set('page', String(page))
  params.set('limit', String(limit))
  const res = await apiRequest(`/api/trust-safety/appeals?${params.toString()}`)
  return res.data
}

export async function resolveAppeal(appealId, payload) {
  const res = await apiRequest(`/api/trust-safety/appeals/${appealId}`, { method: 'PATCH', body: payload })
  return res.data.appeal
}

export async function getModeratedCommunities({ q = '', page = 1, limit = 20 } = {}) {
  const params = new URLSearchParams()
  if (q) params.set('q', q)
  params.set('page', String(page))
  params.set('limit', String(limit))
  const res = await apiRequest(`/api/trust-safety/communities?${params.toString()}`)
  return res.data
}

export async function moderateCommunity(communityId, { accion, motivo = '' }) {
  const res = await apiRequest(`/api/trust-safety/communities/${communityId}`, {
    method: 'PATCH',
    body: { accion, motivo }
  })
  return res.data.community
}

export async function getSuspiciousEvents({ estado = '', page = 1, limit = 20 } = {}) {
  const params = new URLSearchParams()
  if (estado) params.set('estado', estado)
  params.set('page', String(page))
  params.set('limit', String(limit))
  const res = await apiRequest(`/api/trust-safety/suspicious?${params.toString()}`)
  return res.data
}

export async function getBlocksAnalytics({ page = 1, limit = 20 } = {}) {
  const res = await apiRequest(`/api/trust-safety/blocks?page=${page}&limit=${limit}`)
  return res.data
}

export async function getTrustAlerts({ estado = '', page = 1, limit = 20 } = {}) {
  const params = new URLSearchParams()
  if (estado) params.set('estado', estado)
  params.set('page', String(page))
  params.set('limit', String(limit))
  const res = await apiRequest(`/api/trust-safety/alerts?${params.toString()}`)
  return res.data
}

export async function updateTrustAlert(alertId, estado) {
  const res = await apiRequest(`/api/trust-safety/alerts/${alertId}`, { method: 'PATCH', body: { estado } })
  return res.data.alert
}

export async function getAuditLogs({ page = 1, limit = 25, accion = '' } = {}) {
  const params = new URLSearchParams()
  params.set('page', String(page))
  params.set('limit', String(limit))
  if (accion) params.set('accion', accion)
  const res = await apiRequest(`/api/trust-safety/audit?${params.toString()}`)
  return res.data
}

export async function getPolicies() {
  const res = await apiRequest('/api/trust-safety/policies')
  return res.data.policies || []
}

export async function upsertPolicy(slug, payload) {
  const res = await apiRequest(`/api/trust-safety/policies/${encodeURIComponent(slug)}`, {
    method: 'PUT',
    body: payload
  })
  return res.data.policy
}
