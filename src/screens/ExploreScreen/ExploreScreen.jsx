import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Flame, Search, Sparkles, UserCheck, UserPlus, Users } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { followUser, getUsers, unfollowUser } from '../../services/userService'
import { getForYouPosts, getTrendingPosts } from '../../services/exploreService'
import {
  getCommunities,
  getMyCommunities,
  joinCommunity,
  leaveCommunity
} from '../../services/communityService'
import { fetchWithCache, getCachedData, invalidateCache } from '../../utils/memoryCache'
import PostCard from '../../Components/Post/PostCard'
import Avatar from '../../Components/UI/Avatar'
import Alert from '../../Components/Alert/Alert'
import './ExploreScreen.css'

const TABS = [
  { id: 'for_you', label: 'Para vos' },
  { id: 'trending', label: 'Tendencias' },
  { id: 'people', label: 'Personas' },
  { id: 'communities', label: 'Comunidades' }
]

const PEOPLE_PAGE_LIMIT = 15
const TRENDING_PAGE_LIMIT = 15
const FOR_YOU_PEOPLE_LIMIT = 4
const FOR_YOU_COMMUNITIES_LIMIT = 3
const FOR_YOU_POSTS_LIMIT = 15

const SWIPE_MIN_X = 60
const SWIPE_MAX_Y = 80
const SWIPE_EDGE_MARGIN = 24
const SWIPE_MAX_DURATION_MS = 600

function mergeUniqueById(existing, incoming) {
  const seen = new Set(existing.map((item) => String(item._id)))
  const merged = [...existing]
  for (const item of incoming) {
    const id = String(item._id)
    if (!seen.has(id)) {
      seen.add(id)
      merged.push(item)
    }
  }
  return merged
}

