import { useEffect, useId, useRef, useState } from 'react'
import { ImagePlus, Send, X } from 'lucide-react'
import { createPost, uploadPostImage } from '../../services/postService'
import { preparePostImageFile } from '../../utils/imageOptimizer'
import Alert from '../Alert/Alert'
import MentionTextarea from '../UI/MentionTextarea'
import EmojiPicker from '../UI/EmojiPicker'
import { insertEmojiAtCursor } from '../../utils/emojiUtils'
import './PostComposer.css'

const MAX_LENGTH = 2000
const MAX_IMAGES = 5
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_ORIGINAL_BYTES = 15 * 1024 * 1024

export default function PostComposer({
  onPostCreated,
  communityId = null,
  placeholder = '¿Qué está pasando en LOOP?',
  autoFocusTrigger = null
}) {
  const textareaRef = useRef(null)
  const fileInputRef = useRef(null)
  const fieldId = useId()
  const [contenido, setContenido] = useState('')
  const [selectedImages, setSelectedImages] = useState([])
  const selectedImagesRef = useRef([])
  const [loading, setLoading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState('')
  const [error, setError] = useState(null)

  useEffect(() => {
    selectedImagesRef.current = selectedImages
  }, [selectedImages])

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
    }
  }, [])

  const trimmed = contenido.trim()
  const remaining = MAX_LENGTH - contenido.length
  const canSubmit = Boolean(trimmed || selectedImages.length > 0)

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

    if (!canSubmit) {
      setError('Escribí un texto o adjuntá una imagen antes de publicar.')
      return
    }

    try {
      setLoading(true)
      setError(null)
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

      {error && <Alert variant='error'>{error}</Alert>}

      <div className='post-composer__footer'>
        <div className='post-composer__left-tools'>
          <label
            className={`post-composer__image-btn${selectedImages.length >= MAX_IMAGES ? ' post-composer__image-btn--disabled' : ''}`}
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
              accept='image/jpeg,image/png,image/webp'
              multiple
              onChange={handleFileChange}
              disabled={loading || selectedImages.length >= MAX_IMAGES}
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
