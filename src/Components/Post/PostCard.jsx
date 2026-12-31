import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Pencil, Trash2, Users, Check, X, MessageCircle, Repeat2, ImagePlus, ImageOff, Send, MoreHorizontal, ChevronLeft, ChevronRight, Flag } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { usePostViewer } from '../../context/PostViewerContext'
import { useToast } from '../../context/ToastContext'
import {
  cancelDeferredDelete,
  isDeferredDeletePending,
  scheduleDeferredDelete
} from '../../utils/deferredDeleteQueue'
import { updatePost, deletePost, uploadPostImage } from '../../services/postService'
import { hideModeratedContent } from '../../services/moderationService'
import ReportModal from '../Moderation/ReportModal'
import { preparePostImageFile } from '../../utils/imageOptimizer'
import Alert from '../Alert/Alert'
import Avatar from '../UI/Avatar'
import MentionTextarea from '../UI/MentionTextarea'
import EmojiPicker from '../UI/EmojiPicker'
import { insertEmojiAtCursor } from '../../utils/emojiUtils'
import RichTextWithMentions from '../UI/RichTextWithMentions'
import LikeButton from './LikeButton'
import RepostButton from './RepostButton'
import BookmarkButton from './BookmarkButton'
import SharePostModal from './SharePostModal'
import CommentSection from './CommentSection'
import VideoPlayer from './VideoPlayer'
import {
  shouldOpenPostViewerFromTarget,
  stopCardEventPropagation
} from '../../utils/postCardInteraction'
import './PostCard.css'

const MAX_LENGTH = 2000
const MAX_POST_IMAGES = 5
const MAX_ORIGINAL_IMAGE_BYTES = 15 * 1024 * 1024
const LONG_POST_TRUNCATE_LIMIT = 380

function getPostImages(post) {
  if (Array.isArray(post?.imagenes) && post.imagenes.length > 0) {
    return post.imagenes
      .filter((img) => img && typeof img.url === 'string' && img.url)
      .map((img) => ({
        url: img.url,
        width: img.width ?? null,
        height: img.height ?? null
      }))
  }
  if (post?.imagen_url) {
    return [
      {
        url: post.imagen_url,
        width: post.imagen_width ?? null,
        height: post.imagen_height ?? null
      }
    ]
  }
  return []
}

function truncatePreservingWords(text, limit = LONG_POST_TRUNCATE_LIMIT) {
  if (!text || text.length <= limit) return text
  let cut = text.slice(0, limit)
  // Evita cortar en medio de una palabra, mencion (@usuario), hashtag o enlace
  const lastBreak = Math.max(cut.lastIndexOf(' '), cut.lastIndexOf('\n'))
  if (lastBreak > Math.floor(limit * 0.6)) {
    cut = cut.slice(0, lastBreak)
  }
  return `${cut.trimEnd()}…`
}