export default function ExploreScreen() {
  const { user: currentUser } = useAuth()
  const currentUserId = currentUser?._id || null
  const [searchParams] = useSearchParams()
  const initialQuery = (searchParams.get('q') || '').trim()

  const [activeTab, setActiveTab] = useState(() => (initialQuery ? 'people' : 'for_you'))

  // Estado de "Para vos"
  const [forYouPeople, setForYouPeople] = useState([])
  const [forYouCommunities, setForYouCommunities] = useState([])
  const [forYouPosts, setForYouPosts] = useState([])
  const [forYouPostsPage, setForYouPostsPage] = useState(1)
  const [forYouPostsHasMore, setForYouPostsHasMore] = useState(false)
  const [forYouPostsLoadingMore, setForYouPostsLoadingMore] = useState(false)
  const [forYouLoading, setForYouLoading] = useState(true)
  const [forYouError, setForYouError] = useState(null)
  const forYouLoadedRef = useRef(false)

  // Estado de "Tendencias"
  const [trendingPosts, setTrendingPosts] = useState([])
  const [trendingPage, setTrendingPage] = useState(1)
  const [trendingHasMore, setTrendingHasMore] = useState(false)
  const [trendingLoading, setTrendingLoading] = useState(false)
  const [trendingLoadingMore, setTrendingLoadingMore] = useState(false)
  const [trendingError, setTrendingError] = useState(null)
  const trendingLoadedRef = useRef(false)

  // Estado de "Personas"
  const [people, setPeople] = useState([])
  const [peoplePage, setPeoplePage] = useState(1)
  const [peopleHasMore, setPeopleHasMore] = useState(false)
  const [peopleQuery, setPeopleQuery] = useState(() => initialQuery)
  const [debouncedPeopleQuery, setDebouncedPeopleQuery] = useState(() => initialQuery)
  const [peopleLoading, setPeopleLoading] = useState(false)
  const [peopleLoadingMore, setPeopleLoadingMore] = useState(false)
  const [peopleError, setPeopleError] = useState(null)
  const peopleLoadedQueryRef = useRef(null)
  const latestPeopleQueryRef = useRef('')
  const peopleRequestIdRef = useRef(0)

  // Estado de "Comunidades"
  const [communities, setCommunities] = useState([])
  const [myCommunityIds, setMyCommunityIds] = useState(() => new Set())
  const [communitiesQuery, setCommunitiesQuery] = useState('')
  const [communitiesLoading, setCommunitiesLoading] = useState(false)
  const [communitiesError, setCommunitiesError] = useState(null)
  const communitiesLoadedRef = useRef(false)

  // Acciones en curso (seguir / unirse / abandonar)
  const [busyFollowIds, setBusyFollowIds] = useState(() => new Set())
  const [busyJoinIds, setBusyJoinIds] = useState(() => new Set())
  const [confirmLeaveCommunityId, setConfirmLeaveCommunityId] = useState(null)
  const [retryTick, setRetryTick] = useState({
    for_you: 0,
    trending: 0,
    people: 0,
    communities: 0
  })
  const swipeStartRef = useRef(null)

  function handleRetryTab(tabId) {
    if (tabId === 'for_you') forYouLoadedRef.current = false
    if (tabId === 'trending') trendingLoadedRef.current = false
    if (tabId === 'people') peopleLoadedQueryRef.current = null
    if (tabId === 'communities') communitiesLoadedRef.current = false
    setRetryTick((prev) => ({ ...prev, [tabId]: prev[tabId] + 1 }))
  }

  function handleSwipeTouchStart(event) {
    if (typeof window === 'undefined' || !window.matchMedia('(max-width: 767px)').matches) {
      swipeStartRef.current = null
      return
    }
    if (event.touches.length !== 1) {
      swipeStartRef.current = null
      return
    }
    if (event.target?.closest?.('input, textarea, select')) {
      swipeStartRef.current = null
      return
    }
    const touch = event.touches[0]
    if (
      touch.clientX < SWIPE_EDGE_MARGIN ||
      touch.clientX > window.innerWidth - SWIPE_EDGE_MARGIN
    ) {
      swipeStartRef.current = null
      return
    }
    swipeStartRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      time: Date.now()
    }
  }

  function handleSwipeTouchEnd(event) {
    const start = swipeStartRef.current
    swipeStartRef.current = null
    if (!start || event.changedTouches.length !== 1) return

    const elapsed = Date.now() - start.time
    if (elapsed > SWIPE_MAX_DURATION_MS) return

    const touch = event.changedTouches[0]
    const dx = touch.clientX - start.x
    const dy = touch.clientY - start.y

    if (
      Math.abs(dx) < SWIPE_MIN_X ||
      Math.abs(dy) > SWIPE_MAX_Y ||
      Math.abs(dx) <= Math.abs(dy) * 1.5
    ) {
      return
    }

    const currentIndex = TABS.findIndex((t) => t.id === activeTab)
    if (currentIndex === -1) return

    if (dx < 0 && currentIndex < TABS.length - 1) {
      setActiveTab(TABS[currentIndex + 1].id)
    } else if (dx > 0 && currentIndex > 0) {
      setActiveTab(TABS[currentIndex - 1].id)
    }
  }

  function handleSwipeTouchCancel() {
    swipeStartRef.current = null
  }

  // Debounce de busqueda en Personas
  useEffect(() => {
    const timer = setTimeout(() => {
      const next = peopleQuery.trim()
      latestPeopleQueryRef.current = next
      setDebouncedPeopleQuery(next)
    }, 300)
    return () => clearTimeout(timer)
  }, [peopleQuery])

  // Carga inicial de "Para vos"
  useEffect(() => {
    if (activeTab !== 'for_you' || forYouLoadedRef.current) return
    let isMounted = true
    const force = retryTick.for_you > 0
    const usersKey = `explore:for-you:users:${currentUserId || 'anon'}`
    const postsKey = 'explore:for-you:posts'

    const cachedUsers = !force ? getCachedData(usersKey)?.data : null
    const cachedAllComms = !force ? getCachedData('communities:all')?.data : null
    const cachedMyComms = !force ? getCachedData('communities:me')?.data : null
    const cachedPosts = !force ? getCachedData(postsKey)?.data : null
    const hasAllCached = Boolean(cachedUsers && cachedAllComms && cachedMyComms && cachedPosts)

    if (hasAllCached) {
      const mySet = new Set(cachedMyComms.map((c) => String(c._id)))
      const suggestedComms = cachedAllComms
        .filter((c) => !mySet.has(String(c._id)))
        .slice(0, FOR_YOU_COMMUNITIES_LIMIT)
      Promise.resolve().then(() => {
        if (!isMounted) return
        setForYouPeople(cachedUsers)
        setForYouCommunities(suggestedComms)
        setForYouPosts(cachedPosts.posts)
        setForYouPostsPage(1)
        setForYouPostsHasMore(cachedPosts.hasMore)
        setCommunities(cachedAllComms)
        setMyCommunityIds(mySet)
      })
      communitiesLoadedRef.current = true
    }

    async function loadForYou() {
      try {
        if (!hasAllCached) {
          setForYouLoading(true)
        }
        setForYouError(null)
        const [fallbackUsers, allComms, myComms, forYouPostsPayload] = await Promise.all([
          fetchWithCache(
            usersKey,
            async () => {
              const usersRes = await getUsers({ page: 1, limit: 10 })
              const rawUsers = (usersRes.data?.users ?? []).filter(
                (u) => String(u._id) !== String(currentUserId)
              )
              const suggestedUsers = rawUsers
                .filter((u) => !u.is_following)
                .slice(0, FOR_YOU_PEOPLE_LIMIT)
              return suggestedUsers.length > 0
                ? suggestedUsers
                : rawUsers.slice(0, FOR_YOU_PEOPLE_LIMIT)
            },
            { force }
          ),
          fetchWithCache(
            'communities:all',
            async () => {
              const res = await getCommunities()
              return res.data?.communities ?? []
            },
            { force }
          ),
          fetchWithCache(
            'communities:me',
            async () => {
              const res = await getMyCommunities()
              return res.data?.communities ?? []
            },
            { force }
          ),
          fetchWithCache(
            postsKey,
            async () => {
              const res = await getForYouPosts({ page: 1, limit: FOR_YOU_POSTS_LIMIT })
              return {
                posts: res.data?.posts ?? [],
                hasMore: Boolean(res.data?.pagination?.has_more)
              }
            },
            { force }
          )
        ])

        if (!isMounted) return

        const mySet = new Set(myComms.map((c) => String(c._id)))
        const suggestedComms = allComms
          .filter((c) => !mySet.has(String(c._id)))
          .slice(0, FOR_YOU_COMMUNITIES_LIMIT)

        setForYouPeople(fallbackUsers)
        setForYouCommunities(suggestedComms)
        setForYouPosts(forYouPostsPayload.posts)
        setForYouPostsPage(1)
        setForYouPostsHasMore(forYouPostsPayload.hasMore)

        // Aprovechamos los datos de comunidades ya descargados
        setCommunities(allComms)
        setMyCommunityIds(mySet)
        communitiesLoadedRef.current = true
        forYouLoadedRef.current = true
      } catch (err) {
        if (isMounted && !hasAllCached) {
          setForYouError(err.message || 'No se pudo cargar la sección Para vos.')
        }
      } finally {
        if (isMounted) setForYouLoading(false)
      }
    }

    loadForYou()
    return () => {
      isMounted = false
    }
  }, [activeTab, currentUserId, retryTick.for_you])

  // Carga de "Tendencias"
  useEffect(() => {
    if (activeTab !== 'trending' || trendingLoadedRef.current) return
    let isMounted = true
    const force = retryTick.trending > 0
    const cachedTrending = !force ? getCachedData('explore:trending')?.data : null

    if (cachedTrending) {
      Promise.resolve().then(() => {
        if (!isMounted) return
        setTrendingPosts(cachedTrending.posts)
        setTrendingPage(1)
        setTrendingHasMore(cachedTrending.hasMore)
      })
    }

    async function loadTrending() {
      try {
        if (!cachedTrending) {
          setTrendingLoading(true)
        }
        setTrendingError(null)
        const payload = await fetchWithCache(
          'explore:trending',
          async () => {
            const res = await getTrendingPosts({ page: 1, limit: TRENDING_PAGE_LIMIT })
            return {
              posts: res.data?.posts ?? [],
              hasMore: Boolean(res.data?.pagination?.has_more)
            }
          },
          { force }
        )
        if (!isMounted) return

        setTrendingPosts(payload.posts)
        setTrendingPage(1)
        setTrendingHasMore(payload.hasMore)
        trendingLoadedRef.current = true
      } catch (err) {
        if (isMounted && !cachedTrending) {
          setTrendingError(err.message || 'No se pudieron cargar las tendencias.')
        }
      } finally {
        if (isMounted) setTrendingLoading(false)
      }
    }

    loadTrending()
    return () => {
      isMounted = false
    }
  }, [activeTab, retryTick.trending])

  // Carga de "Personas" (paginada y con busqueda en backend)
  useEffect(() => {
    if (activeTab !== 'people') return
    if (peopleLoadedQueryRef.current === debouncedPeopleQuery) return
    let isMounted = true
    const reqId = ++peopleRequestIdRef.current
    const requestQuery = debouncedPeopleQuery
    const isDefaultQuery = requestQuery === ''
    const force = retryTick.people > 0
    const defaultPeopleKey = `explore:people:default:${currentUserId || 'anon'}`
    const cachedPeople = isDefaultQuery && !force ? getCachedData(defaultPeopleKey)?.data : null

    if (cachedPeople) {
      Promise.resolve().then(() => {
        if (!isMounted) return
        setPeople(cachedPeople.people)
        setPeoplePage(1)
        setPeopleHasMore(cachedPeople.hasMore)
      })
    }

    async function loadPeople() {
      try {
        if (!cachedPeople) {
          setPeopleLoading(true)
        }
        setPeopleError(null)
        const payload = isDefaultQuery
          ? await fetchWithCache(
              defaultPeopleKey,
              async () => {
                const res = await getUsers({
                  page: 1,
                  limit: PEOPLE_PAGE_LIMIT,
                  q: ''
                })
                const list = (res.data?.users ?? []).filter(
                  (u) => String(u._id) !== String(currentUserId)
                )
                return {
                  people: list,
                  hasMore: Boolean(res.data?.pagination?.has_more)
                }
              },
              { force }
            )
          : await (async () => {
              const res = await getUsers({
                page: 1,
                limit: PEOPLE_PAGE_LIMIT,
                q: requestQuery
              })
              const list = (res.data?.users ?? []).filter(
                (u) => String(u._id) !== String(currentUserId)
              )
              return {
                people: list,
                hasMore: Boolean(res.data?.pagination?.has_more)
              }
            })()

        if (!isMounted || peopleRequestIdRef.current !== reqId) return

        setPeople(payload.people)
        setPeoplePage(1)
        setPeopleHasMore(payload.hasMore)
        peopleLoadedQueryRef.current = requestQuery
      } catch (err) {
        if (isMounted && peopleRequestIdRef.current === reqId && !cachedPeople) {
          setPeopleError(err.message || 'No se pudieron cargar las personas.')
        }
      } finally {
        if (isMounted && peopleRequestIdRef.current === reqId) {
          setPeopleLoading(false)
        }
      }
    }

    loadPeople()
    return () => {
      isMounted = false
    }
  }, [activeTab, debouncedPeopleQuery, currentUserId, retryTick.people])

  // Carga de "Comunidades" si aun no se cargo
  useEffect(() => {
    if (activeTab !== 'communities' || communitiesLoadedRef.current) return
    let isMounted = true
    const force = retryTick.communities > 0
    const cachedAll = !force ? getCachedData('communities:all')?.data : null
    const cachedMe = !force ? getCachedData('communities:me')?.data : null
    const hasCached = Boolean(cachedAll && cachedMe)

    if (hasCached) {
      Promise.resolve().then(() => {
        if (!isMounted) return
        setCommunities(cachedAll)
        setMyCommunityIds(new Set(cachedMe.map((c) => String(c._id))))
      })
    }

    async function loadCommunities() {
      try {
        if (!hasCached) {
          setCommunitiesLoading(true)
        }
        setCommunitiesError(null)
        const [allComms, myComms] = await Promise.all([
          fetchWithCache(
            'communities:all',
            async () => {
              const res = await getCommunities()
              return res.data?.communities ?? []
            },
            { force }
          ),
          fetchWithCache(
            'communities:me',
            async () => {
              const res = await getMyCommunities()
              return res.data?.communities ?? []
            },
            { force }
          )
        ])
        if (!isMounted) return

        setCommunities(allComms)
        setMyCommunityIds(new Set(myComms.map((c) => String(c._id))))
        communitiesLoadedRef.current = true
      } catch (err) {
        if (isMounted && !hasCached) {
          setCommunitiesError(err.message || 'No se pudieron cargar las comunidades.')
        }
      } finally {
        if (isMounted) setCommunitiesLoading(false)
      }
    }

    loadCommunities()
    return () => {
      isMounted = false
    }
  }, [activeTab, retryTick.communities])

  async function handleLoadMoreTrending() {
    if (trendingLoadingMore || !trendingHasMore) return
    const nextPage = trendingPage + 1
    try {
      setTrendingLoadingMore(true)
      const res = await getTrendingPosts({ page: nextPage, limit: TRENDING_PAGE_LIMIT })
      const incoming = res.data?.posts ?? []
      setTrendingPosts((prev) => mergeUniqueById(prev, incoming))
      setTrendingPage(nextPage)
      setTrendingHasMore(Boolean(res.data?.pagination?.has_more))
    } catch (err) {
      setTrendingError(err.message || 'No se pudieron cargar más tendencias.')
    } finally {
      setTrendingLoadingMore(false)
    }
  }

  async function handleLoadMorePeople() {
    if (peopleLoadingMore || !peopleHasMore) return
    const nextPage = peoplePage + 1
    const requestQuery = debouncedPeopleQuery
    const reqId = ++peopleRequestIdRef.current
    try {
      setPeopleLoadingMore(true)
      const res = await getUsers({
        page: nextPage,
        limit: PEOPLE_PAGE_LIMIT,
        q: requestQuery
      })
      if (
        peopleRequestIdRef.current !== reqId ||
        latestPeopleQueryRef.current !== requestQuery
      ) {
        return
      }
      const incoming = (res.data?.users ?? []).filter(
        (u) => String(u._id) !== String(currentUserId)
      )
      setPeople((prev) => mergeUniqueById(prev, incoming))
      setPeoplePage(nextPage)
      setPeopleHasMore(Boolean(res.data?.pagination?.has_more))
    } catch (err) {
      if (
        peopleRequestIdRef.current === reqId &&
        latestPeopleQueryRef.current === requestQuery
      ) {
        setPeopleError(err.message || 'No se pudieron cargar más personas.')
      }
    } finally {
      if (peopleRequestIdRef.current === reqId) {
        setPeopleLoadingMore(false)
      }
    }
  }

  async function handleToggleFollow(person) {
    const id = String(person._id)
    if (busyFollowIds.has(id)) return

    const nextFollowing = !person.is_following
    setBusyFollowIds((prev) => new Set(prev).add(id))

    try {
      if (nextFollowing) {
        await followUser(id)
      } else {
        await unfollowUser(id)
      }

      const updateList = (list) =>
        list.map((u) => (String(u._id) === id ? { ...u, is_following: nextFollowing } : u))

      setPeople(updateList)
      setForYouPeople(updateList)
      invalidateCache(`profile:follows:${id}:`)
      invalidateCache('explore:for-you:users:')
      invalidateCache('explore:people:')
      if (currentUserId) {
        invalidateCache(`profile:follows:${currentUserId}:`)
        invalidateCache(`suggestions:following:${currentUserId}`)
      }
      if (nextFollowing) {
        setForYouPosts((prev) =>
          prev.filter((p) => String(p.fk_id_usuario?._id || p.fk_id_usuario) !== id)
        )
      } else {
        getForYouPosts({ page: 1, limit: FOR_YOU_POSTS_LIMIT })
          .then((res) => {
            setForYouPosts(res.data?.posts ?? [])
            setForYouPostsPage(1)
            setForYouPostsHasMore(Boolean(res.data?.pagination?.has_more))
          })
          .catch(() => {
            // Silencioso
          })
      }
    } catch {
      // Mantiene estado anterior si falla
    } finally {
      setBusyFollowIds((prev) => {
        const next = new Set(prev)
        next.delete(id)
        return next
      })
    }
  }

  async function handleLoadMoreForYouPosts() {
    if (forYouPostsLoadingMore || !forYouPostsHasMore) return
    const nextPage = forYouPostsPage + 1
    try {
      setForYouPostsLoadingMore(true)
      const res = await getForYouPosts({ page: nextPage, limit: FOR_YOU_POSTS_LIMIT })
      const incoming = res.data?.posts ?? []
      setForYouPosts((prev) => mergeUniqueById(prev, incoming))
      setForYouPostsPage(nextPage)
      setForYouPostsHasMore(Boolean(res.data?.pagination?.has_more))
    } catch (err) {
      setForYouError(err.message || 'No se pudieron cargar más publicaciones.')
    } finally {
      setForYouPostsLoadingMore(false)
    }
  }

  async function handleJoinCommunity(communityId) {
    const id = String(communityId)
    if (busyJoinIds.has(id) || myCommunityIds.has(id)) return

    setBusyJoinIds((prev) => new Set(prev).add(id))
    try {
      await joinCommunity(id)
      const nextMySet = new Set(myCommunityIds)
      nextMySet.add(id)
      setMyCommunityIds(nextMySet)
      const nextCommunities = communities.map((c) =>
        String(c._id) === id && typeof c.members_count === 'number'
          ? { ...c, members_count: c.members_count + 1 }
          : c
      )
      setCommunities(nextCommunities)
      setForYouCommunities(
        nextCommunities
          .filter((c) => !nextMySet.has(String(c._id)))
          .slice(0, FOR_YOU_COMMUNITIES_LIMIT)
      )
      invalidateCache('communities:me')
      invalidateCache('feed:posts')
    } catch (err) {
      setCommunitiesError(err.message || 'No se pudo unir a la comunidad.')
    } finally {
      setBusyJoinIds((prev) => {
        const next = new Set(prev)
        next.delete(id)
        return next
      })
    }
  }

  async function handleLeaveCommunity(communityId) {
    const id = String(communityId)
    if (busyJoinIds.has(id) || !myCommunityIds.has(id)) return

    setBusyJoinIds((prev) => new Set(prev).add(id))
    setCommunitiesError(null)
    try {
      await leaveCommunity(id)
      const nextMySet = new Set(myCommunityIds)
      nextMySet.delete(id)
      setMyCommunityIds(nextMySet)
      setConfirmLeaveCommunityId(null)
      const nextCommunities = communities.map((c) =>
        String(c._id) === id && typeof c.members_count === 'number'
          ? { ...c, members_count: Math.max(0, c.members_count - 1) }
          : c
      )
      setCommunities(nextCommunities)
      setForYouCommunities(
        nextCommunities
          .filter((c) => !nextMySet.has(String(c._id)))
          .slice(0, FOR_YOU_COMMUNITIES_LIMIT)
      )
      invalidateCache('communities:me')
      invalidateCache('feed:posts')
    } catch (err) {
      setCommunitiesError(err.message || 'No se pudo abandonar la comunidad.')
    } finally {
      setBusyJoinIds((prev) => {
        const next = new Set(prev)
        next.delete(id)
        return next
      })
    }
  }

  const handlePostUpdated = useCallback((updatedPost) => {
    const updater = (prev) =>
      prev.map((item) => (item._id === updatedPost._id ? { ...item, ...updatedPost } : item))
    setForYouPosts(updater)
    setTrendingPosts(updater)
  }, [])

  const handlePostDeleted = useCallback((deletedPostId) => {
    const filterer = (prev) => prev.filter((item) => item._id !== deletedPostId)
    setForYouPosts(filterer)
    setTrendingPosts(filterer)
  }, [])

  const filteredCommunities = useMemo(() => {
    const q = communitiesQuery.trim().toLowerCase()
    if (!q) return communities
    return communities.filter(
      (c) =>
        (c.nombre || '').toLowerCase().includes(q) ||
        (c.descripcion || '').toLowerCase().includes(q)
    )
  }, [communities, communitiesQuery])

  function renderPersonCard(person) {
    const id = String(person._id)
    const isBusy = busyFollowIds.has(id)
    const isFollowing = Boolean(person.is_following)

    return (
      <li key={id} className='explore-person-card'>
        <Link to={`/users/${id}`} className='explore-person-card__main'>
          <Avatar name={person.nombre} avatarUrl={person.avatar_url} size='sm' />
          <div className='explore-person-card__info'>
            <span className='explore-person-card__name'>{person.nombre}</span>
            {person.username && (
              <span className='explore-person-card__username'>@{person.username}</span>
            )}
            {person.bio && <p className='explore-person-card__bio'>{person.bio}</p>}
          </div>
        </Link>
        <button
          type='button'
          className={`explore-action-btn${isFollowing ? ' explore-action-btn--active' : ''}`}
          disabled={isBusy}
          onClick={() => handleToggleFollow(person)}
        >
          {isFollowing ? <UserCheck size={14} /> : <UserPlus size={14} />}
          <span>{isBusy ? '...' : isFollowing ? 'Siguiendo' : 'Seguir'}</span>
        </button>
      </li>
    )
  }

  function renderCommunityCard(community) {
    const id = String(community._id)
    const isMember = myCommunityIds.has(id)
    const isOwner = Boolean(
      currentUserId &&
        String(community.fk_id_creador?._id || community.fk_id_creador || '') ===
          String(currentUserId)
    )
    const isBusy = busyJoinIds.has(id)
    const isConfirmingLeave = confirmLeaveCommunityId === id

    return (
      <li key={id} className='explore-community-card'>
        <Link to={`/communities/${id}`} className='explore-community-card__main'>
          {community.imagen_url ? (
            <img
              src={community.imagen_url}
              alt={community.nombre}
              className='explore-community-card__img'
              width={38}
              height={38}
              loading='lazy'
              decoding='async'
            />
          ) : (
            <span className='explore-community-card__icon' aria-hidden='true'>
              <Users size={18} />
            </span>
          )}
          <div className='explore-community-card__info'>
            <span className='explore-community-card__name'>{community.nombre}</span>
            {typeof community.members_count === 'number' &&
              Number.isFinite(community.members_count) && (
                <span className='explore-community-card__members'>
                  {community.members_count}{' '}
                  {community.members_count === 1 ? 'integrante' : 'integrantes'}
                </span>
              )}
            {community.descripcion && (
              <p className='explore-community-card__desc'>{community.descripcion}</p>
            )}
          </div>
        </Link>
        {isOwner ? (
          <button
            type='button'
            className='explore-action-btn explore-action-btn--active'
            disabled
            title='Sos propietario de esta comunidad'
          >
            <span>Propietario</span>
          </button>
        ) : isConfirmingLeave ? (
          <div className='explore-leave-confirm'>
            <button
              type='button'
              className='explore-action-btn explore-action-btn--active'
              disabled={isBusy}
              onClick={() => setConfirmLeaveCommunityId(null)}
            >
              Cancelar
            </button>
            <button
              type='button'
              className='explore-action-btn explore-action-btn--danger'
              disabled={isBusy}
              onClick={() => handleLeaveCommunity(id)}
            >
              {isBusy ? '...' : 'Salir'}
            </button>
          </div>
        ) : (
          <button
            type='button'
            className={`explore-action-btn${isMember ? ' explore-action-btn--active' : ''}`}
            disabled={isBusy}
            title={isMember ? 'Abandonar comunidad' : 'Unirse a la comunidad'}
            onClick={() => {
              if (isMember) {
                setConfirmLeaveCommunityId(id)
              } else {
                handleJoinCommunity(id)
              }
            }}
          >
            <span>{isBusy ? '...' : isMember ? 'Miembro' : 'Unirse'}</span>
          </button>
        )}
      </li>
    )
  }

  return (
    <section
      className='loop-page explore-page'
      onTouchStart={handleSwipeTouchStart}
      onTouchEnd={handleSwipeTouchEnd}
      onTouchCancel={handleSwipeTouchCancel}
    >
      <header className='loop-page__header'>
        <h1 className='loop-page__title'>Explorar</h1>
        <p className='loop-page__subtitle'>
          Descubrí personas, tendencias y comunidades en LOOP
        </p>
      </header>

      <nav className='explore-tabs' role='tablist' aria-label='Categorías de Explorar'>
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type='button'
              role='tab'
              aria-selected={isActive}
              className={`explore-tab${isActive ? ' explore-tab--active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          )
        })}
      </nav>

      {/* PESTAÑA: PARA VOS */}
      {activeTab === 'for_you' && (
        <div className='explore-panel' role='tabpanel'>
          {forYouLoading && (
            <div className='loop-empty'>
              <p className='loop-empty__text'>Cargando recomendaciones...</p>
            </div>
          )}

          {!forYouLoading && forYouError && (
            <div className='explore-error-box'>
              <Alert variant='error'>{forYouError}</Alert>
              <button
                type='button'
                className='explore-retry-btn'
                onClick={() => handleRetryTab('for_you')}
              >
                Reintentar
              </button>
            </div>
          )}

          {!forYouLoading && !forYouError && (
            <>
              {forYouPeople.length === 0 &&
              forYouCommunities.length === 0 &&
              forYouPosts.length === 0 ? (
                <div className='loop-empty'>
                  <span className='loop-empty__icon' aria-hidden='true'>
                    <Sparkles size={22} />
                  </span>
                  <h2 className='loop-empty__title'>Todavía no hay contenido para descubrir</h2>
                  <p className='loop-empty__text'>
                    Cuando haya más personas, comunidades y publicaciones aparecerán acá.
                  </p>
                </div>
              ) : (
                <>
                  {forYouPeople.length > 0 && (
                    <section className='explore-section'>
                      <div className='explore-section__header'>
                        <h2 className='explore-section__title'>Personas que podrías seguir</h2>
                        <button
                          type='button'
                          className='explore-section__more'
                          onClick={() => setActiveTab('people')}
                        >
                          Ver más
                        </button>
                      </div>
                      <ul className='explore-list'>{forYouPeople.map(renderPersonCard)}</ul>
                    </section>
                  )}

                  {forYouCommunities.length > 0 && (
                    <section className='explore-section'>
                      <div className='explore-section__header'>
                        <h2 className='explore-section__title'>
                          Comunidades que podrían interesarte
                        </h2>
                        <button
                          type='button'
                          className='explore-section__more'
                          onClick={() => setActiveTab('communities')}
                        >
                          Ver más
                        </button>
                      </div>
                      <ul className='explore-list'>
                        {forYouCommunities.map(renderCommunityCard)}
                      </ul>
                    </section>
                  )}

                  {forYouPosts.length > 0 && (
                    <section className='explore-section'>
                      <div className='explore-section__header'>
                        <h2 className='explore-section__title'>Publicaciones destacadas</h2>
                        <button
                          type='button'
                          className='explore-section__more'
                          onClick={() => setActiveTab('trending')}
                        >
                          Ver más
                        </button>
                      </div>
                      <div className='explore-posts'>
                        {forYouPosts.map((post, idx) => (
                          <PostCard
                            key={post._id}
                            post={post}
                            viewerPosts={forYouPosts}
                            viewerIndex={idx}
                            onPostUpdated={handlePostUpdated}
                            onPostDeleted={handlePostDeleted}
                          />
                        ))}
                      </div>
                      {forYouPostsHasMore && (
                        <button
                          type='button'
                          className='explore-load-more'
                          onClick={handleLoadMoreForYouPosts}
                          disabled={forYouPostsLoadingMore}
                        >
                          {forYouPostsLoadingMore ? 'Cargando...' : 'Cargar más publicaciones'}
                        </button>
                      )}
                    </section>
                  )}
                </>
              )}
            </>
          )}
        </div>
      )}

      {/* PESTAÑA: TENDENCIAS */}
      {activeTab === 'trending' && (
        <div className='explore-panel' role='tabpanel'>
          {trendingLoading && (
            <div className='loop-empty'>
              <p className='loop-empty__text'>Cargando tendencias...</p>
            </div>
          )}

          {!trendingLoading && trendingError && (
            <div className='explore-error-box'>
              <Alert variant='error'>{trendingError}</Alert>
              <button
                type='button'
                className='explore-retry-btn'
                onClick={() => handleRetryTab('trending')}
              >
                Reintentar
              </button>
            </div>
          )}

          {!trendingLoading && !trendingError && trendingPosts.length === 0 && (
            <div className='loop-empty'>
              <span className='loop-empty__icon' aria-hidden='true'>
                <Flame size={22} />
              </span>
              <h2 className='loop-empty__title'>Sin tendencias recientes</h2>
              <p className='loop-empty__text'>
                Todavía no hay publicaciones con actividad en los últimos 7 días.
              </p>
            </div>
          )}

          {!trendingLoading && trendingPosts.length > 0 && (
            <>
              <div className='explore-posts'>
                {trendingPosts.map((post, idx) => (
                  <PostCard
                    key={post._id}
                    post={post}
                    viewerPosts={trendingPosts}
                    viewerIndex={idx}
                    onPostUpdated={handlePostUpdated}
                    onPostDeleted={handlePostDeleted}
                  />
                ))}
              </div>
              {trendingHasMore && (
                <button
                  type='button'
                  className='explore-load-more'
                  disabled={trendingLoadingMore}
                  onClick={handleLoadMoreTrending}
                >
                  {trendingLoadingMore ? 'Cargando...' : 'Cargar más'}
                </button>
              )}
            </>
          )}
        </div>
      )}

      {/* PESTAÑA: PERSONAS */}
      {activeTab === 'people' && (
        <div className='explore-panel' role='tabpanel'>
          <div className='explore-search'>
            <Search size={16} className='explore-search__icon' aria-hidden='true' />
            <input
              id='explore-people-search'
              name='explore_people_search'
              type='search'
              className='explore-search__input'
              placeholder='Buscar personas por nombre o @usuario...'
              value={peopleQuery}
              onChange={(e) => setPeopleQuery(e.target.value)}
              aria-label='Buscar personas'
            />
          </div>

          {peopleLoading && (
            <div className='loop-empty'>
              <p className='loop-empty__text'>Buscando personas...</p>
            </div>
          )}

          {!peopleLoading && peopleError && (
            <div className='explore-error-box'>
              <Alert variant='error'>{peopleError}</Alert>
              <button
                type='button'
                className='explore-retry-btn'
                onClick={() => handleRetryTab('people')}
              >
                Reintentar
              </button>
            </div>
          )}

          {!peopleLoading && !peopleError && people.length === 0 && (
            <div className='explore-empty'>
              <p className='explore-empty__text'>
                {debouncedPeopleQuery
                  ? 'No se encontraron personas para esta búsqueda.'
                  : 'No hay personas disponibles para mostrar.'}
              </p>
            </div>
          )}

          {!peopleLoading && people.length > 0 && (
            <>
              <ul className='explore-list'>{people.map(renderPersonCard)}</ul>
              {peopleHasMore && (
                <button
                  type='button'
                  className='explore-load-more'
                  disabled={peopleLoadingMore}
                  onClick={handleLoadMorePeople}
                >
                  {peopleLoadingMore ? 'Cargando...' : 'Cargar más'}
                </button>
              )}
            </>
          )}
        </div>
      )}

      {/* PESTAÑA: COMUNIDADES */}
      {activeTab === 'communities' && (
        <div className='explore-panel' role='tabpanel'>
          <div className='explore-search'>
            <Search size={16} className='explore-search__icon' aria-hidden='true' />
            <input
              id='explore-communities-search'
              name='explore_communities_search'
              type='search'
              className='explore-search__input'
              placeholder='Buscar comunidades...'
              value={communitiesQuery}
              onChange={(e) => setCommunitiesQuery(e.target.value)}
              aria-label='Buscar comunidades'
            />
          </div>

          {communitiesLoading && (
            <div className='loop-empty'>
              <p className='loop-empty__text'>Cargando comunidades...</p>
            </div>
          )}

          {!communitiesLoading && communitiesError && (
            <div className='explore-error-box'>
              <Alert variant='error'>{communitiesError}</Alert>
              <button
                type='button'
                className='explore-retry-btn'
                onClick={() => handleRetryTab('communities')}
              >
                Reintentar
              </button>
            </div>
          )}

          {!communitiesLoading && !communitiesError && filteredCommunities.length === 0 && (
            <div className='explore-empty'>
              <p className='explore-empty__text'>
                {communitiesQuery.trim()
                  ? 'No se encontraron comunidades para esta búsqueda.'
                  : 'Todavía no hay comunidades disponibles.'}
              </p>
            </div>
          )}

          {!communitiesLoading && filteredCommunities.length > 0 && (
            <ul className='explore-list'>{filteredCommunities.map(renderCommunityCard)}</ul>
          )}
        </div>
      )}
    </section>
  )
}
