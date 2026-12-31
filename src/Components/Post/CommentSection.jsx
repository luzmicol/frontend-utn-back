import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Flag, Reply, Send, Trash2, X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { getPostComments, createComment, deleteComment } from '../../services/postService'
import { getCacheEpoch } from '../../utils/memoryCache'
import { clearDraft, getDraft, setDraft } from '../../utils/draftStorage'
import {
  cancelDeferredDelete,
  isDeferredDeletePending,
  scheduleDeferredDelete
} from '../../utils/deferredDeleteQueue'
import Alert from '../Alert/Alert'
import Avatar from '../UI/Avatar'
import MentionTextarea from '../UI/MentionTextarea'
import EmojiPicker from '../UI/EmojiPicker'
import ReportModal from '../Moderation/ReportModal'
import { insertEmojiAtCursor } from '../../utils/emojiUtils'
import RichTextWithMentions from '../UI/RichTextWithMentions'
import './CommentSection.css'

const MAX_COMMENT_LENGTH = 1000
const COMMENT_TEXTAREA_MAX_HEIGHT = 160
const UNDO_DELETE_WINDOW_MS = 4500

function formatCommentDate(dateString) {
  if (!dateString) return ''
  return new Date(dateString).toLocaleString('es-AR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  })
}

export default function CommentSection({ postId, onCountChange }) {
  const { user } = useAuth()
  const { showToast } = useToast()
  const [comments, setComments] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [retryTick, setRetryTick] = useState(0)

  const commentFieldId = useId()
  const [contenido, setContenido] = useState(() => getDraft(user?._id, 'comment', postId))
  const contenidoRef = useRef(contenido)
  const activeDraftTargetRef = useRef({ userId: user?._id || null, postId })
  const commentTextareaRef = useRef(null)
  const onCountChangeRef = useRef(onCountChange)
  const isMountedRef = useRef(true)
  const highlightTimerRef = useRef(null)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState(null)
  const [reportingCommentId, setReportingCommentId] = useState(null)
  const [replyTarget, setReplyTarget] = useState(null)
  const [highlightedCommentId, setHighlightedCommentId] = useState(null)

  useEffect(() => {
    contenidoRef.current = contenido
  }, [contenido])

  useEffect(() => {
    onCountChangeRef.current = onCountChange
  }, [onCountChange])

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current)
    }
  }, [])

  // Restaurar borrador de comentario al cambiar postId o usuario, protegiendo contra logout (epoch) y cambios rapidos
  useEffect(() => {
    let cancelled = false
    const uid = user?._id || null
    const effectEpoch = getCacheEpoch()
    const restored = getDraft(uid, 'comment', postId)

    activeDraftTargetRef.current = { userId: uid, postId }
    contenidoRef.current = restored

    Promise.resolve().then(() => {
      if (!cancelled) {
        setContenido(restored)
      }
    })

    return () => {
      cancelled = true
      if (
        uid &&
        postId &&
        effectEpoch === getCacheEpoch() &&
        activeDraftTargetRef.current.userId === uid &&
        activeDraftTargetRef.current.postId === postId
      ) {
        setDraft(uid, 'comment', postId, contenidoRef.current, { expectedEpoch: effectEpoch })
      }
    }
  }, [user?._id, postId])

  // Guardar borrador con debounce breve mientras se escribe
  useEffect(() => {
    const uid = user?._id || null
    if (!uid || !postId) return undefined
    const debounceEpoch = getCacheEpoch()
    const timer = setTimeout(() => {
      if (
        activeDraftTargetRef.current.userId === uid &&
        activeDraftTargetRef.current.postId === postId
      ) {
        setDraft(uid, 'comment', postId, contenido, { expectedEpoch: debounceEpoch })
      }
    }, 300)
    return () => clearTimeout(timer)
  }, [contenido, user?._id, postId])

  // Crecimiento automatico tipo Instagram sin redimensionamiento manual
  useEffect(() => {
    const el = commentTextareaRef.current
    if (!el) return
    el.style.height = 'auto'
    const nextHeight = Math.min(el.scrollHeight, COMMENT_TEXTAREA_MAX_HEIGHT)
    el.style.height = `${nextHeight}px`
    el.style.overflowY = el.scrollHeight > COMMENT_TEXTAREA_MAX_HEIGHT ? 'auto' : 'hidden'
  }, [contenido])

  useEffect(() => {
    let isMounted = true

    async function loadComments() {
      try {
        setLoading(true)
        setError(null)
        const response = await getPostComments(postId)
        const list = (response.data?.comments ?? []).filter(
          (c) => !isDeferredDeletePending(`comment:${postId}:${c._id}`)
        )
        if (isMounted) {
          setComments(list)
          onCountChangeRef.current?.(list.length)
        }
      } catch (err) {
        if (isMounted) {
          setError(err.message || 'No se pudieron cargar los comentarios.')
        }
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }

    loadComments()

    return () => {
      isMounted = false
    }
  }, [postId, retryTick])

  async function handleSubmit(event) {
    event.preventDefault()
    const trimmed = contenido.trim()
    if (!trimmed) {
      setSubmitError('Escribi un comentario antes de enviar.')
      return
    }

    try {
      setSubmitting(true)
      setSubmitError(null)
      const response = await createComment(postId, trimmed)
      const created = response.data?.comment
      clearDraft(user?._id, 'comment', postId)
      contenidoRef.current = ''
      setContenido('')
      setReplyTarget(null)
      if (created) {
        setComments((prev) => {
          const next = [...prev, created]
          if (onCountChange) onCountChange(next.length)
          return next
        })
      }
    } catch (err) {
      setSubmitError(err.message || 'No se pudo publicar el comentario.')
    } finally {
      setSubmitting(false)
    }
  }

  function handleReplyToComment(comment) {
    const author = comment.fk_id_usuario
    const username = author?.username || ''
    const authorName = author?.nombre || 'Usuario'
    setReplyTarget({
      _id: comment._id,
      authorName,
      username,
      snippet: String(comment.contenido || '').slice(0, 72)
    })
    if (username) {
      const mentionPrefix = `@${username} `
      setContenido((prev) => (prev.startsWith(mentionPrefix) ? prev : `${mentionPrefix}${prev}`))
    }
    requestAnimationFrame(() => {
      commentTextareaRef.current?.focus({ preventScroll: true })
    })
  }

  function handleJumpToComment(targetId) {
    if (!targetId || typeof document === 'undefined') return
    const el = document.getElementById(`comment-${targetId}`)
    if (!el) return
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'center' })
    setHighlightedCommentId(targetId)
    if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current)
    highlightTimerRef.current = setTimeout(() => {
      highlightTimerRef.current = null
      setHighlightedCommentId((prev) => (prev === targetId ? null : prev))
    }, 1800)
  }

  function handleDelete(commentId) {
    const targetIndex = comments.findIndex((c) => c._id === commentId)
    const queueKey = `comment:${postId}:${commentId}`
    if (targetIndex === -1 || isDeferredDeletePending(queueKey)) return
    const removedComment = comments[targetIndex]
    setSubmitError(null)

    const restoreCommentIfMounted = () => {
      if (!isMountedRef.current) return
      setComments((prev) => {
        if (prev.some((c) => c._id === commentId)) return prev
        const copy = [...prev]
        copy.splice(Math.min(targetIndex, copy.length), 0, removedComment)
        if (onCountChangeRef.current) onCountChangeRef.current(copy.length)
        return copy
      })
    }

    const scheduled = scheduleDeferredDelete({
      key: queueKey,
      delayMs: UNDO_DELETE_WINDOW_MS,
      commit: () => deleteComment(postId, commentId),
      onCancel: restoreCommentIfMounted,
      onError: (err) => {
        restoreCommentIfMounted()
        showToast({
          message: err?.message || 'No se pudo eliminar el comentario.',
          variant: 'error'
        })
      }
    })

    if (!scheduled) return

    setComments((prev) => {
      const next = prev.filter((c) => c._id !== commentId)
      if (onCountChange) onCountChange(next.length)
      return next
    })

    showToast({
      message: 'Comentario eliminado',
      variant: 'info',
      durationMs: UNDO_DELETE_WINDOW_MS,
      actionLabel: 'Deshacer',
      onAction: () => {
        cancelDeferredDelete(queueKey)
      }
    })
  }

  return (
    <div className='comment-section'>
      {loading && <p className='comment-section__status'>Cargando comentarios...</p>}

      {!loading && error && (
        <div className='comment-section__error'>
          <Alert variant='error'>{error}</Alert>
          <button
            type='button'
            className='post-card__action-pill'
            onClick={() => setRetryTick((prev) => prev + 1)}
          >
            Reintentar
          </button>
        </div>
      )}

      {!loading && !error && comments.length === 0 && (
        <p className='comment-section__status'>Todavia no hay comentarios.</p>
      )}

      {!loading && !error && comments.length > 0 && (
        <ul className='comment-section__list'>
          {comments.map((comment) => {
            const isOwner = Boolean(user?._id && comment.fk_id_usuario?._id === user._id)
            const isHighlighted = highlightedCommentId === comment._id
            return (
              <li
                key={comment._id}
                id={`comment-${comment._id}`}
                className={`comment-item${isHighlighted ? ' comment-item--highlighted' : ''}`}
              >
                <div className='comment-item__header'>
                  <div className='comment-item__meta'>
                    <Avatar
                      name={comment.fk_id_usuario?.nombre || 'Usuario'}
                      avatarUrl={comment.fk_id_usuario?.avatar_url}
                      size='xs'
                    />
                    {comment.fk_id_usuario?._id ? (
                      <Link
                        to={isOwner ? '/profile' : `/users/${comment.fk_id_usuario._id}`}
                        className='comment-item__author'
                        style={{ textDecoration: 'none' }}
                      >
                        {comment.fk_id_usuario.nombre || 'Usuario'}
                        {comment.fk_id_usuario.username && (
                          <span style={{ fontWeight: 400, color: 'var(--text-muted)', fontSize: '0.78rem' }}>
                            {' '}@{comment.fk_id_usuario.username}
                          </span>
                        )}
                      </Link>
                    ) : (
                      <span className='comment-item__author'>Usuario</span>
                    )}
                    <time className='comment-item__date' dateTime={comment.fecha_creacion}>
                      {formatCommentDate(comment.fecha_creacion)}
                    </time>
                  </div>

                  <div className='comment-item__actions'>
                    {user?._id && (
                      <button
                        type='button'
                        className='comment-item__reply'
                        onClick={() => handleReplyToComment(comment)}
                        aria-label={`Responder a ${comment.fk_id_usuario?.nombre || 'Usuario'}`}
                        title='Responder'
                      >
                        <Reply size={13} />
                      </button>
                    )}
                    {isOwner ? (
                      <button
                        type='button'
                        className='comment-item__delete'
                        onClick={() => handleDelete(comment._id)}
                        aria-label='Eliminar comentario'
                        title='Eliminar'
                      >
                        <Trash2 size={14} />
                      </button>
                    ) : user?._id && (
                      <button
                        type='button'
                        className='comment-item__delete'
                        onClick={() => setReportingCommentId(comment._id)}
                        aria-label='Reportar comentario'
                        title='Reportar comentario'
                      >
                        <Flag size={13} />
                      </button>
                    )}
                  </div>
                </div>
                <p className='comment-item__content'>
                  <RichTextWithMentions text={comment.contenido} mentions={comment.menciones} />
                </p>
              </li>
            )
          })}
        </ul>
      )}

      <form className='comment-form' onSubmit={handleSubmit}>
        {replyTarget && (
          <div className='comment-form__reply-bar'>
            <button
              type='button'
              className='comment-form__reply-jump'
              onClick={() => handleJumpToComment(replyTarget._id)}
              title='Ir al comentario original'
            >
              <Reply size={13} aria-hidden='true' />
              <span>
                Respondiendo a <strong>{replyTarget.authorName}</strong>
                {replyTarget.username ? ` (@${replyTarget.username})` : ''}
              </span>
            </button>
            <button
              type='button'
              className='comment-form__reply-cancel'
              onClick={() => setReplyTarget(null)}
              aria-label='Cancelar respuesta'
            >
              <X size={13} />
            </button>
          </div>
        )}

        <MentionTextarea
          id={commentFieldId}
          name='comment_content'
          textareaRef={commentTextareaRef}
          className='comment-form__input'
          placeholder='Escribi un comentario...'
          value={contenido}
          onChange={(nextVal) => {
            setContenido(nextVal)
            if (submitError) setSubmitError(null)
          }}
          maxLength={MAX_COMMENT_LENGTH}
          rows={1}
          disabled={submitting}
        />

        {submitError && <Alert variant='error'>{submitError}</Alert>}

        <div className='comment-form__footer'>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
            <EmojiPicker
              placement='top'
              align='left'
              disabled={submitting}
              onSelect={(emoji) => {
                insertEmojiAtCursor(commentTextareaRef, contenido, emoji, MAX_COMMENT_LENGTH, (nextVal) => {
                  setContenido(nextVal)
                  if (submitError) setSubmitError(null)
                })
              }}
            />
            <span className='comment-form__counter'>
              {contenido.length} / {MAX_COMMENT_LENGTH}
            </span>
          </div>
          <button
            type='submit'
            className='comment-form__submit'
            disabled={submitting || !contenido.trim()}
          >
            <Send size={14} />
            <span>{submitting ? 'Enviando...' : 'Comentar'}</span>
          </button>
        </div>
      </form>
      {reportingCommentId && (
        <ReportModal
          tipoRecurso='comment'
          recursoId={reportingCommentId}
          onClose={() => setReportingCommentId(null)}
        />
      )}
    </div>
  )
}