function formatDate(dateString) {
  if (!dateString) return ''
  const date = new Date(dateString)
  return date.toLocaleString('es-AR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

export default function PostCard({
  post,
  onPostUpdated,
  onPostDeleted,
  repostedByLabel = null,
  onUnreposted = null,
  onUnbookmarked = null,
  defaultShowComments = false,
  viewerPosts = null,
  viewerIndex = null,
  priority = false
}) {
  const { user } = useAuth()
  const postViewer = usePostViewer()
  const { showToast } = useToast()
  const deleteQueueKey = `post:${post._id}`
  const [pendingSelfDelete, setPendingSelfDelete] = useState(() =>
    isDeferredDeletePending(deleteQueueKey)
  )
  const isMountedRef = useRef(true)
  const onPostDeletedRef = useRef(onPostDeleted)

  useEffect(() => {
    onPostDeletedRef.current = onPostDeleted
  }, [onPostDeleted])

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
    }
  }, [])
  const isAuthor = Boolean(user?._id && post.fk_id_usuario?._id === user._id)
  const isModeratorOrAdmin = Boolean(
    user?.rol === 'superadmin' ||
    user?.rol === 'admin' ||
    user?.rol === 'moderator' ||
    user?.rol === 'junior_moderator'
  )
  const canEditPost = isAuthor
  const canDeleteOrModerate = isAuthor || isModeratorOrAdmin
  const canReportPost = Boolean(user?._id && !isAuthor)
  const canManagePost = canEditPost || canDeleteOrModerate || canReportPost
  const [showReportModal, setShowReportModal] = useState(false)

  const [openMenuPostId, setOpenMenuPostId] = useState(null)
  const menuOpen = openMenuPostId === post._id
  const menuRef = useRef(null)
  const [isEditing, setIsEditing] = useState(false)
  const [editContent, setEditContent] = useState(post.contenido || '')
  const editTextareaRef = useRef(null)
  const [editKeptImages, setEditKeptImages] = useState([])
  const [editNewImages, setEditNewImages] = useState([])
  const editNewImagesRef = useRef([])
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [carouselIndex, setCarouselIndex] = useState(0)
  const carouselTouchStartXRef = useRef(null)
  const [failedImageUrls, setFailedImageUrls] = useState(() => new Set())

  const postImages = getPostImages(post)
  const safeCarouselIndex = postImages.length > 0 ? Math.min(carouselIndex, postImages.length - 1) : 0
  const isCarouselPriority = priority && safeCarouselIndex === 0

  useEffect(() => {
    editNewImagesRef.current = editNewImages
  }, [editNewImages])

  useEffect(() => {
    return () => {
      for (const item of editNewImagesRef.current) {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl)
      }
    }
  }, [])

  useEffect(() => {
    if (!menuOpen) return

    function handlePointerDown(event) {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setOpenMenuPostId(null)
      }
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setOpenMenuPostId(null)
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [menuOpen])
  const [showComments, setShowComments] = useState(defaultShowComments)
  const [showShareModal, setShowShareModal] = useState(false)
  const [isExpanded, setIsExpanded] = useState(defaultShowComments)
  const [prevPostCommentsCount, setPrevPostCommentsCount] = useState(post.comments_count ?? null)
  const [commentsCount, setCommentsCount] = useState(post.comments_count ?? null)

  if (
    post.comments_count !== undefined &&
    post.comments_count !== null &&
    post.comments_count !== prevPostCommentsCount
  ) {
    setPrevPostCommentsCount(post.comments_count)
    setCommentsCount(post.comments_count)
  }
  const [repostInfo, setRepostInfo] = useState({
    reposts_count: post.reposts_count ?? 0,
    reposted_by_me: Boolean(post.reposted_by_me),
    latest_repost_by: post.latest_repost_by ?? null
  })
  const [actionLoading, setActionLoading] = useState(false)
  const [actionError, setActionError] = useState(null)

  const handleRepostInfoChange = useCallback((info) => {
    setRepostInfo(info)
  }, [])

  function openViewerIfAllowed(event) {
    if (isEditing || confirmDelete || !postViewer) return
    if (window.getSelection && window.getSelection().toString().trim()) return
    if (!shouldOpenPostViewerFromTarget(event.target)) {
      return
    }
    postViewer.openPostViewer({
      post,
      posts: viewerPosts,
      index: viewerIndex,
      initialImageIndex: safeCarouselIndex,
      onPostUpdated,
      onPostDeleted
    })
  }

  function handleCardKeyDown(event) {
    if (event.target !== event.currentTarget) return
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      if (!isEditing && !confirmDelete && postViewer) {
        postViewer.openPostViewer({
          post,
          posts: viewerPosts,
          index: viewerIndex,
          onPostUpdated,
          onPostDeleted
        })
      }
    }
  }

  function handleEditImageChange(event) {
    const incomingFiles = Array.from(event.target.files || [])
    event.target.value = ''
    setActionError(null)
    if (incomingFiles.length === 0) return

    const currentTotal = editKeptImages.length + editNewImages.length
    const availableSlots = MAX_POST_IMAGES - currentTotal
    if (availableSlots <= 0) {
      setActionError(`Solo podés tener hasta ${MAX_POST_IMAGES} imágenes por publicación.`)
      return
    }

    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
    const toProcess = incomingFiles.slice(0, availableSlots)
    const nextItems = []
    for (const file of toProcess) {
      if (!allowed.includes(file.type)) {
        setActionError('Formato no permitido. Usa JPG, PNG o WebP.')
        continue
      }
      if (file.size > MAX_ORIGINAL_IMAGE_BYTES) {
        setActionError('Cada imagen original no puede superar los 15 MB.')
        continue
      }
      nextItems.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        previewUrl: URL.createObjectURL(file)
      })
    }

    if (incomingFiles.length > availableSlots) {
      setActionError(`Solo se permiten hasta ${MAX_POST_IMAGES} imágenes por publicación.`)
    }

    if (nextItems.length > 0) {
      setEditNewImages((prev) => [...prev, ...nextItems])
    }
  }

  function handleRemoveKeptImage(url) {
    setEditKeptImages((prev) => prev.filter((img) => img.url !== url))
  }

  function handleRemoveNewEditImage(id) {
    setEditNewImages((prev) => {
      const target = prev.find((i) => i.id === id)
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl)
      return prev.filter((i) => i.id !== id)
    })
  }

  function cancelEdit() {
    for (const item of editNewImages) {
      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl)
    }
    setEditNewImages([])
    setEditKeptImages([])
    setIsEditing(false)
    setActionError(null)
  }

  async function handleSaveEdit(event) {
    event.preventDefault()
    const trimmed = editContent.trim()
    const willHaveImage = editKeptImages.length + editNewImages.length > 0

    if (!trimmed && !willHaveImage) {
      setActionError('La publicación debe tener texto o una imagen.')
      return
    }

    try {
      setActionLoading(true)
      setActionError(null)
      const uploadedImages = []
      for (let i = 0; i < editNewImages.length; i++) {
        const item = editNewImages[i]
        if (item.uploaded) {
          uploadedImages.push(item.uploaded)
          continue
        }
        try {
          const optimized = await preparePostImageFile(item.file)
          const uploadRes = await uploadPostImage(optimized)
          const uploadedMeta = uploadRes.data?.image
          if (!uploadedMeta?.url) {
            throw new Error('No se recibió la URL de la imagen subida.')
          }
          uploadedImages.push(uploadedMeta)
          setEditNewImages((prev) =>
            prev.map((entry) =>
              entry.id === item.id ? { ...entry, uploaded: uploadedMeta } : entry
            )
          )
        } catch (imgErr) {
          throw new Error(
            `Error al subir la imagen ${i + 1} de ${editNewImages.length}: ${imgErr.message || 'falló la carga.'}`,
            { cause: imgErr }
          )
        }
      }

      const response = await updatePost(post._id, trimmed, {
        uploadedImages,
        keepImageUrls: editKeptImages.map((img) => img.url)
      })
      const updated = response.data?.post
      cancelEdit()
      if (updated && onPostUpdated) {
        onPostUpdated(updated)
      }
    } catch (err) {
      setActionError(err.message || 'No se pudo actualizar la publicacion.')
    } finally {
      setActionLoading(false)
    }
  }

  async function handleConfirmDelete() {
    if (isAuthor) {
      // Eliminacion diferida a nivel de sesion: sobrevive al desmontaje hasta vencer 4500ms o Deshacer
      setConfirmDelete(false)
      setActionError(null)
      const targetId = post._id
      const queueKey = `post:${targetId}`
      const scheduled = scheduleDeferredDelete({
        key: queueKey,
        delayMs: 4500,
        commit: () => deletePost(targetId),
        onSuccess: () => {
          if (onPostDeletedRef.current) {
            onPostDeletedRef.current(targetId)
          }
        },
        onError: (err) => {
          if (isMountedRef.current) {
            setPendingSelfDelete(false)
            setActionError(err?.message || 'No se pudo eliminar la publicacion.')
          }
          showToast({
            message: err?.message || 'No se pudo eliminar la publicacion.',
            variant: 'error'
          })
        },
        onCancel: () => {
          if (isMountedRef.current) {
            setPendingSelfDelete(false)
          }
        }
      })

      if (!scheduled) return
      setPendingSelfDelete(true)

      showToast({
        message: 'Publicación eliminada',
        variant: 'info',
        durationMs: 4500,
        actionLabel: 'Deshacer',
        onAction: () => {
          cancelDeferredDelete(queueKey)
        }
      })
      return
    }

    try {
      setActionLoading(true)
      setActionError(null)
      await hideModeratedContent('post', post._id, 'Publicación ocultada desde el feed por moderación')
      if (onPostDeleted) {
        onPostDeleted(post._id)
      }
    } catch (err) {
      setActionError(err.message || 'No se pudo eliminar la publicacion.')
      setActionLoading(false)
    }
  }

  const feedRepostLabel =
    !repostedByLabel && repostInfo.reposts_count > 0 && repostInfo.latest_repost_by?.nombre
      ? repostInfo.reposts_count === 1
        ? `${repostInfo.latest_repost_by.nombre} reposteo`
        : `${repostInfo.latest_repost_by.nombre} y ${repostInfo.reposts_count - 1} mas repostearon`
      : null

  const activeRepostLabel = repostedByLabel || feedRepostLabel

  if (pendingSelfDelete) {
    return null
  }

  return (
    <article
      className='post-card post-card--clickable'
      tabIndex={isEditing ? undefined : 0}
      onClick={openViewerIfAllowed}
      onKeyDown={handleCardKeyDown}
    >
      {activeRepostLabel && (
        <div className='post-card__repost-banner'>
          <Repeat2 size={14} strokeWidth={2} />
          <span>{activeRepostLabel}</span>
        </div>
      )}

      <header className='post-card__header'>
        <div className='post-card__author-row'>
          {post.fk_id_usuario?._id ? (
            <Link
              to={isAuthor ? '/profile' : `/users/${post.fk_id_usuario._id}`}
              className='post-card__avatar-link'
              aria-label={`Ver perfil de ${post.fk_id_usuario.nombre || 'Usuario'}`}
            >
              <Avatar
                name={post.fk_id_usuario?.nombre || 'Usuario'}
                avatarUrl={post.fk_id_usuario?.avatar_url}
                size='md'
                priority={priority}
              />
            </Link>
          ) : (
            <Avatar
              name={post.fk_id_usuario?.nombre || 'Usuario'}
              avatarUrl={post.fk_id_usuario?.avatar_url}
              size='md'
              priority={priority}
            />
          )}
          <div className='post-card__meta'>
            {post.fk_id_usuario?._id ? (
              <Link
                to={isAuthor ? '/profile' : `/users/${post.fk_id_usuario._id}`}
                className='post-card__author post-card__author-link'
              >
                <span className='post-card__author-name'>{post.fk_id_usuario.nombre || 'Usuario'}</span>
                {post.fk_id_usuario.username && (
                  <span className='post-card__username'>@{post.fk_id_usuario.username}</span>
                )}
              </Link>
            ) : (
              <span className='post-card__author'>Usuario</span>
            )}
            <Link to={`/posts/${post._id}`} className='post-card__date'>
              <time dateTime={post.fecha_creacion}>
                {formatDate(post.fecha_creacion)}
              </time>
              {post.editado && (
                <span className='post-card__edited-tag' title={post.fecha_edicion ? `Editado el ${formatDate(post.fecha_edicion)}` : 'Publicación editada'}>
                  {' '}· Editado
                </span>
              )}
            </Link>
          </div>
        </div>

        {canManagePost && !isEditing && !confirmDelete && (
          <div className='post-card__menu-wrap' ref={menuRef} onClick={stopCardEventPropagation}>
            <button
              type='button'
              className={`post-card__menu-trigger${menuOpen ? ' post-card__menu-trigger--open' : ''}`}
              onClick={(e) => {
                e.stopPropagation()
                setOpenMenuPostId((prev) => (prev === post._id ? null : post._id))
              }}
              aria-label='Opciones de la publicación'
              aria-haspopup='menu'
              aria-expanded={menuOpen}
            >
              <MoreHorizontal size={18} strokeWidth={2} />
            </button>

            {menuOpen && (
              <div className='post-card__menu' role='menu' aria-label='Acciones de la publicación'>
                {canEditPost && (
                  <>
                    <button
                      type='button'
                      role='menuitem'
                      className='post-card__menu-item'
                      onClick={() => {
                        setOpenMenuPostId(null)
                        setEditContent(post.contenido || '')
                        setEditKeptImages(getPostImages(post))
                        for (const item of editNewImages) {
                          if (item.previewUrl) URL.revokeObjectURL(item.previewUrl)
                        }
                        setEditNewImages([])
                        setActionError(null)
                        setIsEditing(true)
                      }}
                    >
                      <Pencil size={15} strokeWidth={2} />
                      <span>Editar publicación</span>
                    </button>
                    <div className='post-card__menu-divider' role='separator' />
                  </>
                )}
                {canDeleteOrModerate && (
                  <button
                    type='button'
                    role='menuitem'
                    className='post-card__menu-item post-card__menu-item--danger'
                    onClick={() => {
                      setOpenMenuPostId(null)
                      setActionError(null)
                      setConfirmDelete(true)
                    }}
                  >
                    <Trash2 size={15} strokeWidth={2} />
                    <span>{isAuthor ? 'Eliminar publicación' : 'Ocultar publicación (Moderación)'}</span>
                  </button>
                )}
                {canReportPost && (
                  <>
                    {canDeleteOrModerate && <div className='post-card__menu-divider' role='separator' />}
                    <button
                      type='button'
                      role='menuitem'
                      className='post-card__menu-item'
                      onClick={() => {
                        setOpenMenuPostId(null)
                        setShowReportModal(true)
                      }}
                    >
                      <Flag size={15} strokeWidth={2} />
                      <span>Reportar publicación</span>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </header>

      {post.fk_id_comunidad?.nombre && (
        <div className='post-card__community'>
          <Users size={13} />
          <span>{post.fk_id_comunidad.nombre}</span>
        </div>
      )}

      {isEditing ? (
        <form className='post-card__edit-form' onSubmit={handleSaveEdit}>
          <MentionTextarea
            id={`post-edit-content-${post._id}`}
            name='edit_post_content'
            textareaRef={editTextareaRef}
            className='post-card__edit-textarea'
            value={editContent}
            onChange={(nextVal) => setEditContent(nextVal)}
            maxLength={MAX_LENGTH}
            rows={3}
            disabled={actionLoading}
          />

          {(editKeptImages.length > 0 || editNewImages.length > 0) && (
            <div className='post-card__edit-previews'>
              {editKeptImages.map((img, idx) => (
                <div key={img.url} className='post-card__edit-preview'>
                  <img
                    src={img.url}
                    alt={`Imagen ${idx + 1}`}
                    className='post-card__edit-preview-img'
                  />
                  <button
                    type='button'
                    className='post-card__edit-preview-remove'
                    onClick={() => handleRemoveKeptImage(img.url)}
                    disabled={actionLoading}
                    aria-label={`Quitar imagen ${idx + 1}`}
                  >
                    <X size={14} />
                  </button>
                </div>
              ))}
              {editNewImages.map((item, idx) => (
                <div key={item.id} className='post-card__edit-preview'>
                  <img
                    src={item.previewUrl}
                    alt={`Nueva imagen ${idx + 1}`}
                    className='post-card__edit-preview-img'
                  />
                  <button
                    type='button'
                    className='post-card__edit-preview-remove'
                    onClick={() => handleRemoveNewEditImage(item.id)}
                    disabled={actionLoading}
                    aria-label={`Quitar nueva imagen ${idx + 1}`}
                  >
                    <X size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className='post-card__edit-image-tools'>
            <EmojiPicker
              placement='top'
              align='left'
              disabled={actionLoading}
              onSelect={(emoji) => {
                insertEmojiAtCursor(editTextareaRef, editContent, emoji, MAX_LENGTH, setEditContent)
              }}
            />

            {editKeptImages.length + editNewImages.length < MAX_POST_IMAGES && (
              <label className='post-card__btn post-card__btn--ghost'>
                <ImagePlus size={14} />
                <span>
                  Agregar imagen ({editKeptImages.length + editNewImages.length}/{MAX_POST_IMAGES})
                </span>
                <input
                  id={`post-edit-image-${post._id}`}
                  name='edit_post_image'
                  type='file'
                  accept='image/jpeg,image/png,image/webp,image/gif'
                  multiple
                  onChange={handleEditImageChange}
                  disabled={actionLoading}
                  hidden
                />
              </label>
            )}
          </div>

          <div className='post-card__edit-footer'>
            <span className='post-card__counter'>
              {editContent.length} / {MAX_LENGTH}
            </span>
            <div className='post-card__edit-buttons'>
              <button
                type='button'
                className='post-card__btn post-card__btn--ghost'
                onClick={cancelEdit}
                disabled={actionLoading}
              >
                <X size={15} />
                <span>Cancelar</span>
              </button>
              <button
                type='submit'
                className='post-card__btn post-card__btn--primary'
                disabled={
                  actionLoading ||
                  (!editContent.trim() && editKeptImages.length === 0 && editNewImages.length === 0)
                }
              >
                <Check size={15} />
                <span>{actionLoading ? 'Guardando...' : 'Guardar'}</span>
              </button>
            </div>
          </div>
        </form>
      ) : (
        <>
          {post.contenido && (
            <div className='post-card__content-wrap'>
              <p className='post-card__content'>
                <RichTextWithMentions
                  text={
                    !defaultShowComments &&
                    !isExpanded &&
                    post.contenido.length > LONG_POST_TRUNCATE_LIMIT
                      ? truncatePreservingWords(post.contenido, LONG_POST_TRUNCATE_LIMIT)
                      : post.contenido
                  }
                  mentions={post.menciones}
                />
              </p>
              {!defaultShowComments && post.contenido.length > LONG_POST_TRUNCATE_LIMIT && (
                <button
                  type='button'
                  className='post-card__expand-btn'
                  onClick={(e) => {
                    e.stopPropagation()
                    setIsExpanded((prev) => !prev)
                  }}
                >
                  {isExpanded ? 'Ver menos' : 'Ver más'}
                </button>
              )}
            </div>
          )}
          {Array.isArray(post.media) && post.media.find((m) => m?.type === 'video') && (
            <VideoPlayer media={post.media.find((m) => m?.type === 'video')} />
          )}
          {postImages.length === 1 && (
            <div
              className={`post-card__image-wrap${
                !(postImages[0].width > 0 && postImages[0].height > 0)
                  ? ' post-card__image-wrap--legacy'
                  : ''
              }`}
            >
              {failedImageUrls.has(postImages[0].url) ? (
                <div className='post-card__image-fallback' role='img' aria-label='No se pudo cargar la imagen'>
                  <ImageOff size={20} aria-hidden='true' />
                  <span>No se pudo cargar la imagen</span>
                </div>
              ) : (
                <img
                  src={postImages[0].url}
                  alt='Imagen de la publicacion'
                  className='post-card__image'
                  width={postImages[0].width > 0 ? postImages[0].width : undefined}
                  height={postImages[0].height > 0 ? postImages[0].height : undefined}
                  loading={priority ? 'eager' : 'lazy'}
                  fetchPriority={priority ? 'high' : 'auto'}
                  decoding='async'
                  onError={() =>
                    setFailedImageUrls((prev) => new Set(prev).add(postImages[0].url))
                  }
                />
              )}
            </div>
          )}

          {postImages.length > 1 && (
            <div
              className='post-card__carousel'
              onTouchStart={(e) => {
                if (e.touches.length === 1) {
                  carouselTouchStartXRef.current = e.touches[0].clientX
                }
              }}
              onTouchEnd={(e) => {
                const startX = carouselTouchStartXRef.current
                carouselTouchStartXRef.current = null
                if (startX === null || e.changedTouches.length !== 1) return
                const dx = e.changedTouches[0].clientX - startX
                if (Math.abs(dx) < 40) return
                if (dx < 0 && safeCarouselIndex < postImages.length - 1) {
                  setCarouselIndex(safeCarouselIndex + 1)
                } else if (dx > 0 && safeCarouselIndex > 0) {
                  setCarouselIndex(safeCarouselIndex - 1)
                }
              }}
            >
              <div className='post-card__image-wrap'>
                {failedImageUrls.has(postImages[safeCarouselIndex].url) ? (
                  <div className='post-card__image-fallback' role='img' aria-label='No se pudo cargar la imagen'>
                    <ImageOff size={20} aria-hidden='true' />
                    <span>No se pudo cargar la imagen</span>
                  </div>
                ) : (
                  <img
                    src={postImages[safeCarouselIndex].url}
                    alt={`Imagen ${safeCarouselIndex + 1} de ${postImages.length}`}
                    className='post-card__image'
                    width={postImages[safeCarouselIndex].width > 0 ? postImages[safeCarouselIndex].width : undefined}
                    height={postImages[safeCarouselIndex].height > 0 ? postImages[safeCarouselIndex].height : undefined}
                    loading={isCarouselPriority ? 'eager' : 'lazy'}
                    fetchPriority={isCarouselPriority ? 'high' : 'auto'}
                    decoding='async'
                    onError={() =>
                      setFailedImageUrls((prev) =>
                        new Set(prev).add(postImages[safeCarouselIndex].url)
                      )
                    }
                  />
                )}
              </div>

              <span className='post-card__carousel-counter' aria-live='polite'>
                {safeCarouselIndex + 1} / {postImages.length}
              </span>

              {safeCarouselIndex > 0 && (
                <button
                  type='button'
                  className='post-card__carousel-nav post-card__carousel-nav--prev'
                  onClick={(e) => {
                    e.stopPropagation()
                    setCarouselIndex(safeCarouselIndex - 1)
                  }}
                  aria-label='Imagen anterior'
                >
                  <ChevronLeft size={18} />
                </button>
              )}

              {safeCarouselIndex < postImages.length - 1 && (
                <button
                  type='button'
                  className='post-card__carousel-nav post-card__carousel-nav--next'
                  onClick={(e) => {
                    e.stopPropagation()
                    setCarouselIndex(safeCarouselIndex + 1)
                  }}
                  aria-label='Imagen siguiente'
                >
                  <ChevronRight size={18} />
                </button>
              )}

              <div className='post-card__carousel-dots' role='tablist' aria-label='Indicadores del carrusel'>
                {postImages.map((img, idx) => (
                  <button
                    key={img.url}
                    type='button'
                    role='tab'
                    aria-selected={idx === safeCarouselIndex}
                    aria-label={`Ver imagen ${idx + 1}`}
                    className={`post-card__carousel-dot${idx === safeCarouselIndex ? ' post-card__carousel-dot--active' : ''}`}
                    onClick={(e) => {
                      e.stopPropagation()
                      setCarouselIndex(idx)
                    }}
                  />
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {confirmDelete && (
        <div className='post-card__confirm' onClick={stopCardEventPropagation}>
          <span className='post-card__confirm-text'>
            ¿Seguro que querés eliminar esta publicación?
          </span>
          <div className='post-card__confirm-buttons'>
            <button
              type='button'
              className='post-card__btn post-card__btn--ghost'
              onClick={() => setConfirmDelete(false)}
              disabled={actionLoading}
            >
              Cancelar
            </button>
            <button
              type='button'
              className='post-card__btn post-card__btn--danger'
              onClick={handleConfirmDelete}
              disabled={actionLoading}
            >
              {actionLoading ? 'Eliminando...' : 'Eliminar'}
            </button>
          </div>
        </div>
      )}

      {actionError && <Alert variant='error'>{actionError}</Alert>}

      <footer className='post-card__interactions' onClick={stopCardEventPropagation}>
        <LikeButton
          postId={post._id}
          initialLikesCount={post.likes_count}
          initialLikedByMe={post.liked_by_me}
          onError={setActionError}
        />

        <RepostButton
          postId={post._id}
          initialRepostsCount={post.reposts_count}
          initialRepostedByMe={post.reposted_by_me}
          initialLatestRepostBy={post.latest_repost_by}
          onRepostInfoChange={handleRepostInfoChange}
          onUnreposted={onUnreposted}
          onError={setActionError}
        />

        <button
          type='button'
          className={`post-card__action-pill${showComments ? ' post-card__action-pill--active' : ''}`}
          onClick={(e) => {
            e.stopPropagation()
            setShowComments((prev) => !prev)
          }}
          aria-expanded={showComments}
          aria-label='Comentarios'
          title='Comentarios'
        >
          <MessageCircle size={16} strokeWidth={2} />
          {commentsCount !== null && <span>{commentsCount}</span>}
        </button>

        <button
          type='button'
          className='post-card__action-pill'
          onClick={(e) => {
            e.stopPropagation()
            setShowShareModal(true)
          }}
          aria-label='Compartir publicación'
          title='Compartir por mensaje'
        >
          <Send size={15} strokeWidth={2} />
        </button>

        <BookmarkButton
          postId={post._id}
          initialBookmarked={post.is_bookmarked}
          onUnbookmarked={onUnbookmarked}
          onError={setActionError}
        />
      </footer>

      {showComments && (
        <CommentSection postId={post._id} onCountChange={setCommentsCount} />
      )}

      {showShareModal && (
        <SharePostModal post={post} onClose={() => setShowShareModal(false)} />
      )}
      {showReportModal && (
        <ReportModal
          tipoRecurso='post'
          recursoId={post._id}
          onClose={() => setShowReportModal(false)}
        />
      )}
    </article>
  )
}
