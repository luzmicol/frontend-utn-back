import { apiRequest } from './apiClient'
import { invalidateCache } from '../utils/memoryCache'

function invalidatePostRelatedCaches() {
  invalidateCache('feed:posts')
  invalidateCache('profile:posts:')
  invalidateCache('community:posts:')
  invalidateCache('explore:for-you:posts')
  invalidateCache('explore:trending')
  invalidateCache('explore:posts:q:')
}

export async function getPosts({ user_id, community_id, page, limit, fresh = false } = {}) {
  const params = new URLSearchParams()
  if (user_id) params.set('user_id', user_id)
  if (community_id) params.set('community_id', community_id)
  if (page !== undefined && page !== null) params.set('page', String(page))
  if (limit !== undefined && limit !== null) params.set('limit', String(limit))
  if (fresh) params.set('_t', String(Date.now()))
  const query = params.toString()

  return await apiRequest(query ? `/api/posts?${query}` : '/api/posts', {
    method: 'GET'
  })
}

export async function getPostById(post_id) {
  return await apiRequest('/api/posts/' + post_id, {
    method: 'GET'
  })
}

export async function searchPosts({ q = '', page = 1, limit = 15 } = {}) {
  const params = new URLSearchParams()
  if (typeof q === 'string' && q.trim()) params.set('q', q.trim())
  params.set('page', String(page))
  params.set('limit', String(limit))

  return await apiRequest(`/api/posts/search?${params.toString()}`, {
    method: 'GET'
  })
}

export async function uploadPostImage(imageFile) {
  const formData = new FormData()
  formData.append('imagen', imageFile)

  return await apiRequest('/api/posts/upload-image', {
    method: 'POST',
    body: formData
  })
}

export async function createPost(
  contenido,
  fk_id_comunidad = null,
  imageFiles = null,
  { uploadedImages = [], mediaUploadIds = [] } = {}
) {
  const files = Array.isArray(imageFiles)
    ? imageFiles.filter(Boolean)
    : imageFiles
      ? [imageFiles]
      : []

  if (files.length > 0) {
    const formData = new FormData()
    formData.append('contenido', contenido || '')
    if (fk_id_comunidad) {
      formData.append('fk_id_comunidad', fk_id_comunidad)
    }
    for (const file of files) {
      formData.append('imagenes', file)
    }

    const response = await apiRequest('/api/posts', {
      method: 'POST',
      body: formData
    })
    invalidatePostRelatedCaches()
    return response
  }

  const body = { contenido }
  if (fk_id_comunidad) {
    body.fk_id_comunidad = fk_id_comunidad
  }
  if (Array.isArray(uploadedImages) && uploadedImages.length > 0) {
    body.uploaded_images = uploadedImages
  }
  if (Array.isArray(mediaUploadIds) && mediaUploadIds.length > 0) {
    body.media_upload_ids = mediaUploadIds
  }

  const response = await apiRequest('/api/posts', {
    method: 'POST',
    body
  })
  invalidatePostRelatedCaches()
  return response
}

export async function updatePost(
  post_id,
  contenido,
  { imageFile = null, imageFiles = null, uploadedImages = [], removeImage = false, keepImageUrls = undefined } = {}
) {
  const files = Array.isArray(imageFiles)
    ? imageFiles.filter(Boolean)
    : imageFile
      ? [imageFile]
      : []
  const hasKeepSpec = Array.isArray(keepImageUrls)
  const hasPreUploaded = Array.isArray(uploadedImages) && uploadedImages.length > 0

  if (files.length > 0 || (removeImage && !hasKeepSpec)) {
    const formData = new FormData()
    formData.append('contenido', contenido || '')
    for (const file of files) {
      formData.append('imagenes', file)
    }
    if (hasKeepSpec) {
      formData.append('keep_image_urls', JSON.stringify(keepImageUrls))
    } else if (removeImage) {
      formData.append('remove_image', 'true')
    }

    const response = await apiRequest('/api/posts/' + post_id, {
      method: 'PUT',
      body: formData
    })
    invalidatePostRelatedCaches()
    return response
  }

  const body = { contenido }
  if (hasKeepSpec) {
    body.keep_image_urls = keepImageUrls
  }
  if (hasPreUploaded) {
    body.uploaded_images = uploadedImages
  }

  const response = await apiRequest('/api/posts/' + post_id, {
    method: 'PUT',
    body
  })
  invalidatePostRelatedCaches()
  return response
}

export async function deletePost(post_id) {
  const response = await apiRequest('/api/posts/' + post_id, {
    method: 'DELETE'
  })
  invalidatePostRelatedCaches()
  return response
}

export async function getPostLikes(post_id) {
  return await apiRequest('/api/posts/' + post_id + '/likes', {
    method: 'GET'
  })
}

export async function likePost(post_id) {
  const response = await apiRequest('/api/posts/' + post_id + '/likes', {
    method: 'POST'
  })
  invalidatePostRelatedCaches()
  return response
}

export async function unlikePost(post_id) {
  const response = await apiRequest('/api/posts/' + post_id + '/likes', {
    method: 'DELETE'
  })
  invalidatePostRelatedCaches()
  return response
}

export async function getPostComments(post_id) {
  return await apiRequest('/api/posts/' + post_id + '/comments', {
    method: 'GET'
  })
}

export async function createComment(post_id, contenido) {
  const response = await apiRequest('/api/posts/' + post_id + '/comments', {
    method: 'POST',
    body: { contenido }
  })
  invalidatePostRelatedCaches()
  return response
}

export async function deleteComment(post_id, comment_id) {
  const response = await apiRequest('/api/posts/' + post_id + '/comments/' + comment_id, {
    method: 'DELETE'
  })
  invalidatePostRelatedCaches()
  return response
}

export async function getPostReposts(post_id) {
  return await apiRequest('/api/posts/' + post_id + '/reposts', {
    method: 'GET'
  })
}

export async function repostPost(post_id) {
  const response = await apiRequest('/api/posts/' + post_id + '/reposts', {
    method: 'POST'
  })
  invalidatePostRelatedCaches()
  return response
}

export async function unrepostPost(post_id) {
  const response = await apiRequest('/api/posts/' + post_id + '/reposts', {
    method: 'DELETE'
  })
  invalidatePostRelatedCaches()
  return response
}

export async function bookmarkPost(post_id) {
  const response = await apiRequest('/api/posts/' + post_id + '/bookmarks', {
    method: 'POST'
  })
  invalidateCache('feed:')
  return response
}

export async function unbookmarkPost(post_id) {
  const response = await apiRequest('/api/posts/' + post_id + '/bookmarks', {
    method: 'DELETE'
  })
  invalidateCache('feed:')
  return response
}
