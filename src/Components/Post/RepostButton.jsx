import { useEffect, useRef, useState } from 'react'
import { Repeat2 } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { getPostReposts, repostPost, unrepostPost } from '../../services/postService'

export default function RepostButton({
  postId,
  initialRepostsCount,
  initialRepostedByMe,
  onRepostInfoChange,
  onUnreposted,
  onError
}) {
  const { user: currentUser } = useAuth()
  const currentUserId = currentUser?._id ?? null
  const hasInitialData = initialRepostsCount !== undefined
  const [prevContext, setPrevContext] = useState({
    postId,
    userId: currentUserId,
    count: initialRepostsCount,
    reposted: initialRepostedByMe
  })
  const [repostsCount, setRepostsCount] = useState(initialRepostsCount ?? 0)
  const [repostedByMe, setRepostedByMe] = useState(Boolean(initialRepostedByMe))
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const mutationSeqRef = useRef(0)
  const hasUserInteractedRef = useRef(false)

  const contextChanged =
    postId !== prevContext.postId || currentUserId !== prevContext.userId
  const initialChanged =
    hasInitialData &&
    (initialRepostsCount !== prevContext.count || initialRepostedByMe !== prevContext.reposted)

  if (contextChanged || initialChanged) {
    setPrevContext({
      postId,
      userId: currentUserId,
      count: initialRepostsCount,
      reposted: initialRepostedByMe
    })
    setRepostsCount(initialRepostsCount ?? 0)
    setRepostedByMe(Boolean(initialRepostedByMe))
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

    async function loadReposts() {
      try {
        const response = await getPostReposts(postId)
        if (
          isMounted &&
          !hasUserInteractedRef.current &&
          loadSeq === mutationSeqRef.current &&
          response.data
        ) {
          const count = response.data.reposts_count ?? 0
          const byMe = Boolean(response.data.reposted_by_me)
          setRepostsCount(count)
          setRepostedByMe(byMe)
          if (onRepostInfoChange) {
            onRepostInfoChange({
              reposts_count: count,
              reposted_by_me: byMe,
              latest_repost_by: response.data.latest_repost_by ?? null
            })
          }
        }
      } catch {
        // Silencioso en carga inicial
      }
    }

    loadReposts()

    return () => {
      isMounted = false
    }
  }, [postId, currentUserId, hasInitialData, onRepostInfoChange])

  async function handleToggle(event) {
    event?.stopPropagation?.()
    if (busyRef.current || busy) return

    const seq = ++mutationSeqRef.current
    hasUserInteractedRef.current = true
    busyRef.current = true

    const prevReposted = repostedByMe
    const prevCount = repostsCount
    const nextReposted = !prevReposted
    const nextCount = nextReposted ? prevCount + 1 : Math.max(0, prevCount - 1)

    setRepostedByMe(nextReposted)
    setRepostsCount(nextCount)
    setBusy(true)
    if (onError) onError(null)

    if (onRepostInfoChange && nextReposted && currentUser) {
      onRepostInfoChange({
        reposts_count: nextCount,
        reposted_by_me: true,
        latest_repost_by: { _id: currentUser._id, nombre: currentUser.nombre }
      })
    }

    try {
      const response = nextReposted ? await repostPost(postId) : await unrepostPost(postId)
      if (seq !== mutationSeqRef.current) return
      if (response.data) {
        const finalCount = response.data.reposts_count ?? nextCount
        const finalByMe = Boolean(response.data.reposted_by_me)
        setRepostsCount(finalCount)
        setRepostedByMe(finalByMe)
        if (onRepostInfoChange) {
          onRepostInfoChange({
            reposts_count: finalCount,
            reposted_by_me: finalByMe,
            latest_repost_by: response.data.latest_repost_by ?? null
          })
        }
        if (!finalByMe && onUnreposted) {
          onUnreposted(postId)
        }
      }
    } catch (err) {
      if (seq !== mutationSeqRef.current) return
      setRepostedByMe(prevReposted)
      setRepostsCount(prevCount)
      if (onRepostInfoChange) {
        onRepostInfoChange({
          reposts_count: prevCount,
          reposted_by_me: prevReposted,
          latest_repost_by: null
        })
      }
      if (onError) {
        onError(err.message || 'No se pudo actualizar el repost.')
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
      className={`post-card__action-pill${repostedByMe ? ' post-card__action-pill--reposted' : ''}`}
      onClick={handleToggle}
      aria-disabled={busy}
      aria-busy={busy}
      aria-pressed={repostedByMe}
      aria-label={repostedByMe ? 'Deshacer repost' : 'Repostear publicacion'}
    >
      <Repeat2 size={16} strokeWidth={2} />
      <span>{repostsCount}</span>
    </button>
  )
}
