import { useEffect, useId, useRef, useState } from 'react'
import { ImagePlus, Send, X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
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
import { cropCoverImageToAspect, trimVideoInBrowser } from '../../utils/videoTrimmer'
import Avatar from '../UI/Avatar'
import Alert from '../Alert/Alert'
import MentionTextarea from '../UI/MentionTextarea'
import EmojiPicker from '../UI/EmojiPicker'
import VideoEditor from './VideoEditor'
import { insertEmojiAtCursor } from '../../utils/emojiUtils'
import './PostComposer.css'

const MAX_LENGTH = 2000
const MAX_IMAGES = 5
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
const MAX_ORIGINAL_BYTES = 15 * 1024 * 1024
const UNIFIED_ACCEPT = [...ALLOWED_IMAGE_TYPES, ...ALLOWED_VIDEO_MIME_TYPES].join(',')

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  return `${mins}:${String(secs).padStart(2, '0')}`
}

export default function PostComposer({
  onPostCreated,
  communityId = null,
  placeholder = '¿Qué está pasando en LOOP?',
  autoFocusTrigger = null
}) {
  const formRef = useRef(null)
  const textareaRef = useRef(null)
  const mediaInputRef = useRef(null)
  const videoAbortRef = useRef(null)
  const activeVideoUploadIdRef = useRef(null)
  const { user: currentUser } = useAuth()
  const fieldId = useId()

  const [contenido, setContenido] = useState('')
  const [isWriting, setIsWriting] = useState(false)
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
      setIsWriting(true)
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
  const showEmojiTool = isWriting || contenido.length > 0

  async function processVideoFile(file) {
    if (selectedImages.length > 0) {
      setError('No podés mezclar imágenes y un video en la misma publicación.')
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

    const duration = meta.duration || 0
    setSelectedVideo({
      file,
      previewUrl: URL.createObjectURL(file),
      duration,
      width: meta.width,
      height: meta.height,
      muted: false,
      trimStart: 0,
      trimEnd: duration,
      posterTime: 0
    })
  }

  function processImageFiles(incomingFiles) {
    if (selectedVideo) {
      setError('No podés mezclar imágenes y un video en la misma publicación.')
      return
    }
    const availableSlots = MAX_IMAGES - selectedImages.length
    if (availableSlots <= 0) {
      setError(`Solo podés adjuntar hasta ${MAX_IMAGES} imágenes por publicación.`)
      return
    }

    const toProcess = incomingFiles.slice(0, availableSlots)
    const nextItems = []
    for (const file of toProcess) {
      if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
        setError('Formato no permitido. Usa JPG, PNG, WebP o GIF.')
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

  async function handleUnifiedMediaChange(event) {
    const incomingFiles = Array.from(event.target.files || [])
    event.target.value = ''
    setError(null)
    if (incomingFiles.length === 0) return

    const videos = incomingFiles.filter((f) => f.type.startsWith('video/'))
    const images = incomingFiles.filter((f) => f.type.startsWith('image/'))

    if (videos.length > 0 && images.length > 0) {
      setError('Elegí solo imágenes o un video por publicación.')
      return
    }

    if (videos.length > 0) {
      await processVideoFile(videos[0])
      return
    }

    if (images.length > 0) {
      processImageFiles(images)
      return
    }

    setError('Formato no permitido. Elegí una imagen (JPG, PNG, WebP, GIF) o un video (MP4, WebM, MOV).')
  }

  function handleClearVideo() {
    if (selectedVideo?.previewUrl) {
      URL.revokeObjectURL(selectedVideo.previewUrl)
    }
    setSelectedVideo(null)
    setVideoUploadPct(0)
    if (mediaInputRef.current) mediaInputRef.current.value = ''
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
    if (mediaInputRef.current) mediaInputRef.current.value = ''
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
          let fileToUpload = selectedVideo.file
          let trimmedLocally = false
          const needsTrim =
            selectedVideo.trimStart > 0 ||
            (selectedVideo.duration > 0 && selectedVideo.trimEnd < selectedVideo.duration - 0.1)

          if (needsTrim) {
            setUploadProgress('Recortando video antes de subir (0%)...')
            const trimResult = await trimVideoInBrowser(selectedVideo.file, {
              trimStart: selectedVideo.trimStart || 0,
              trimEnd: selectedVideo.trimEnd || selectedVideo.duration,
              muted: Boolean(selectedVideo.muted),
              onProgress: (pct) => setUploadProgress(`Recortando video antes de subir (${pct}%)...`)
            })
            fileToUpload = trimResult.file
            trimmedLocally = trimResult.trimmedLocally
          }

          setUploadProgress('Autorizando subida de video...')
          const edits = {}
          if (!trimmedLocally) {
            if (selectedVideo.trimStart > 0) {
              edits.trim_start = selectedVideo.trimStart
            }
            if (selectedVideo.duration > 0 && selectedVideo.trimEnd < selectedVideo.duration - 0.1) {
              edits.trim_end = selectedVideo.trimEnd
            }
            if (selectedVideo.muted) {
              edits.mute = true
            }
          }

          const intentRes = await requestVideoUploadIntent(fileToUpload, edits)
          uploadId = intentRes.upload_id
          activeVideoUploadIdRef.current = uploadId

          const controller = new AbortController()
          videoAbortRef.current = controller
          setVideoUploadPct(0)
          setUploadProgress('Subiendo video (0%)...')

          await uploadVideoDirectToCloudinary(fileToUpload, intentRes.authorization, {
            signal: controller.signal,
            onProgress: (pct) => {
              setVideoUploadPct(pct)
              setUploadProgress(`Subiendo video (${pct}%)...`)
            }
          })

          let customPosterUrl = null
          if (selectedVideo.customPosterFile) {
            setUploadProgress('Ajustando y subiendo portada personalizada...')
            const croppedPoster = await cropCoverImageToAspect(selectedVideo.customPosterFile, {
              aspectRatio: 16 / 9,
              offsetX: selectedVideo.coverPosX ?? 50,
              offsetY: selectedVideo.coverPosY ?? 50,
              zoom: selectedVideo.coverZoom ?? 1
            })
            const optimizedPoster = await preparePostImageFile(croppedPoster)
            const posterRes = await uploadPostImage(optimizedPoster)
            customPosterUrl = posterRes.data?.image?.url || null
          }

          setUploadProgress('Confirmando video...')
          const relativePosterTime = Math.max(
            0,
            Number(((selectedVideo.posterTime || 0) - (selectedVideo.trimStart || 0)).toFixed(1))
          )
          await confirmMediaUploadIntent(uploadId, {
            poster_time: relativePosterTime,
            ...(customPosterUrl ? { poster_url: customPosterUrl } : {})
          })

          setUploadProgress('Publicando...')
          const response = await createPost(trimmed, communityId, null, { mediaUploadIds: [uploadId] })
          const created = response.data?.post
          activeVideoUploadIdRef.current = null
          videoAbortRef.current = null
          setContenido('')
          setIsWriting(false)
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
      setIsWriting(false)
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

  const clippedDuration = selectedVideo
    ? Math.max(0, Number(((selectedVideo.trimEnd || selectedVideo.duration) - (selectedVideo.trimStart || 0)).toFixed(1)))
    : 0
  const isTrimmed = Boolean(
    selectedVideo &&
    (selectedVideo.trimStart > 0 || (selectedVideo.duration > 0 && selectedVideo.trimEnd < selectedVideo.duration - 0.1))
  )
  const addMediaDisabled = loading || selectedImages.length >= MAX_IMAGES || Boolean(selectedVideo)

  return (
    <form
      ref={formRef}
      className={`post-composer${isWriting ? ' post-composer--focused' : ''}`}
      onSubmit={handleSubmit}
      onBlur={(e) => {
        if (formRef.current && !formRef.current.contains(e.relatedTarget) && !contenido) {
          setIsWriting(false)
        }
      }}
    >
      <div className='post-composer__top'>
        <div className='post-composer__avatar'>
          <Avatar
            name={currentUser?.nombre || 'Usuario'}
            avatarUrl={currentUser?.avatar_url}
            size='md'
          />
        </div>

        <div
          className='post-composer__input-wrap'
          onFocus={() => setIsWriting(true)}
        >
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
            rows={2}
            disabled={loading}
          />
        </div>
      </div>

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
        <VideoEditor
          video={selectedVideo}
          loading={loading}
          uploadPct={videoUploadPct}
          onChange={(patch) => setSelectedVideo((prev) => (prev ? { ...prev, ...patch } : prev))}
          onClear={handleClearVideo}
          onCancelUpload={handleCancelVideoUpload}
        />
      )}

      {error && <Alert variant='error'>{error}</Alert>}

      <div className='post-composer__footer'>
        <div className='post-composer__left-tools'>
          <label
            className={`post-composer__add-btn${addMediaDisabled ? ' post-composer__add-btn--disabled' : ''}`}
            title='Agregar foto, GIF o video'
            aria-label='Agregar foto, GIF o video'
          >
            <ImagePlus size={17} strokeWidth={2} />
            <span className='post-composer__add-label'>Foto / Video</span>
            {selectedImages.length > 0 && (
              <span className='post-composer__add-badge'>{selectedImages.length}/{MAX_IMAGES}</span>
            )}
            <input
              id={`${fieldId}-media`}
              name='post_media'
              ref={mediaInputRef}
              type='file'
              accept={UNIFIED_ACCEPT}
              multiple
              onChange={handleUnifiedMediaChange}
              disabled={addMediaDisabled}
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

          {showEmojiTool && (
            <span className={`post-composer__counter${remaining < 100 ? ' post-composer__counter--warn' : ''}`}>
              {contenido.length} / {MAX_LENGTH}
            </span>
          )}
        </div>

        <button
          type='submit'
          className='post-composer__submit'
          disabled={loading || !canSubmit}
        >
          <Send size={15} strokeWidth={2} />
          <span>{loading ? (uploadProgress || 'Publicando...') : 'Publicar'}</span>
        </button>
      </div>
    </form>
  )
}
