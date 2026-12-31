import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowUp, Compass, Users } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { getPosts } from '../../services/postService'
import {
  CACHE_TTL,
  SHARED_CACHE_KEYS,
  fetchWithCache,
  getCacheEpoch,
  getCachedData,
  invalidateCache,
  setCachedData
} from '../../utils/memoryCache'
import PostComposer from '../../Components/Post/PostComposer'
import PostCard from '../../Components/Post/PostCard'
import FeedSuggestionsSidebar from '../../Components/Feed/FeedSuggestionsSidebar'
import Alert from '../../Components/Alert/Alert'
import './FeedScreen.css'

const PAGE_LIMIT = 20

function FeedSkeleton() {
  return (
    <div className='feed-stream' aria-busy='true' aria-label='Cargando publicaciones'>
      {[0, 1, 2].map((item) => (
        <div key={item} className='feed-skeleton-card'>
          <div className='feed-skeleton-card__head'>
            <span className='feed-skeleton feed-skeleton--avatar' />
            <div className='feed-skeleton-card__meta'>
              <span className='feed-skeleton feed-skeleton--name' />
              <span className='feed-skeleton feed-skeleton--date' />
            </div>
          </div>
          <span className='feed-skeleton feed-skeleton--line-full' />
          <span className='feed-skeleton feed-skeleton--line-md' />
          {item === 0 && <span className='feed-skeleton feed-skeleton--media' />}
        </div>
      ))}
    </div>
  )
}

function mergePostsUnique(existing, incoming) {
  const seen = new Set(existing.map((p) => p._id))
  const merged = [...existing]
  for (const post of incoming) {
    if (!seen.has(post._id)) {
      seen.add(post._id)
      merged.push(post)
    }
  }
  return merged
}

const FEED_CACHE_KEY = SHARED_CACHE_KEYS.FEED_POSTS
const FEED_VISIBILITY_COOLDOWN_MS = 10000
const FEED_NEW_POSTS_CHECK_MS = 90000

