import { apiRequest } from './apiClient'

export async function getCommunities({ q = '', page, limit } = {}) {
  const params = new URLSearchParams()
  if (typeof q === 'string' && q.trim()) params.set('q', q.trim())
  if (page !== undefined && page !== null) params.set('page', String(page))
  if (limit !== undefined && limit !== null) params.set('limit', String(limit))
  const qs = params.toString()
  return await apiRequest(qs ? `/api/communities?${qs}` : '/api/communities', {
    method: 'GET'
  })
}

export async function getMyCommunities() {
  return await apiRequest('/api/communities/me', {
    method: 'GET'
  })
}

export async function getCommunityById(community_id) {
  return await apiRequest('/api/communities/' + community_id, {
    method: 'GET'
  })
}

export async function getCommunityMembers(community_id) {
  return await apiRequest('/api/communities/' + community_id + '/members', {
    method: 'GET'
  })
}

export async function createCommunity(nombre, descripcion) {
  return await apiRequest('/api/communities', {
    method: 'POST',
    body: { nombre, descripcion }
  })
}

export async function updateCommunity(community_id, { nombre, descripcion }) {
  return await apiRequest('/api/communities/' + community_id, {
    method: 'PUT',
    body: { nombre, descripcion }
  })
}

export async function joinCommunity(community_id) {
  return await apiRequest('/api/communities/' + community_id + '/members', {
    method: 'POST'
  })
}

export async function leaveCommunity(community_id) {
  return await apiRequest('/api/communities/' + community_id + '/members/me', {
    method: 'DELETE'
  })
}

export async function updateCommunityImage(community_id, imageFile) {
  const formData = new FormData()
  formData.append('imagen', imageFile)

  return await apiRequest('/api/communities/' + community_id + '/image', {
    method: 'PATCH',
    body: formData
  })
}

export async function deleteCommunityImage(community_id) {
  return await apiRequest('/api/communities/' + community_id + '/image', {
    method: 'DELETE'
  })
}

export async function deleteCommunity(community_id) {
  return await apiRequest('/api/communities/' + community_id, {
    method: 'DELETE'
  })
}

export async function pinCommunityPost(community_id, post_id) {
  return await apiRequest(`/api/communities/${community_id}/pin/${post_id}`, {
    method: 'PUT'
  })
}

export async function unpinCommunityPost(community_id) {
  return await apiRequest(`/api/communities/${community_id}/pin`, {
    method: 'DELETE'
  })
}
