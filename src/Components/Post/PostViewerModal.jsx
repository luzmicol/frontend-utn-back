import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight, MessageCircle, Trash2, Users, X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { usePostViewer } from '../../context/PostViewerContext'
import { deletePost } from '../../services/postService'
import Avatar from '../UI/Avatar'
import RichTextWithMentions from '../UI/RichTextWithMentions'
import Alert from '../Alert/Alert'
import LikeButton from './LikeButton'
import RepostButton from './RepostButton'
import BookmarkButton from './BookmarkButton'
import CommentSection from './CommentSection'
import ZoomableImage from './ZoomableImage'
import VideoPlayer from './VideoPlayer'
import './PostViewerModal.css'

function getViewerImages(post) {
  if (Array.isArray(post?.imagenes) && post.imagenes.length > 0) {
    return post.imagenes
      .filter((img) => img && typeof img.url === 'string' && img.url)
      .map((img) => ({ url: img.url, width: img.width ?? null, height: img.height ?? null }))
  }
  if (post?.imagen_url) {
    return [{ url: post.imagen_url, width: post.imagen_width ?? null, height: post.imagen_height ?? null }]
  }
  return []
}

function formatDate(dateString) {
  if (!dateString) return ''
  return new Date(dateString).toLocaleString('es-AR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

export default function PostViewerModal() {
  const { user: currentUser } = useAuth()
  const viewer = usePostViewer()
  const post = viewer?.viewerState?.post || null
  const closePostViewer = viewer?.closePostViewer
  const goPrev = viewer?.goPrev
  const goNext = viewer?.goNext
  const updateViewerPost = viewer?.updateViewerPost
  const removePostFromViewer = viewer?.removePostFromViewer
  const onPostDeleted = viewer?.viewerState?.onPostDeleted
  const hasList = Boolean(viewer?.hasList)
  const hasPrev = Boolean(viewer?.hasPrev)
  const hasNext = Boolean(viewer?.hasNext)
  const currentIndex = viewer?.currentIndex ?? 0
  const totalCount = viewer?.totalCount ?? 1

  const [actionError, setActionError] = useState(null)
  const [commentsCount, setCommentsCount] = useState(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [mediaSelection, setMediaSelection] = useState({ postId: null, index: 0 })

  const initialImageIndex = viewer?.viewerState?.initialImageIndex ?? 0
  const postImages = getViewerImages(post)
  const activeImageIndex =
    post && postImages.length > 0
      ? mediaSelection.postId === post._id
        ? Math.min(mediaSelection.index, postImages.length - 1)
        : Math.min(initialImageIndex, postImages.length - 1)
      : 0

  const postId = post?._id
  const postCommentsCount = post?.comments_count
  const handleCommentsCountChange = useCallback(
    (count) => {
      setCommentsCount(count)
      if (postId && count !== postCommentsCount) {
        updateViewerPost?.({ comments_count: count })
      }
    },
    [postId, postCommentsCount, updateViewerPost]
  )

  // Bloquea el scroll del fondo mientras el visor esta abierto y escucha Escape / Flechas
  useEffect(() => {
    if (!post) return

    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        closePostViewer?.()
        return
      }
      if (event.target?.closest?.('input, textarea, select, [contenteditable="true"]')) {
        return
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        goPrev?.()
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        goNext?.()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [post, closePostViewer, goPrev, goNext])

  if (!post) return null

  const author = post.fk_id_usuario
  const authorId = author?._id
  const isAuthor = Boolean(currentUser?._id && authorId && String(authorId) === String(currentUser._id))
  const authorLink = isAuthor ? '/profile' : `/users/${authorId}`
  const hasImage = postImages.length > 0
  const postVideo = Array.isArray(post?.media)
    ? post.media.find((item) => item?.type === 'video' && (item.url || item.playback_hls_url)) || null
    : null
  const hasMedia = hasImage || Boolean(postVideo)
  const activeImage = hasImage ? postImages[activeImageIndex] : null
  const isConfirmingDelete = confirmDeleteId === post._id

  function selectImageIndex(nextIndex) {
    if (!post || postImages.length <= 1) return
    const clamped = Math.max(0, Math.min(nextIndex, postImages.length - 1))
    setMediaSelection({ postId: post._id, index: clamped })
  }

  function stopMediaControlEvent(event) {
    event.stopPropagation()
  }

  async function handleConfirmDelete() {
    if (!isAuthor || deleting) return
    try {
      setDeleting(true)
      setActionError(null)
      await deletePost(post._id)
      setConfirmDeleteId(null)
      if (onPostDeleted) {
        onPostDeleted(post._id)
      }
      removePostFromViewer?.(post._id)
    } catch (err) {
      setActionError(err.message || 'No se pudo eliminar la publicación.')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div
      className='post-viewer-backdrop'
      role='dialog'
      aria-modal='true'
      aria-label='Visor de publicación'
      onClick={() => closePostViewer?.()}
    >
      <div
        className={`post-viewer${hasMedia ? '' : ' post-viewer--no-media'}`}
        onClick={(e) => e.stopPropagation()}
      >
        {hasList && (
          <>
            <button
              type='button'
              className='post-viewer__nav post-viewer__nav--prev'
              onClick={() => goPrev?.()}
              disabled={!hasPrev}
              aria-label='Publicación anterior'
              title='Publicación anterior'
            >
              <ChevronLeft size={22} />
            </button>
            <button
              type='button'
              className='post-viewer__nav post-viewer__nav--next'
              onClick={() => goNext?.()}
              disabled={!hasNext}
              aria-label='Publicación siguiente'
              title='Publicación siguiente'
            >
              <ChevronRight size={22} />
            </button>
            <div className='post-viewer__mobile-nav' role='group' aria-label='Navegación entre publicaciones'>
              <button
                type='button'
                className='post-viewer__mobile-nav-btn'
                onClick={() => goPrev?.()}
                disabled={!hasPrev}
                aria-label='Publicación anterior'
              >
                <ChevronLeft size={18} />
              </button>
              <span className='post-viewer__mobile-nav-counter'>
                {currentIndex + 1} / {totalCount}
              </span>
              <button
                type='button'
                className='post-viewer__mobile-nav-btn'
                onClick={() => goNext?.()}
                disabled={!hasNext}
                aria-label='Publicación siguiente'
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </>
        )}

        <button
          type='button'
          className='post-viewer__close'
          onClick={() => closePostViewer?.()}
          aria-label='Cerrar visor'
        >
          <X size={20} />
        </button>

        {!hasImage && postVideo && (
          <div className='post-viewer__media'>
            <VideoPlayer key={postVideo.url || post._id} media={postVideo} />
          </div>
        )}

        {hasImage && activeImage && (
          <div className='post-viewer__media'>
            <ZoomableImage
              key={`${post._id}-${activeImage.url}`}
              src={activeImage.url}
              alt={
                postImages.length > 1
                  ? `Imagen ${activeImageIndex + 1} de ${postImages.length}`
                  : 'Imagen de la publicación'
              }
            />

            {postImages.length > 1 && (
              <>
                <span className='post-viewer__media-counter' aria-live='polite'>
                  Foto {activeImageIndex + 1} / {postImages.length}
                </span>

                {activeImageIndex > 0 && (
                  <button
                    type='button'
                    className='post-viewer__media-nav post-viewer__media-nav--prev'
                    onPointerDown={stopMediaControlEvent}
                    onDoubleClick={stopMediaControlEvent}
                    onClick={(e) => {
                      e.stopPropagation()
                      selectImageIndex(activeImageIndex - 1)
                    }}
                    aria-label='Imagen anterior de esta publicación'
                    title='Imagen anterior'
                  >
                    <ChevronLeft size={18} />
                  </button>
                )}

                {activeImageIndex < postImages.length - 1 && (
                  <button
                    type='button'
                    className='post-viewer__media-nav post-viewer__media-nav--next'
                    onPointerDown={stopMediaControlEvent}
                    onDoubleClick={stopMediaControlEvent}
                    onClick={(e) => {
                      e.stopPropagation()
                      selectImageIndex(activeImageIndex + 1)
                    }}
                    aria-label='Imagen siguiente de esta publicación'
                    title='Imagen siguiente'
                  >
                    <ChevronRight size={18} />
                  </button>
                )}

                <div
                  className='post-viewer__media-dots'
                  role='tablist'
                  aria-label='Imágenes de la publicación'
                  onPointerDown={stopMediaControlEvent}
                  onDoubleClick={stopMediaControlEvent}
                  onClick={stopMediaControlEvent}
                >
                  {postImages.map((img, idx) => (
                    <button
                      key={img.url}
                      type='button'
                      role='tab'
                      aria-selected={idx === activeImageIndex}
                      aria-label={`Ver foto ${idx + 1} de ${postImages.length}`}
                      className={`post-viewer__media-dot${idx === activeImageIndex ? ' post-viewer__media-dot--active' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation()
                        selectImageIndex(idx)
                      }}
                    />
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        <div className='post-viewer__sidebar'>
          <header className='post-viewer__header'>
            <Link to={authorLink} className='post-viewer__author'>
              <Avatar
                name={author?.nombre || 'Usuario'}
                avatarUrl={author?.avatar_url}
                size='sm'
                priority
              />
              <div className='post-viewer__author-meta'>
                <span className='post-viewer__author-name'>
                  {author?.nombre || 'Usuario'}
                </span>
                {author?.username && (
                  <span className='post-viewer__author-username'>@{author.username}</span>
                )}
              </div>
            </Link>

            <div className='post-viewer__header-right'>
              {post.fk_id_comunidad && (
                <Link
                  to={`/communities/${post.fk_id_comunidad._id}`}
                  className='post-viewer__community'
                >
                  <Users size={13} />
                  <span>{post.fk_id_comunidad.nombre}</span>
                </Link>
              )}
              {isAuthor && (
                <button
                  type='button'
                  className='post-viewer__delete-btn'
                  onClick={() => {
                    setActionError(null)
                    setConfirmDeleteId((prev) => (prev === post._id ? null : post._id))
                  }}
                  disabled={deleting}
                  aria-label='Eliminar publicación'
                  title='Eliminar publicación'
                >
                  <Trash2 size={15} />
                </button>
              )}
            </div>
          </header>

          <div className='post-viewer__scroll'>
            {isConfirmingDelete && (
              <div className='post-viewer__confirm'>
                <span className='post-viewer__confirm-text'>
                  ¿Seguro que querés eliminar esta publicación?
                </span>
                <div className='post-viewer__confirm-actions'>
                  <button
                    type='button'
                    className='post-viewer__confirm-btn'
                    onClick={() => setConfirmDeleteId(null)}
                    disabled={deleting}
                  >
                    Cancelar
                  </button>
                  <button
                    type='button'
                    className='post-viewer__confirm-btn post-viewer__confirm-btn--danger'
                    onClick={handleConfirmDelete}
                    disabled={deleting}
                  >
                    {deleting ? 'Eliminando...' : 'Eliminar'}
                  </button>
                </div>
              </div>
            )}
            <div className='post-viewer__caption-block'>
              {post.contenido && (
                <div className='post-viewer__caption'>
                  <p className='post-viewer__text'>
                    <RichTextWithMentions
                      text={post.contenido}
                      mentions={post.menciones}
                    />
                  </p>
                </div>
              )}

              <time className='post-viewer__date' dateTime={post.fecha_creacion}>
                {formatDate(post.fecha_creacion)}
              </time>
            </div>

            {actionError && (
              <div className='post-viewer__error'>
                <Alert variant='error'>{actionError}</Alert>
              </div>
            )}

            <div className='post-viewer__interactions'>
              <LikeButton
                key={`like-${post._id}`}
                postId={post._id}
                initialLikesCount={post.likes_count}
                initialLikedByMe={post.liked_by_me}
                onLikeChange={(patch) => updateViewerPost?.(patch)}
                onError={setActionError}
              />
              <RepostButton
                key={`repost-${post._id}`}
                postId={post._id}
                initialRepostsCount={post.reposts_count}
                initialRepostedByMe={post.reposted_by_me}
                initialLatestRepostBy={post.latest_repost_by}
                onRepostInfoChange={(info) => updateViewerPost?.(info)}
                onError={setActionError}
              />
              <span
                className='post-viewer__comment-count'
                aria-label='Comentarios'
                title='Comentarios'
              >
                <MessageCircle size={15} />
                {commentsCount !== null && <span>{commentsCount}</span>}
              </span>
              <BookmarkButton
                key={`bookmark-${post._id}`}
                postId={post._id}
                initialBookmarked={post.is_bookmarked}
                onBookmarkChange={(patch) => updateViewerPost?.(patch)}
                onError={setActionError}
              />
            </div>

            <div className='post-viewer__comments'>
              <CommentSection
                key={`comments-${post._id}`}
                postId={post._id}
                onCountChange={handleCommentsCountChange}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