export default function FeedScreen() {
  const location = useLocation()
  const navigate = useNavigate()
  const { user: currentUser } = useAuth()
  const currentUserId = currentUser?._id || null
  const initialCache = getCachedData(FEED_CACHE_KEY)?.data
  const [posts, setPosts] = useState(() => initialCache?.posts ?? [])
  const [pendingNewPosts, setPendingNewPosts] = useState([])
  const [page, setPage] = useState(() => initialCache?.page ?? 1)
  const [hasMore, setHasMore] = useState(() => Boolean(initialCache?.hasMore))
  const [loading, setLoading] = useState(() => !initialCache)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState(null)
  const [feedActionError, setFeedActionError] = useState(null)
  const [highlightedPostId, setHighlightedPostId] = useState(null)
  const refreshingRef = useRef(false)
  const lastFeedFetchRef = useRef(0)
  const postsRef = useRef(posts)
  const checkNewPostsRef = useRef(null)

  useEffect(() => {
    postsRef.current = posts
  }, [posts])

  // Aislamiento por usuario: descartar publicaciones pendientes al cambiar de cuenta
  useEffect(() => {
    Promise.resolve().then(() => setPendingNewPosts([]))
  }, [currentUserId])

  // Deteccion discreta de nuevas publicaciones disponibles sin reemplazar la lectura actual
  useEffect(() => {
    if (!currentUserId) {
      checkNewPostsRef.current = null
      return undefined
    }
    let isMounted = true
    let inFlight = false
    const sessionEpoch = getCacheEpoch()

    async function checkNewPosts() {
      if (
        inFlight ||
        refreshingRef.current ||
        document.visibilityState !== 'visible' ||
        postsRef.current.length === 0
      ) {
        return
      }
      inFlight = true
      try {
        const res = await getPosts({ page: 1, limit: 10, fresh: true })
        if (!isMounted || sessionEpoch !== getCacheEpoch()) return
        const latest = res.data?.posts ?? []
        const existingIds = new Set(postsRef.current.map((p) => String(p._id)))
        const freshOnly = latest.filter((p) => !existingIds.has(String(p._id)))
        if (freshOnly.length > 0) {
          setPendingNewPosts((prev) => mergePostsUnique(freshOnly, prev))
        }
      } catch {
        // Silencioso: no interrumpir la lectura del Feed
      } finally {
        inFlight = false
      }
    }

    checkNewPostsRef.current = checkNewPosts
    const intervalId = setInterval(checkNewPosts, FEED_NEW_POSTS_CHECK_MS)
    return () => {
      isMounted = false
      if (checkNewPostsRef.current === checkNewPosts) {
        checkNewPostsRef.current = null
      }
      clearInterval(intervalId)
    }
  }, [currentUserId])

  function handleApplyPendingNewPosts() {
    if (pendingNewPosts.length === 0) return
    const incoming = pendingNewPosts
    setPendingNewPosts([])
    setPosts((prev) => {
      const merged = mergePostsUnique(incoming, prev)
      setCachedData(
        FEED_CACHE_KEY,
        { posts: merged, page, hasMore },
        CACHE_TTL.FEED
      )
      return merged
    })
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({ top: 0, left: 0, behavior: prefersReduced ? 'auto' : 'smooth' })
  }

  useEffect(() => {
    let isMounted = true

    async function handleRefreshFeed() {
      if (refreshingRef.current) return
      refreshingRef.current = true
      invalidateCache(FEED_CACHE_KEY)
      setError(null)
      setFeedActionError(null)

      try {
        const res = await getPosts({ page: 1, limit: PAGE_LIMIT, fresh: true })
        lastFeedFetchRef.current = Date.now()
        if (!isMounted) return
        const nextPosts = res.data?.posts ?? []
        const nextHasMore = Boolean(res.data?.pagination?.has_more)
        setPosts(nextPosts)
        setPendingNewPosts([])
        setPage(1)
        setHasMore(nextHasMore)
        setCachedData(FEED_CACHE_KEY, { posts: nextPosts, hasMore: nextHasMore }, CACHE_TTL.FEED)
      } catch (err) {
        if (isMounted) {
          setFeedActionError(
            err.message || 'No se pudo actualizar el Feed. Intentá nuevamente.'
          )
        }
      } finally {
        refreshingRef.current = false
      }
    }

    function handleVisibilityChange() {
      if (
        document.visibilityState === 'visible' &&
        !getCachedData(FEED_CACHE_KEY)?.isFresh &&
        Date.now() - lastFeedFetchRef.current >= FEED_VISIBILITY_COOLDOWN_MS
      ) {
        // Si el usuario esta leyendo mas abajo, no reemplazar el Feed: detectar nuevas y mostrar capsula
        const scrollY = window.scrollY ?? window.pageYOffset ?? 0
        if (scrollY > 120 && checkNewPostsRef.current) {
          checkNewPostsRef.current()
        } else {
          handleRefreshFeed()
        }
      }
    }

    window.addEventListener('loop:feed-refresh', handleRefreshFeed)
    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => {
      isMounted = false
      window.removeEventListener('loop:feed-refresh', handleRefreshFeed)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [])

  useEffect(() => {
    let isMounted = true
    const hasCached = Boolean(getCachedData(FEED_CACHE_KEY)?.data)

    async function loadFeed() {
      try {
        if (!hasCached) {
          setLoading(true)
        }
        setError(null)
        const response = await fetchWithCache(
          FEED_CACHE_KEY,
          async () => {
            const res = await getPosts({ page: 1, limit: PAGE_LIMIT })
            lastFeedFetchRef.current = Date.now()
            return {
              posts: res.data?.posts ?? [],
              hasMore: Boolean(res.data?.pagination?.has_more)
            }
          },
          { ttlMs: CACHE_TTL.FEED }
        )
        if (isMounted) {
          setPosts(response.posts)
          setPage(response.page ?? 1)
          setHasMore(response.hasMore)
        }
      } catch (err) {
        if (isMounted && !hasCached) {
          setError(err.message || 'No se pudieron cargar las publicaciones.')
        }
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }

    loadFeed()

    return () => {
      isMounted = false
    }
  }, [])

  async function handleLoadMore() {
    if (loadingMore || !hasMore) return

    try {
      setLoadingMore(true)
      setFeedActionError(null)
      const nextPage = page + 1
      const response = await getPosts({ page: nextPage, limit: PAGE_LIMIT })
      const incoming = response.data?.posts ?? []
      const nextHasMore = Boolean(response.data?.pagination?.has_more)
      setPosts((prev) => {
        const merged = mergePostsUnique(prev, incoming)
        setCachedData(
          FEED_CACHE_KEY,
          { posts: merged, page: nextPage, hasMore: nextHasMore },
          CACHE_TTL.FEED
        )
        return merged
      })
      setPage(nextPage)
      setHasMore(nextHasMore)
    } catch (err) {
      setFeedActionError(
        err.message || 'No se pudieron cargar más publicaciones. Intentá nuevamente.'
      )
    } finally {
      setLoadingMore(false)
    }
  }

  // Scroll y resaltado temporal al llegar desde una notificacion
  useEffect(() => {
    const targetPostId = location.state?.highlightPostId
    if (loading || !targetPostId) return

    let clearTimer = null
    const frame = requestAnimationFrame(() => {
      const element = document.getElementById(`post-${targetPostId}`)
      if (element) {
        element.scrollIntoView({ behavior: 'smooth', block: 'center' })
        setHighlightedPostId(targetPostId)
        clearTimer = setTimeout(() => {
          setHighlightedPostId((prev) => (prev === targetPostId ? null : prev))
        }, 2600)
      }
    })

    const nextState = location.state?.focusComposer
      ? { focusComposer: location.state.focusComposer }
      : null
    navigate(location.pathname, { replace: true, state: nextState })

    return () => {
      cancelAnimationFrame(frame)
      if (clearTimer) clearTimeout(clearTimer)
    }
  }, [loading, location.pathname, location.state, navigate, posts.length])

  function handlePostCreated(newPost) {
    setPosts((prev) => {
      const next = mergePostsUnique([newPost], prev)
      setCachedData(FEED_CACHE_KEY, { posts: next, hasMore }, CACHE_TTL.FEED)
      return next
    })
  }

  // Sincronizar publicaciones creadas desde el modal movil sin cambiar de ruta
  useEffect(() => {
    function onGlobalPostCreated(event) {
      const created = event?.detail
      if (!created?._id) return
      setPosts((prev) => {
        const next = mergePostsUnique([created], prev)
        setCachedData(FEED_CACHE_KEY, { posts: next, hasMore }, CACHE_TTL.FEED)
        return next
      })
    }
    window.addEventListener('loop:post-created', onGlobalPostCreated)
    return () => window.removeEventListener('loop:post-created', onGlobalPostCreated)
  }, [hasMore])

  function handlePostUpdated(updatedPost) {
    setPosts((prev) => {
      const next = prev.map((item) => (item._id === updatedPost._id ? updatedPost : item))
      setCachedData(FEED_CACHE_KEY, { posts: next, hasMore }, CACHE_TTL.FEED)
      return next
    })
  }

  function handlePostDeleted(deletedPostId) {
    setPosts((prev) => {
      const next = prev.filter((item) => item._id !== deletedPostId)
      setCachedData(FEED_CACHE_KEY, { posts: next, hasMore }, CACHE_TTL.FEED)
      return next
    })
  }

  const priorityPostIds = new Set()
  for (const post of posts) {
    if (priorityPostIds.size >= 2) break
    const hasImages =
      (Array.isArray(post?.imagenes) && post.imagenes.length > 0) ||
      Boolean(post?.imagen_url)
    if (hasImages && post?._id) {
      priorityPostIds.add(post._id)
    }
  }

  return (
    <div className='feed-layout'>
      <section className='feed-layout__main'>
        <header className='feed-header'>
          <h1 className='feed-header__title'>Inicio</h1>
        </header>

        <PostComposer
          onPostCreated={handlePostCreated}
          autoFocusTrigger={location.state?.focusComposer}
          placeholder='¿Qué está pasando en LOOP?'
        />

        {loading && <FeedSkeleton />}

        {!loading && error && <Alert variant='error'>{error}</Alert>}

        {!loading && !error && feedActionError && (
          <Alert variant='error'>{feedActionError}</Alert>
        )}

        {!loading && !error && posts.length === 0 && (
          <div className='feed-empty'>
            <span className='feed-empty__icon' aria-hidden='true'>
              <Compass size={24} />
            </span>
            <h2 className='feed-empty__title'>Tu Feed todavía está vacío</h2>
            <p className='feed-empty__text'>
              Acá vas a ver las publicaciones de las personas que seguís y las comunidades de las que formás parte. Empezá descubriendo perfiles y comunidades en LOOP.
            </p>
            <div className='feed-empty__actions'>
              <Link to='/explore' className='feed-empty__btn feed-empty__btn--primary'>
                <Compass size={16} aria-hidden='true' />
                <span>Ir a Explorar</span>
              </Link>
              <Link to='/communities' className='feed-empty__btn'>
                <Users size={16} aria-hidden='true' />
                <span>Descubrir comunidades</span>
              </Link>
            </div>
          </div>
        )}

        {!loading && !error && posts.length > 0 && (
          <div className='feed-stream'>
            {pendingNewPosts.length > 0 && (
              <div className='feed-new-posts-wrap'>
                <button
                  type='button'
                  className='feed-new-posts-pill'
                  onClick={handleApplyPendingNewPosts}
                >
                  <ArrowUp size={14} strokeWidth={2.3} aria-hidden='true' />
                  <span>
                    {pendingNewPosts.length === 1
                      ? '1 nueva publicación'
                      : `${pendingNewPosts.length} nuevas publicaciones`}
                  </span>
                </button>
              </div>
            )}

            {posts.map((post, idx) => (
              <div
                key={post._id}
                id={`post-${post._id}`}
                className={
                  highlightedPostId === post._id ? 'feed-post-highlight' : undefined
                }
              >
                <PostCard
                  post={post}
                  viewerPosts={posts}
                  viewerIndex={idx}
                  priority={priorityPostIds.has(post._id)}
                  onPostUpdated={handlePostUpdated}
                  onPostDeleted={handlePostDeleted}
                />
              </div>
            ))}

            {hasMore && (
              <div className='feed-load-more'>
                <button
                  type='button'
                  className='feed-load-more__btn'
                  onClick={handleLoadMore}
                  disabled={loadingMore}
                >
                  {loadingMore ? 'Cargando...' : 'Cargar más publicaciones'}
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      <FeedSuggestionsSidebar />
    </div>
  )
}
