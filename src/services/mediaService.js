import { apiRequest } from './apiClient'

export const ALLOWED_VIDEO_MIME_TYPES = ['video/mp4', 'video/webm', 'video/quicktime']
export const MAX_VIDEO_SIZE_BYTES = 50 * 1024 * 1024 // 50 MB
export const MAX_VIDEO_DURATION_SECONDS = 180 // 3 min

export function readLocalVideoMetadata(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const video = document.createElement('video')
    video.preload = 'metadata'
    video.muted = true

    const cleanup = () => {
      URL.revokeObjectURL(url)
      video.removeAttribute('src')
      video.load()
    }

    video.onloadedmetadata = () => {
      const result = {
        duration: Number.isFinite(video.duration) ? Number(video.duration.toFixed(1)) : null,
        width: video.videoWidth || null,
        height: video.videoHeight || null
      }
      cleanup()
      resolve(result)
    }

    video.onerror = () => {
      cleanup()
      resolve({ duration: null, width: null, height: null })
    }

    video.src = url
  })
}

export async function requestVideoUploadIntent(file, edits = {}) {
  const body = {
    media_type: 'video',
    mime_type: file.type,
    size_bytes: file.size
  }
  if (typeof edits.trim_start === 'number' && edits.trim_start > 0) {
    body.trim_start = edits.trim_start
  }
  if (typeof edits.trim_end === 'number' && edits.trim_end > 0) {
    body.trim_end = edits.trim_end
  }
  if (edits.mute === true) {
    body.mute = true
  }

  const response = await apiRequest('/api/media/intents', {
    method: 'POST',
    body
  })
  return response.data
}

export function uploadVideoDirectToCloudinary(file, authorization, { onProgress, signal } = {}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    const formData = new FormData()
    formData.append('file', file)
    formData.append('api_key', authorization.api_key)
    formData.append('timestamp', String(authorization.timestamp))
    formData.append('signature', authorization.signature)
    formData.append('folder', authorization.folder)
    formData.append('public_id', authorization.public_id)
    if (authorization.context) {
      formData.append('context', authorization.context)
    }
    if (authorization.transformation) {
      formData.append('transformation', authorization.transformation)
    }

    const abortHandler = () => {
      xhr.abort()
      reject(new Error('Subida cancelada por el usuario.'))
    }

    if (signal) {
      if (signal.aborted) {
        reject(new Error('Subida cancelada por el usuario.'))
        return
      }
      signal.addEventListener('abort', abortHandler, { once: true })
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && typeof onProgress === 'function') {
        const pct = Math.min(100, Math.round((event.loaded / event.total) * 100))
        onProgress(pct)
      }
    }

    xhr.onload = () => {
      if (signal) signal.removeEventListener('abort', abortHandler)
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(JSON.parse(xhr.responseText))
        } catch {
          resolve({})
        }
      } else {
        reject(new Error(`Error subiendo el video a Cloudinary (${xhr.status}).`))
      }
    }

    xhr.onerror = () => {
      if (signal) signal.removeEventListener('abort', abortHandler)
      reject(new Error('Error de red al subir el video.'))
    }

    xhr.open('POST', authorization.upload_url)
    xhr.send(formData)
  })
}

export async function confirmMediaUploadIntent(uploadId, options = {}) {
  const body = {}
  if (typeof options.poster_time === 'number' && options.poster_time > 0) {
    body.poster_time = options.poster_time
  }
  if (typeof options.poster_url === 'string' && options.poster_url.trim()) {
    body.poster_url = options.poster_url.trim()
  }
  const response = await apiRequest(`/api/media/intents/${uploadId}/confirm`, {
    method: 'POST',
    body
  })
  return response.data.intent
}

export async function cancelMediaUploadIntent(uploadId) {
  if (!uploadId) return
  await apiRequest(`/api/media/intents/${uploadId}/cancel`, {
    method: 'POST',
    body: {}
  }).catch(() => {})
}
