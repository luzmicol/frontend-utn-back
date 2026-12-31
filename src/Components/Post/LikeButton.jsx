import { useEffect, useRef, useState } from 'react'
import { Heart } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { getPostLikes, likePost, unlikePost } from '../../services/postService'

export default function LikeButton({
  postId,
  initialLikesCount,
  initialLikedByMe,
  onLikeChange,
  onError
}) {
  const { user: currentUser } = useAuth()
  const currentUserId = currentUser?._id ?? null
  const hasInitialData = initialLikesCount !== undefined
  const [prevContext, setPrevContext] = useState({
    postId,
    userId: currentUserId,
    count: initialLikesCount,
    liked: initialLikedByMe
  })
  const [likesCount, setLikesCount] = useState(initialLikesCount ?? 0)
  const [likedByMe, setLikedByMe] = useState(Boolean(initialLikedByMe))
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const mutationSeqRef = useRef(0)
  const hasUserInteractedRef = useRef(false)

  const contextChanged =
    postId !== prevContext.postId || currentUserId !== prevContext.userId
  const initialChanged =
    hasInitialData &&
    (initialLikesCount !== prevContext.count || initialLikedByMe !== prevContext.liked)

  if (contextChanged || initialChanged) {
    setPrevContext({
      postId,
      userId: currentUserId,
      count: initialLikesCount,
      liked: initialLikedByMe
    })
    setLikesCount(initialLikesCount ?? 0)
    setLikedByMe(Boolean(initialLikedByMe))
    if (contextChanged) {
      setBusy(false)
    }
  }

  useEffect(() => {
    mutationSeqRef.current += 1
    hasUserInteractedRef.current = false
    busyRef.current = false
  }, [postId, currentUserId])

  useEffect(() => {
    if (hasInitialData) return

    let isMounted = true
    const loadSeq = mutationSeqRef.current

    async function loadLikes() {
      try {
        const response = await getPostLikes(postId)
        if (
          isMounted &&
          !hasUserInteractedRef.current &&
          loadSeq === mutationSeqRef.current &&
          response.data
        ) {
          setLikesCount(response.data.likes_count ?? 0)
          setLikedByMe(Boolean(response.data.liked_by_me))
        }
      } catch {
        // Silencioso en carga inicial para no saturar la card
      }
    }

    loadLikes()

    return () => {
      isMounted = false
    }
  }, [postId, currentUserId, hasInitialData])

  async function handleToggle(event) {
    event?.stopPropagation?.()
    if (busyRef.current || busy) return

    const seq = ++mutationSeqRef.current
    hasUserInteractedRef.current = true
    busyRef.current = true

    const prevLiked = likedByMe
    const prevCount = likesCount
    const nextLiked = !prevLiked
    const nextCount = nextLiked ? prevCount + 1 : Math.max(0, prevCount - 1)

    setLikedByMe(nextLiked)
    setLikesCount(nextCount)
    setBusy(true)
    if (onError) onError(null)

    try {
      const response = nextLiked ? await likePost(postId) : await unlikePost(postId)
      if (seq !== mutationSeqRef.current) return
      if (response.data) {
        const finalCount = response.data.likes_count ?? nextCount
        const finalLiked = Boolean(response.data.liked_by_me)
        setLikesCount(finalCount)
        setLikedByMe(finalLiked)
        if (onLikeChange) {
          onLikeChange({ likes_count: finalCount, liked_by_me: finalLiked })
        }
      }
    } catch (err) {
      if (seq !== mutationSeqRef.current) return
      setLikedByMe(prevLiked)
      setLikesCount(prevCount)
      if (onError) {
        onError(err.message || 'No se pudo actualizar el me gusta.')
      }
    } finally {
      if (seq === mutationSeqRef.current) {
        busyRef.current = false
        setBusy(false)
      }
    }
  }

  return (
    <button
      type='button'
      className={`post-card__action-pill${likedByMe ? ' post-card__action-pill--liked' : ''}`}
      onClick={handleToggle}
      aria-disabled={busy}
      aria-busy={busy}
      aria-pressed={likedByMe}
      aria-label={likedByMe ? 'Quitar me gusta' : 'Me gusta'}
      title={likedByMe ? 'Quitar me gusta' : 'Me gusta'}
    >
      <Heart
        size={16}
        strokeWidth={2}
        fill={likedByMe ? 'currentColor' : 'none'}
      />
      <span>{likesCount}</span>
    </button>
  )
}
