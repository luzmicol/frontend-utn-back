import { useEffect, useId, useRef, useState } from 'react'
import { Film, ImagePlus, Send, X } from 'lucide-react'
import { createPost, uploadPostImage } from '../../services/postService'
import {
  ALLOWED_VIDEO_MIME_TYPES,
  MAX_VIDEO_DURATION_SECONDS,
  MAX_VIDEO_SIZE_BYTES,
  readLocalVideoMetadata,
  requestVideoUploadIntent,
  uploadVideoDirectToCloudinary,
  confirmMediaUploadIntent,
  cancelMediaUploadIntent
} from '../../services/mediaService'
import { preparePostImageFile } from '../../utils/imageOptimizer'
import Alert from '../Alert/Alert'
import MentionTextarea from '../UI/MentionTextarea'
import EmojiPicker from '../UI/EmojiPicker'
import { insertEmojiAtCursor } from '../../utils/emojiUtils'
import './PostComposer.css'

const MAX_LENGTH = 2000
const MAX_IMAGES = 5
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
const MAX_ORIGINAL_BYTES = 15 * 1024 * 1024

export default function PostComposer({
  onPostCreated,
  communityId = null,
  placeholder = '¿Qué está pasando en LOOP?',
  autoFocusTrigger = null
}) {
  const textareaRef = useRef(null)
  const fileInputRef = useRef(null)
  const videoInputRef = useRef(null)
  const videoAbortRef = useRef(null)
  const activeVideoUploadIdRef = useRef(null)
  const fieldId = useId()
  const [contenido, setContenido] = useState('')
  const [selectedImages, setSelectedImages] = useState([])
  const selectedImagesRef = useRef([])
  const [selectedVideo, setSelectedVideo] = useState(null)
  const selectedVideoRef = useRef(null)
  const [videoUploadPct, setVideoUploadPct] = useState(0)
  const [loading, setLoading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState('')
  const [error, setError] = useState(null)

  useEffect(() => {
    selectedImagesRef.current = selectedImages
  }, [selectedImages])

  useEffect(() => {
    selectedVideoRef.current = selectedVideo
  }, [selectedVideo])

  useEffect(() => {
    if (autoFocusTrigger && textareaRef.current) {
      textareaRef.current.focus()
      textareaRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [autoFocusTrigger])

  useEffect(() => {
    return () => {
      for (const item of selectedImagesRef.current) {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl)
      }
      if (selectedVideoRef.current?.previewUrl) {
        URL.revokeObjectURL(selectedVideoRef.current.previewUrl)
      }
    }
  }, [])

  const trimmed = contenido.trim()
  const remaining = MAX_LENGTH - contenido.length
  const canSubmit = Boolean(trimmed || selectedImages.length > 0 || selectedVideo)

  async function handleVideoChange(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    setError(null)
    if (!file) return

    if (selectedImages.length > 0) {
      setError('No podés mezclar imágenes/GIFs y un video en la misma publicación.')
      return
    }
    if (!ALLOWED_VIDEO_MIME_TYPES.includes(file.type)) {
      setError('Formato de video no permitido. Usa MP4, WebM o MOV.')
      return
    }
    if (file.size > MAX_VIDEO_SIZE_BYTES) {
      setError('El video no puede superar los 50 MB.')
      return
    }

    const meta = await readLocalVideoMetadata(file)
    if (meta.duration && meta.duration > MAX_VIDEO_DURATION_SECONDS) {
      setError(`El video no puede superar los ${MAX_VIDEO_DURATION_SECONDS} segundos (3 minutos).`)
      return
    }

    if (selectedVideo?.previewUrl) {
      URL.revokeObjectURL(selectedVideo.previewUrl)
    }

    setSelectedVideo({
      file,
      previewUrl: URL.createObjectURL(file),
      duration: meta.duration,
      width: meta.width,
      height: meta.height
    })
  }

  function handleClearVideo() {
    if (selectedVideo?.previewUrl) {
      URL.revokeObjectURL(selectedVideo.previewUrl)
    }
    setSelectedVideo(null)
    setVideoUploadPct(0)
    if (videoInputRef.current) videoInputRef.current.value = ''
  }

  function handleCancelVideoUpload() {
    if (videoAbortRef.current) {
      videoAbortRef.current.abort()
    }
    if (activeVideoUploadIdRef.current) {
      cancelMediaUploadIntent(activeVideoUploadIdRef.current)
      activeVideoUploadIdRef.current = null
    }
  }

  function handleFileChange(event) {
    const incomingFiles = Array.from(event.target.files || [])
    event.target.value = ''
    setError(null)
    if (incomingFiles.length === 0) return

    const availableSlots = MAX_IMAGES - selectedImages.length
    if (availableSlots <= 0) {
      setError(`Solo podés adjuntar hasta ${MAX_IMAGES} imágenes por publicación.`)
      return
    }

    const toProcess = incomingFiles.slice(0, availableSlots)
    const nextItems = []
    for (const file of toProcess) {
      if (!ALLOWED_TYPES.includes(file.type)) {
        setError('Formato no permitido. Usa JPG, PNG o WebP.')
        continue
      }
      if (file.size > MAX_ORIGINAL_BYTES) {
        setError('Cada imagen original no puede superar los 15 MB.')
        continue
      }
      nextItems.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        previewUrl: URL.createObjectURL(file)
      })
    }

    if (incomingFiles.length > availableSlots) {
      setError(`Solo se permiten hasta ${MAX_IMAGES} imágenes por publicación.`)
    }

    if (nextItems.length > 0) {
      setSelectedImages((prev) => [...prev, ...nextItems])
    }
  }

  function handleRemoveImage(itemId) {
    setSelectedImages((prev) => {
      const target = prev.find((i) => i.id === itemId)
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl)
      return prev.filter((i) => i.id !== itemId)
    })
  }

  function handleClearImages() {
    setSelectedImages((prev) => {
      for (const item of prev) {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl)
      }
      return []
    })
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  async function handleSubmit(event) {
    event.preventDefault()

    if (!canSubmit || loading) {
      if (!canSubmit) setError('Escribí un texto o adjuntá una imagen o video antes de publicar.')
      return
    }

    try {
      setLoading(true)
      setError(null)

      if (selectedVideo) {
        let uploadId = null
        try {
          setUploadProgress('Autorizando subida de video...')
          const intentRes = await requestVideoUploadIntent(selectedVideo.file)
          uploadId = intentRes.upload_id
          activeVideoUploadIdRef.current = uploadId

          const controller = new AbortController()
          videoAbortRef.current = controller
          setVideoUploadPct(0)
          setUploadProgress('Subiendo video (0%)...')

          await uploadVideoDirectToCloudinary(selectedVideo.file, intentRes.authorization, {
            signal: controller.signal,
            onProgress: (pct) => {
              setVideoUploadPct(pct)
              setUploadProgress(`Subiendo video (${pct}%)...`)
            }
          })

          setUploadProgress('Confirmando video...')
          await confirmMediaUploadIntent(uploadId)

          setUploadProgress('Publicando...')
          const response = await createPost(trimmed, communityId, null, { mediaUploadIds: [uploadId] })
          const created = response.data?.post
          activeVideoUploadIdRef.current = null
          videoAbortRef.current = null
          setContenido('')
          handleClearVideo()
          if (created && onPostCreated) {
            onPostCreated(created)
          }
          return
        } catch (vidErr) {
          if (uploadId) {
            await cancelMediaUploadIntent(uploadId)
          }
          activeVideoUploadIdRef.current = null
          videoAbortRef.current = null
          throw vidErr
        }
      }

      const uploadedImages = []
      const totalImages = selectedImages.length

      for (let i = 0; i < totalImages; i++) {
        const item = selectedImages[i]
        if (item.uploaded) {
          uploadedImages.push(item.uploaded)
          continue
        }
        setUploadProgress(`Subiendo imagen ${i + 1} de ${totalImages}...`)
        try {
          const optimized = await preparePostImageFile(item.file)
          const uploadRes = await uploadPostImage(optimized)
          const uploadedMeta = uploadRes.data?.image
          if (!uploadedMeta?.url) {
            throw new Error('No se recibió la URL de la imagen subida.')
          }
          uploadedImages.push(uploadedMeta)
          setSelectedImages((prev) =>
            prev.map((entry) =>
              entry.id === item.id ? { ...entry, uploaded: uploadedMeta } : entry
            )
          )
        } catch (imgErr) {
          throw new Error(
            `Error al subir la imagen ${i + 1} de ${totalImages}: ${imgErr.message || 'falló la carga.'}`,
            { cause: imgErr }
          )
        }
      }

      setUploadProgress(totalImages > 0 ? 'Publicando...' : '')
      const response = await createPost(trimmed, communityId, null, { uploadedImages })
      const created = response.data?.post
      setContenido('')
      handleClearImages()
      if (created && onPostCreated) {
        onPostCreated(created)
      }
    } catch (err) {
      setError(err.message || 'No se pudo crear la publicacion.')
    } finally {
      setLoading(false)
      setUploadProgress('')
    }
  }

  return (
    <form className='post-composer' onSubmit={handleSubmit}>
      <MentionTextarea
        id={`${fieldId}-content`}
        name='post_content'
        textareaRef={textareaRef}
        className='post-composer__textarea'
        placeholder={placeholder}
        value={contenido}
        onChange={(nextVal) => {
          setContenido(nextVal)
          if (error) setError(null)
        }}
        maxLength={MAX_LENGTH}
        rows={3}
        disabled={loading}
      />

      {selectedImages.length > 0 && (
        <div
          className={`post-composer__previews${selectedImages.length === 1 ? ' post-composer__previews--single' : ''}`}
        >
          {selectedImages.map((item, idx) => (
            <div key={item.id} className='post-composer__preview'>
              <img
                src={item.previewUrl}
                alt={`Vista previa ${idx + 1}`}
                className='post-composer__preview-img'
              />
              <button
                type='button'
                className='post-composer__preview-remove'
                onClick={() => handleRemoveImage(item.id)}
                disabled={loading}
                aria-label={`Quitar imagen ${idx + 1}`}
              >
                <X size={16} />
              </button>
            </div>
          ))}
        </div>
      )}

      {selectedVideo && (
        <div
          style={{
            border: '1px solid var(--border, #27272a)',
            borderRadius: 12,
            padding: '0.65rem',
            background: 'var(--bg, #0f0f12)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.5rem'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <video
              src={selectedVideo.previewUrl}
              muted
              preload='metadata'
              style={{ width: 96, height: 54, objectFit: 'contain', background: '#000', borderRadius: 8 }}
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: '0.88rem', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {selectedVideo.file.name}
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted, #a1a1aa)' }}>
                {(selectedVideo.file.size / (1024 * 1024)).toFixed(1)} MB
                {selectedVideo.duration ? ` · ${Math.floor(selectedVideo.duration / 60)}:${String(selectedVideo.duration % 60).padStart(2, '0')}` : ''}
              </div>
            </div>
            {loading ? (
              <button
                type='button'
                className='post-composer__image-btn'
                onClick={handleCancelVideoUpload}
              >
                <X size={15} />
                <span>Cancelar</span>
              </button>
            ) : (
              <button
                type='button'
                className='post-composer__preview-remove'
                style={{ position: 'static' }}
                onClick={handleClearVideo}
                aria-label='Quitar video'
              >
                <X size={16} />
              </button>
            )}
          </div>
          {loading && videoUploadPct > 0 && (
            <div style={{ height: 4, borderRadius: 4, background: 'rgba(255,255,255,0.1)', overflow: 'hidden' }}>
              <div style={{ width: `${videoUploadPct}%`, height: '100%', background: 'var(--primary, #7c3aed)', transition: 'width 0.15s' }} />
            </div>
          )}
        </div>
      )}

      {error && <Alert variant='error'>{error}</Alert>}

      <div className='post-composer__footer'>
        <div className='post-composer__left-tools'>
          <label
            className={`post-composer__image-btn${selectedImages.length >= MAX_IMAGES || selectedVideo ? ' post-composer__image-btn--disabled' : ''}`}
          >
            <ImagePlus size={16} strokeWidth={2} />
            <span>
              {selectedImages.length > 0
                ? `Imágenes (${selectedImages.length}/${MAX_IMAGES})`
                : 'Imágenes'}
            </span>
            <input
              id={`${fieldId}-image`}
              name='post_image'
              ref={fileInputRef}
              type='file'
              accept='image/jpeg,image/png,image/webp,image/gif'
              multiple
              onChange={handleFileChange}
              disabled={loading || selectedImages.length >= MAX_IMAGES || Boolean(selectedVideo)}
              hidden
            />
          </label>

          <label
            className={`post-composer__image-btn${selectedImages.length > 0 || selectedVideo ? ' post-composer__image-btn--disabled' : ''}`}
          >
            <Film size={16} strokeWidth={2} />
            <span>Video</span>
            <input
              id={`${fieldId}-video`}
              name='post_video'
              ref={videoInputRef}
              type='file'
              accept='video/mp4,video/webm,video/quicktime'
              onChange={handleVideoChange}
              disabled={loading || selectedImages.length > 0 || Boolean(selectedVideo)}
              hidden
            />
          </label>

          <EmojiPicker
            placement='bottom'
            align='left'
            disabled={loading}
            onSelect={(emoji) => {
              insertEmojiAtCursor(textareaRef, contenido, emoji, MAX_LENGTH, (nextVal) => {
                setContenido(nextVal)
                if (error) setError(null)
              })
            }}
          />

          <span className={`post-composer__counter${remaining < 100 ? ' post-composer__counter--warn' : ''}`}>
            {contenido.length} / {MAX_LENGTH}
          </span>
        </div>

        <button
          type='submit'
          className='post-composer__submit'
          disabled={loading || !canSubmit}
        >
          <Send size={16} strokeWidth={2} />
          <span>{loading ? (uploadProgress || 'Publicando...') : 'Publicar'}</span>
        </button>
      </div>
    </form>
  )
}
