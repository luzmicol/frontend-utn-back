import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Flag, Send, Trash2 } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { getPostComments, createComment, deleteComment } from '../../services/postService'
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
  const [comments, setComments] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [retryTick, setRetryTick] = useState(0)

  const commentFieldId = useId()
  const [contenido, setContenido] = useState('')
  const commentTextareaRef = useRef(null)
  const onCountChangeRef = useRef(onCountChange)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState(null)
  const [deletingId, setDeletingId] = useState(null)
  const [reportingCommentId, setReportingCommentId] = useState(null)

  useEffect(() => {
    onCountChangeRef.current = onCountChange
  }, [onCountChange])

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
        const list = response.data?.comments ?? []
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
      setContenido('')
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

  async function handleDelete(commentId) {
    try {
      setDeletingId(commentId)
      setSubmitError(null)
      await deleteComment(postId, commentId)
      setComments((prev) => {
        const next = prev.filter((c) => c._id !== commentId)
        if (onCountChange) onCountChange(next.length)
        return next
      })
    } catch (err) {
      setSubmitError(err.message || 'No se pudo eliminar el comentario.')
    } finally {
      setDeletingId(null)
    }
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
            return (
              <li key={comment._id} className='comment-item'>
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

                  {isOwner ? (
                    <button
                      type='button'
                      className='comment-item__delete'
                      onClick={() => handleDelete(comment._id)}
                      disabled={deletingId === comment._id}
                      aria-label='Eliminar comentario'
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
                <p className='comment-item__content'>
                  <RichTextWithMentions text={comment.contenido} mentions={comment.menciones} />
                </p>
              </li>
            )
          })}
        </ul>
      )}

      <form className='comment-form' onSubmit={handleSubmit}>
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
