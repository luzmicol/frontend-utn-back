import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { Flame, Search, Sparkles, UserCheck, UserPlus, Users, X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { followUser, getUsers, unfollowUser } from '../../services/userService'
import { getForYouPosts, getTrendingPosts } from '../../services/exploreService'
import { searchPosts } from '../../services/postService'
import {
  getCommunities,
  getMyCommunities,
  joinCommunity,
  leaveCommunity
} from '../../services/communityService'
import {
  CACHE_TTL,
  SHARED_CACHE_KEYS,
  fetchWithCache,
  getCachedData,
  invalidateCache,
  setCachedData
} from '../../utils/memoryCache'
import {
  getScreenSnapshot,
  saveScreenSnapshot
} from '../../utils/navigationContext'
import {
  DESKTOP_EXPLORE_TABS,
  EXPLORE_SEARCH_FILTERS,
  MOBILE_EXPLORE_TABS,
  buildExploreSearchParams,
  mapExploreTabForViewport,
  resolveExploreInitialState
} from '../../utils/navigationConfig'
import {
  SWIPE_BLOCKED_SELECTOR,
  evaluateHorizontalSwipe,
  hasScrollableHorizontalAncestor,
  resolveNextTabId
} from '../../utils/navigationGestures'
import { useSlidingIndicator } from '../../hooks/useSlidingIndicator'
import PostCard from '../../Components/Post/PostCard'
import Avatar from '../../Components/UI/Avatar'
import Alert from '../../Components/Alert/Alert'
import './ExploreScreen.css'

const PEOPLE_PAGE_LIMIT = 15
const TRENDING_PAGE_LIMIT = 15
const FOR_YOU_PEOPLE_LIMIT = 4
const FOR_YOU_COMMUNITIES_LIMIT = 3
const FOR_YOU_POSTS_LIMIT = 15
const ALL_PREVIEW_LIMIT = 4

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

function getIsMobileViewport() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false
  }
  return window.matchMedia('(max-width: 767px)').matches
}

export default function ExploreScreen() {
  const { user: currentUser } = useAuth()
  const currentUserId = currentUser?._id || null
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const [isMobile, setIsMobile] = useState(getIsMobileViewport)

  const initialSnapshot = getScreenSnapshot(location.key)
  const initialResolved = useMemo(
    () =>
      resolveExploreInitialState({
        snapshot: initialSnapshot,
        searchParams,
        isMobile: getIsMobileViewport()
      }),
    // Solo se evalua en el montaje inicial de esta entrada de historial
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  )
  const initialQuery = (searchParams.get('q') || '').trim()

  const [activeTab, setActiveTab] = useState(initialResolved.activeTab)
  const [searchFilter, setSearchFilter] = useState(initialResolved.searchFilter)
  const [unifiedSearchQuery, setUnifiedSearchQuery] = useState(initialResolved.searchQuery)
  const [debouncedUnifiedQuery, setDebouncedUnifiedQuery] = useState(
    initialResolved.searchQuery.trim()
  )
  const [visitedTabs, setVisitedTabs] = useState(() => new Set([initialResolved.activeTab]))
  const [panelTransition, setPanelTransition] = useState({ dir: 'none', tick: 0 })

  const tabsNavRef = useRef(null)
  const searchFiltersRef = useRef(null)
  const visibleTabs = isMobile ? MOBILE_EXPLORE_TABS : DESKTOP_EXPLORE_TABS
  const {
    registerItem: registerTabItem,
    indicatorStyle: tabsIndicatorStyle,
    isReady: isTabsIndicatorReady
  } = useSlidingIndicator({
    containerRef: tabsNavRef,
    activeKey: activeTab,
    itemCount: visibleTabs.length,
    insetX: 0,
    insetY: 0
  })
  const {
    registerItem: registerSearchFilterItem,
    indicatorStyle: searchFilterIndicatorStyle,
    isReady: isSearchFilterIndicatorReady
  } = useSlidingIndicator({
    containerRef: searchFiltersRef,
    activeKey: isMobile && activeTab === 'search' ? searchFilter : null,
    itemCount: EXPLORE_SEARCH_FILTERS.length,
    insetX: 0,
    insetY: 0
  })

  const unifiedSearchInputRef = useRef(null)
  const exploreSectionRef = useRef(null)
  const lastFocusTokenRef = useRef(null)

  const selectTab = useCallback(
    (nextTabId, { nextFilter = null } = {}) => {
      const targetTab =
        isMobile && ['posts', 'people', 'communities'].includes(nextTabId)
          ? 'search'
          : nextTabId
      const targetFilter =
        nextFilter ||
        (isMobile && ['posts', 'people', 'communities'].includes(nextTabId)
          ? nextTabId
          : null)

      if (targetFilter) {
        setSearchFilter(targetFilter)
      }

      setVisitedTabs((prev) => {
        if (prev.has(targetTab)) return prev
        const next = new Set(prev)
        next.add(targetTab)
        return next
      })

      setActiveTab((prevTab) => {
        if (prevTab === targetTab) return prevTab
        const prevIdx = visibleTabs.findIndex((t) => t.id === prevTab)
        const nextIdx = visibleTabs.findIndex((t) => t.id === targetTab)
        const dir =
          prevIdx !== -1 && nextIdx !== -1
            ? nextIdx > prevIdx
              ? 'forward'
              : 'backward'
            : 'none'
        setPanelTransition((prev) => ({ dir, tick: prev.tick + 1 }))
        return targetTab
      })
    },
    [isMobile, visibleTabs]
  )

  // Escuchar cambios de viewport (movil <-> escritorio) conservando pestana y filtro
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined
    const mediaQuery = window.matchMedia('(max-width: 767px)')
    const handleChange = (event) => {
      const nextIsMobile = event.matches
      setIsMobile(nextIsMobile)
      setActiveTab((prevTab) => {
        const mapped = mapExploreTabForViewport({
          activeTab: prevTab,
          searchFilter,
          toMobile: nextIsMobile
        })
        if (mapped.searchFilter !== searchFilter) {
          setSearchFilter(mapped.searchFilter)
        }
        setVisitedTabs((prev) => {
          if (prev.has(mapped.activeTab)) return prev
          const next = new Set(prev)
          next.add(mapped.activeTab)
          return next
        })
        return mapped.activeTab
      })
    }
    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleChange)
      return () => mediaQuery.removeEventListener('change', handleChange)
    }
    mediaQuery.addListener(handleChange)
    return () => mediaQuery.removeListener(handleChange)
  }, [searchFilter])

  // Acceso desde la lupa en movil: abrir Buscar y enfocar campo sin forzar si el navegador lo bloquea
  useEffect(() => {
    const focusToken = location.state?.focusSearch
    if (!focusToken || lastFocusTokenRef.current === focusToken) return
    lastFocusTokenRef.current = focusToken

    if (isMobile) {
      let innerRafId = null
      const outerRafId = requestAnimationFrame(() => {
        selectTab('search')
        innerRafId = requestAnimationFrame(() => {
          const input = unifiedSearchInputRef.current
          if (!input) return
          try {
            input.focus({ preventScroll: true })
          } catch {
            try {
              input.focus()
            } catch {
              // El navegador puede bloquear autofocus programatico; degradar silenciosamente
            }
          }
        })
      })
      return () => {
        cancelAnimationFrame(outerRafId)
        if (innerRafId !== null) cancelAnimationFrame(innerRafId)
      }
    }
    return undefined
  }, [location.state?.focusSearch, isMobile, selectTab])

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
  const initialPeopleQuery =
    initialSnapshot?.peopleQuery ??
    (initialResolved.activeTab === 'people' ? initialQuery : '')
  const [people, setPeople] = useState([])
  const [peoplePage, setPeoplePage] = useState(1)
  const [peopleHasMore, setPeopleHasMore] = useState(false)
  const [peopleQuery, setPeopleQuery] = useState(initialPeopleQuery)
  const [debouncedPeopleQuery, setDebouncedPeopleQuery] = useState(initialPeopleQuery.trim())
  const [peopleLoading, setPeopleLoading] = useState(false)
  const [peopleLoadingMore, setPeopleLoadingMore] = useState(false)
  const [peopleError, setPeopleError] = useState(null)
  const peopleLoadedQueryRef = useRef(null)
  const latestPeopleQueryRef = useRef(initialPeopleQuery.trim())
  const peopleRequestIdRef = useRef(0)

  // Estado de "Publicaciones" (busqueda real en backend)
  const initialPostsQuery =
    initialSnapshot?.postsSearchQuery ??
    (initialResolved.activeTab === 'posts' ? initialQuery : '')
  const [searchedPosts, setSearchedPosts] = useState([])
  const [postsSearchQuery, setPostsSearchQuery] = useState(initialPostsQuery)
  const [debouncedPostsQuery, setDebouncedPostsQuery] = useState(initialPostsQuery.trim())
  const [postsSearchPage, setPostsSearchPage] = useState(1)
  const [postsSearchHasMore, setPostsSearchHasMore] = useState(false)
  const [postsSearchLoading, setPostsSearchLoading] = useState(false)
  const [postsSearchLoadingMore, setPostsSearchLoadingMore] = useState(false)
  const [postsSearchError, setPostsSearchError] = useState(null)
  const postsLoadedQueryRef = useRef(null)
  const postsSearchReqIdRef = useRef(0)

  // Estado de "Comunidades" (busqueda real en backend)
  const initialCommunitiesQuery =
    initialSnapshot?.communitiesQuery ??
    (initialResolved.activeTab === 'communities' ? initialQuery : '')
  const [communities, setCommunities] = useState([])
  const [myCommunityIds, setMyCommunityIds] = useState(() => new Set())
  const [communitiesQuery, setCommunitiesQuery] = useState(initialCommunitiesQuery)
  const [debouncedCommunitiesQuery, setDebouncedCommunitiesQuery] = useState(
    initialCommunitiesQuery.trim()
  )
  const [communitiesPage, setCommunitiesPage] = useState(1)
  const [communitiesHasMore, setCommunitiesHasMore] = useState(false)
  const [communitiesLoading, setCommunitiesLoading] = useState(false)
  const [communitiesLoadingMore, setCommunitiesLoadingMore] = useState(false)
  const [communitiesError, setCommunitiesError] = useState(null)
  const communitiesLoadedQueryRef = useRef(null)
  const communitiesReqIdRef = useRef(0)

  // Queries y visibilidad efectivos compartidos entre escritorio y pestana Buscar movil
  const isMobileSearchMode = isMobile && activeTab === 'search'
  const effectivePeopleActive =
    (!isMobile && activeTab === 'people') ||
    (isMobileSearchMode && (searchFilter === 'people' || searchFilter === 'all'))
  const effectivePostsActive =
    (!isMobile && activeTab === 'posts') ||
    (isMobileSearchMode &&
      (searchFilter === 'posts' || (searchFilter === 'all' && Boolean(debouncedUnifiedQuery))))
  const effectiveCommunitiesActive =
    (!isMobile && activeTab === 'communities') ||
    (isMobileSearchMode && (searchFilter === 'communities' || searchFilter === 'all'))

  const effectivePeopleQuery = isMobileSearchMode ? debouncedUnifiedQuery : debouncedPeopleQuery
  const effectivePostsQuery = isMobileSearchMode ? debouncedUnifiedQuery : debouncedPostsQuery
  const effectiveCommunitiesQuery = isMobileSearchMode
    ? debouncedUnifiedQuery
    : debouncedCommunitiesQuery

  // Persistir snapshot de pantalla por location.key y reflejar tab/filter/q en URL con replace: true
  useEffect(() => {
    saveScreenSnapshot(location.key, {
      activeTab,
      searchFilter,
      searchQuery: unifiedSearchQuery,
      peopleQuery,
      postsSearchQuery,
      communitiesQuery
    })
  }, [
    location.key,
    activeTab,
    searchFilter,
    unifiedSearchQuery,
    peopleQuery,
    postsSearchQuery,
    communitiesQuery
  ])

  useEffect(() => {
    const activeQuery = isMobileSearchMode
      ? debouncedUnifiedQuery
      : activeTab === 'people'
        ? debouncedPeopleQuery
        : activeTab === 'posts'
          ? debouncedPostsQuery
          : activeTab === 'communities'
            ? debouncedCommunitiesQuery
            : ''

    const nextParams = buildExploreSearchParams({
      activeTab,
      searchFilter,
      query: activeQuery,
      isMobile
    })

    const currentUrlTab = searchParams.get('tab') || ''
    const currentUrlFilter = searchParams.get('filter') || ''
    const currentUrlQ = searchParams.get('q') || ''

    if (
      currentUrlTab === (nextParams.get('tab') || '') &&
      currentUrlFilter === (nextParams.get('filter') || '') &&
      currentUrlQ === (nextParams.get('q') || '')
    ) {
      return
    }

    setSearchParams(nextParams, { replace: true })
  }, [
    activeTab,
    searchFilter,
    isMobile,
    isMobileSearchMode,
    debouncedUnifiedQuery,
    debouncedPeopleQuery,
    debouncedPostsQuery,
    debouncedCommunitiesQuery,
    searchParams,
    setSearchParams
  ])

  // Acciones en curso (seguir / unirse / abandonar)
  const [busyFollowIds, setBusyFollowIds] = useState(() => new Set())
  const [busyJoinIds, setBusyJoinIds] = useState(() => new Set())
  const [confirmLeaveCommunityId, setConfirmLeaveCommunityId] = useState(null)
  const [retryTick, setRetryTick] = useState({
    for_you: 0,
    trending: 0,
    posts: 0,
    people: 0,
    communities: 0
  })
  const swipeStartRef = useRef(null)

  function handleRetryTab(tabId) {
    if (tabId === 'for_you') forYouLoadedRef.current = false
    if (tabId === 'trending') trendingLoadedRef.current = false
    if (tabId === 'posts') postsLoadedQueryRef.current = null
    if (tabId === 'people') peopleLoadedQueryRef.current = null
    if (tabId === 'communities') communitiesLoadedQueryRef.current = null
    setRetryTick((prev) => ({ ...prev, [tabId]: prev[tabId] + 1 }))
  }

  function handleSwipeTouchStart(event) {
    if (!isMobile) {
      swipeStartRef.current = null
      return
    }
    if (event.touches.length !== 1) {
      swipeStartRef.current = null
      return
    }
    const target = event.target
    const isInteractiveTarget = Boolean(target?.closest?.(SWIPE_BLOCKED_SELECTOR))
    const hasHorizontalScrollParent = hasScrollableHorizontalAncestor(
      target,
      exploreSectionRef.current
    )
    if (isInteractiveTarget || hasHorizontalScrollParent) {
      swipeStartRef.current = null
      return
    }
    const touch = event.touches[0]
    swipeStartRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      time: Date.now()
    }
  }

  function handleSwipeTouchEnd(event) {
    const start = swipeStartRef.current
    swipeStartRef.current = null
    if (!start || !isMobile || event.changedTouches.length !== 1) return

    const touch = event.changedTouches[0]
    const direction = evaluateHorizontalSwipe({
      startX: start.x,
      startY: start.y,
      endX: touch.clientX,
      endY: touch.clientY,
      elapsedMs: Date.now() - start.time,
      viewportWidth: typeof window !== 'undefined' ? window.innerWidth : 0
    })
    if (!direction) return

    const nextTabId = resolveNextTabId(visibleTabs, activeTab, direction)
    if (nextTabId) {
      selectTab(nextTabId)
    }
  }

  function handleSwipeTouchCancel() {
    swipeStartRef.current = null
  }

  function handleTabListKeyDown(event) {
    const currentIndex = visibleTabs.findIndex((t) => t.id === activeTab)
    if (currentIndex === -1) return
    let targetIndex = null
    if (event.key === 'ArrowRight') {
      targetIndex = (currentIndex + 1) % visibleTabs.length
    } else if (event.key === 'ArrowLeft') {
      targetIndex = (currentIndex - 1 + visibleTabs.length) % visibleTabs.length
    } else if (event.key === 'Home') {
      targetIndex = 0
    } else if (event.key === 'End') {
      targetIndex = visibleTabs.length - 1
    }
    if (targetIndex === null) return
    event.preventDefault()
    const nextTab = visibleTabs[targetIndex]
    selectTab(nextTab.id)
    const button = document.getElementById(`explore-tab-${nextTab.id}`)
    button?.focus?.()
  }

  // Debounce de busqueda unificada en movil
  useEffect(() => {
    const timer = setTimeout(() => {
      const next = unifiedSearchQuery.trim()
      setDebouncedUnifiedQuery(next)
      if (isMobileSearchMode) {
        latestPeopleQueryRef.current = next
      }
    }, 300)
    return () => clearTimeout(timer)
  }, [unifiedSearchQuery, isMobileSearchMode])

  // Debounce de busqueda en Personas (escritorio)
  useEffect(() => {
    const timer = setTimeout(() => {
      const next = peopleQuery.trim()
      if (!isMobileSearchMode) {
        latestPeopleQueryRef.current = next
      }
      setDebouncedPeopleQuery(next)
    }, 300)
    return () => clearTimeout(timer)
  }, [peopleQuery, isMobileSearchMode])

  // Debounce de busqueda en Publicaciones (escritorio)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedPostsQuery(postsSearchQuery.trim())
    }, 300)
    return () => clearTimeout(timer)
  }, [postsSearchQuery])

  // Debounce de busqueda en Comunidades (escritorio)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedCommunitiesQuery(communitiesQuery.trim())
    }, 300)
    return () => clearTimeout(timer)
  }, [communitiesQuery])

  // Carga inicial de "Para vos"
  useEffect(() => {
    if (activeTab !== 'for_you' || forYouLoadedRef.current) return
    let isMounted = true
    const force = retryTick.for_you > 0
    const usersKey = SHARED_CACHE_KEYS.PUBLIC_USERS_PAGE1
    const postsKey = 'explore:for-you:posts'

    const deriveSuggestedUsers = (rawList) => {
      const filtered = (rawList || []).filter(
        (u) => String(u._id) !== String(currentUserId)
      )
      const notFollowing = filtered
        .filter((u) => !u.is_following)
        .slice(0, FOR_YOU_PEOPLE_LIMIT)
      return notFollowing.length > 0
        ? notFollowing
        : filtered.slice(0, FOR_YOU_PEOPLE_LIMIT)
    }

    const cachedRawUsers = !force ? getCachedData(usersKey)?.data : null
    const cachedAllComms = !force ? getCachedData(SHARED_CACHE_KEYS.COMMUNITIES_ALL)?.data : null
    const cachedMyComms = !force ? getCachedData(SHARED_CACHE_KEYS.COMMUNITIES_ME)?.data : null
    const cachedPosts = !force ? getCachedData(postsKey)?.data : null
    const hasAllCached = Boolean(cachedRawUsers && cachedAllComms && cachedMyComms && cachedPosts)

    if (hasAllCached) {
      const mySet = new Set(cachedMyComms.map((c) => String(c._id)))
      const suggestedComms = cachedAllComms
        .filter((c) => !mySet.has(String(c._id)))
        .slice(0, FOR_YOU_COMMUNITIES_LIMIT)
      Promise.resolve().then(() => {
        if (!isMounted) return
        setForYouPeople(deriveSuggestedUsers(cachedRawUsers))
        setForYouCommunities(suggestedComms)
        setForYouPosts(cachedPosts.posts)
        setForYouPostsPage(1)
        setForYouPostsHasMore(cachedPosts.hasMore)
        setCommunities(cachedAllComms)
        setMyCommunityIds(mySet)
      })
      communitiesLoadedQueryRef.current = ''
    }

    async function loadForYou() {
      try {
        if (!hasAllCached) {
          setForYouLoading(true)
        }
        setForYouError(null)
        const [rawUsers, allComms, myComms, forYouPostsPayload] = await Promise.all([
          fetchWithCache(
            usersKey,
            async () => {
              const usersRes = await getUsers({ page: 1, limit: PEOPLE_PAGE_LIMIT })
              return usersRes.data?.users ?? []
            },
            { force, ttlMs: CACHE_TTL.SUGGESTIONS }
          ),
          fetchWithCache(
            SHARED_CACHE_KEYS.COMMUNITIES_ALL,
            async () => {
              const res = await getCommunities()
              return res.data?.communities ?? []
            },
            { force, ttlMs: CACHE_TTL.COMMUNITIES }
          ),
          fetchWithCache(
            SHARED_CACHE_KEYS.COMMUNITIES_ME,
            async () => {
              const res = await getMyCommunities()
              return res.data?.communities ?? []
            },
            { force, ttlMs: CACHE_TTL.COMMUNITIES }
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
            { force, ttlMs: CACHE_TTL.EXPLORE_POSTS }
          )
        ])

        if (!isMounted) return

        const mySet = new Set(myComms.map((c) => String(c._id)))
        const suggestedComms = allComms
          .filter((c) => !mySet.has(String(c._id)))
          .slice(0, FOR_YOU_COMMUNITIES_LIMIT)

        setForYouPeople(deriveSuggestedUsers(rawUsers))
        setForYouCommunities(suggestedComms)
        setForYouPosts(forYouPostsPayload.posts)
        setForYouPostsPage(forYouPostsPayload.page ?? 1)
        setForYouPostsHasMore(forYouPostsPayload.hasMore)

        // Aprovechamos los datos de comunidades ya descargados
        setCommunities(allComms)
        setMyCommunityIds(mySet)
        communitiesLoadedQueryRef.current = ''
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
          { force, ttlMs: CACHE_TTL.TRENDING }
        )
        if (!isMounted) return

        setTrendingPosts(payload.posts)
        setTrendingPage(payload.page ?? 1)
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
    if (!effectivePeopleActive) return
    if (peopleLoadedQueryRef.current === effectivePeopleQuery) return
    let isMounted = true
    const reqId = ++peopleRequestIdRef.current
    const requestQuery = effectivePeopleQuery
    const isDefaultQuery = requestQuery === ''
    const force = retryTick.people > 0
    const peopleCacheKey = isDefaultQuery
      ? `explore:people:default:${currentUserId || 'anon'}`
      : `explore:people:q:${requestQuery}:${currentUserId || 'anon'}`
    const cachedPeople = !force ? getCachedData(peopleCacheKey)?.data : null

    if (cachedPeople) {
      Promise.resolve().then(() => {
        if (!isMounted) return
        setPeople(cachedPeople.people)
        setPeoplePage(cachedPeople.page ?? 1)
        setPeopleHasMore(cachedPeople.hasMore)
      })
    }

    async function loadPeople() {
      try {
        if (!cachedPeople) {
          setPeopleLoading(true)
        }
        setPeopleError(null)
        const payload = await fetchWithCache(
          peopleCacheKey,
          async () => {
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
              page: 1,
              hasMore: Boolean(res.data?.pagination?.has_more)
            }
          },
          { force, ttlMs: CACHE_TTL.SUGGESTIONS }
        )

        if (!isMounted || peopleRequestIdRef.current !== reqId) return

        setPeople(payload.people)
        setPeoplePage(payload.page ?? 1)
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
  }, [effectivePeopleActive, effectivePeopleQuery, currentUserId, retryTick.people])

  // Busqueda real de "Publicaciones" en backend
  useEffect(() => {
    if (!effectivePostsActive) return
    const query = effectivePostsQuery
    const force = retryTick.posts > 0
    if (!force && postsLoadedQueryRef.current === query) return
    let isMounted = true
    const reqId = ++postsSearchReqIdRef.current
    const postsSearchKey = `explore:posts:q:${query}`
    const cachedSearch = query && !force ? getCachedData(postsSearchKey)?.data : null

    if (cachedSearch) {
      Promise.resolve().then(() => {
        if (!isMounted) return
        setSearchedPosts(cachedSearch.posts)
        setPostsSearchPage(cachedSearch.page ?? 1)
        setPostsSearchHasMore(cachedSearch.hasMore)
      })
    }

    async function runPostSearch() {
      if (!query) {
        setSearchedPosts([])
        setPostsSearchHasMore(false)
        setPostsSearchError(null)
        setPostsSearchLoading(false)
        postsLoadedQueryRef.current = ''
        return
      }
      try {
        if (!cachedSearch) {
          setPostsSearchLoading(true)
        }
        setPostsSearchError(null)
        const payload = await fetchWithCache(
          postsSearchKey,
          async () => {
            const res = await searchPosts({ q: query, page: 1, limit: 15 })
            return {
              posts: res.data?.posts ?? [],
              page: 1,
              hasMore: Boolean(res.data?.pagination?.has_more)
            }
          },
          { force, ttlMs: CACHE_TTL.EXPLORE_POSTS }
        )
        if (!isMounted || postsSearchReqIdRef.current !== reqId) return
        setSearchedPosts(payload.posts)
        setPostsSearchPage(payload.page ?? 1)
        setPostsSearchHasMore(payload.hasMore)
        postsLoadedQueryRef.current = query
      } catch (err) {
        if (isMounted && postsSearchReqIdRef.current === reqId && !cachedSearch) {
          setPostsSearchError(err?.message || 'No se pudieron buscar publicaciones.')
        }
      } finally {
        if (isMounted && postsSearchReqIdRef.current === reqId) {
          setPostsSearchLoading(false)
        }
      }
    }

    runPostSearch()
    return () => { isMounted = false }
  }, [effectivePostsActive, effectivePostsQuery, retryTick.posts])

  // Carga y busqueda real de "Comunidades" en backend
  useEffect(() => {
    if (!effectiveCommunitiesActive) return
    const query = effectiveCommunitiesQuery
    const force = retryTick.communities > 0
    if (!force && communitiesLoadedQueryRef.current === query) return
    let isMounted = true
    const reqId = ++communitiesReqIdRef.current
    const commsSearchKey = `explore:communities:q:${query}`
    const cachedComms = !force ? getCachedData(commsSearchKey)?.data : null

    if (cachedComms) {
      Promise.resolve().then(() => {
        if (!isMounted) return
        setCommunities(cachedComms.communities)
        setCommunitiesPage(cachedComms.page ?? 1)
        setCommunitiesHasMore(cachedComms.hasMore)
      })
    }

    async function loadCommunities() {
      try {
        if (!cachedComms) {
          setCommunitiesLoading(true)
        }
        setCommunitiesError(null)
        const [commsPayload, myComms] = await Promise.all([
          fetchWithCache(
            commsSearchKey,
            async () => {
              const res = await getCommunities({ q: query, page: 1, limit: 20 })
              return {
                communities: res.data?.communities ?? [],
                page: 1,
                hasMore: Boolean(res.data?.pagination?.has_more)
              }
            },
            { force, ttlMs: CACHE_TTL.COMMUNITIES }
          ),
          fetchWithCache(
            SHARED_CACHE_KEYS.COMMUNITIES_ME,
            async () => {
              const res = await getMyCommunities()
              return res.data?.communities ?? []
            },
            { force, ttlMs: CACHE_TTL.COMMUNITIES }
          )
        ])
        if (!isMounted || communitiesReqIdRef.current !== reqId) return

        setCommunities(commsPayload.communities)
        setCommunitiesPage(commsPayload.page ?? 1)
        setCommunitiesHasMore(commsPayload.hasMore)
        setMyCommunityIds(new Set(myComms.map((c) => String(c._id))))
        communitiesLoadedQueryRef.current = query
      } catch (err) {
        if (isMounted && communitiesReqIdRef.current === reqId && !cachedComms) {
          setCommunitiesError(err.message || 'No se pudieron cargar las comunidades.')
        }
      } finally {
        if (isMounted && communitiesReqIdRef.current === reqId) {
          setCommunitiesLoading(false)
        }
      }
    }

    loadCommunities()
    return () => {
      isMounted = false
    }
  }, [effectiveCommunitiesActive, effectiveCommunitiesQuery, retryTick.communities])

  async function handleLoadMoreSearchedPosts() {
    const activeQuery = effectivePostsQuery
    if (postsSearchLoadingMore || !postsSearchHasMore || !activeQuery) return
    const nextPage = postsSearchPage + 1
    try {
      setPostsSearchLoadingMore(true)
      const res = await searchPosts({ q: activeQuery, page: nextPage, limit: 15 })
      const nextHasMore = Boolean(res.data?.pagination?.has_more)
      setSearchedPosts((prev) => {
        const merged = mergeUniqueById(prev, res.data?.posts ?? [])
        setCachedData(
          `explore:posts:q:${activeQuery}`,
          { posts: merged, page: nextPage, hasMore: nextHasMore },
          CACHE_TTL.EXPLORE_POSTS
        )
        return merged
      })
      setPostsSearchPage(nextPage)
      setPostsSearchHasMore(nextHasMore)
    } catch (err) {
      setPostsSearchError(err?.message || 'No se pudieron cargar más resultados.')
    } finally {
      setPostsSearchLoadingMore(false)
    }
  }

  async function handleLoadMoreCommunities() {
    if (communitiesLoadingMore || !communitiesHasMore) return
    const activeQuery = effectiveCommunitiesQuery
    const nextPage = communitiesPage + 1
    try {
      setCommunitiesLoadingMore(true)
      const res = await getCommunities({ q: activeQuery, page: nextPage, limit: 20 })
      const nextHasMore = Boolean(res.data?.pagination?.has_more)
      setCommunities((prev) => {
        const merged = mergeUniqueById(prev, res.data?.communities ?? [])
        setCachedData(
          `explore:communities:q:${activeQuery}`,
          { communities: merged, page: nextPage, hasMore: nextHasMore },
          CACHE_TTL.COMMUNITIES
        )
        return merged
      })
      setCommunitiesPage(nextPage)
      setCommunitiesHasMore(nextHasMore)
    } catch (err) {
      setCommunitiesError(err?.message || 'No se pudieron cargar más comunidades.')
    } finally {
      setCommunitiesLoadingMore(false)
    }
  }

  async function handleLoadMoreTrending() {
    if (trendingLoadingMore || !trendingHasMore) return
    const nextPage = trendingPage + 1
    try {
      setTrendingLoadingMore(true)
      const res = await getTrendingPosts({ page: nextPage, limit: TRENDING_PAGE_LIMIT })
      const incoming = res.data?.posts ?? []
      const nextHasMore = Boolean(res.data?.pagination?.has_more)
      setTrendingPosts((prev) => {
        const merged = mergeUniqueById(prev, incoming)
        setCachedData(
          'explore:trending',
          { posts: merged, page: nextPage, hasMore: nextHasMore },
          CACHE_TTL.TRENDING
        )
        return merged
      })
      setTrendingPage(nextPage)
      setTrendingHasMore(nextHasMore)
    } catch (err) {
      setTrendingError(err.message || 'No se pudieron cargar más tendencias.')
    } finally {
      setTrendingLoadingMore(false)
    }
  }

  async function handleLoadMorePeople() {
    if (peopleLoadingMore || !peopleHasMore) return
    const nextPage = peoplePage + 1
    const requestQuery = effectivePeopleQuery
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
      const nextHasMore = Boolean(res.data?.pagination?.has_more)
      const cacheKey = requestQuery === ''
        ? `explore:people:default:${currentUserId || 'anon'}`
        : `explore:people:q:${requestQuery}:${currentUserId || 'anon'}`
      setPeople((prev) => {
        const merged = mergeUniqueById(prev, incoming)
        setCachedData(
          cacheKey,
          { people: merged, page: nextPage, hasMore: nextHasMore },
          CACHE_TTL.SUGGESTIONS
        )
        return merged
      })
      setPeoplePage(nextPage)
      setPeopleHasMore(nextHasMore)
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
      invalidateCache(SHARED_CACHE_KEYS.PUBLIC_USERS_PAGE1)
      invalidateCache('explore:people:')
      invalidateCache('explore:for-you:posts')
      invalidateCache(SHARED_CACHE_KEYS.FEED_POSTS)
      if (currentUserId) {
        invalidateCache(`profile:follows:${currentUserId}:`)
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
      const nextHasMore = Boolean(res.data?.pagination?.has_more)
      setForYouPosts((prev) => {
        const merged = mergeUniqueById(prev, incoming)
        setCachedData(
          'explore:for-you:posts',
          { posts: merged, page: nextPage, hasMore: nextHasMore },
          CACHE_TTL.EXPLORE_POSTS
        )
        return merged
      })
      setForYouPostsPage(nextPage)
      setForYouPostsHasMore(nextHasMore)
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
      invalidateCache(SHARED_CACHE_KEYS.COMMUNITIES_ALL)
      invalidateCache(SHARED_CACHE_KEYS.COMMUNITIES_ME)
      invalidateCache(SHARED_CACHE_KEYS.FEED_POSTS)
      invalidateCache('explore:communities:q:')
      invalidateCache(`community:detail:${id}`)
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
      invalidateCache(SHARED_CACHE_KEYS.COMMUNITIES_ALL)
      invalidateCache(SHARED_CACHE_KEYS.COMMUNITIES_ME)
      invalidateCache(SHARED_CACHE_KEYS.FEED_POSTS)
      invalidateCache('explore:communities:q:')
      invalidateCache(`community:detail:${id}`)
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
    setSearchedPosts(updater)
  }, [])

  const handlePostDeleted = useCallback((deletedPostId) => {
    const filterer = (prev) => prev.filter((item) => item._id !== deletedPostId)
    setForYouPosts(filterer)
    setTrendingPosts(filterer)
    setSearchedPosts(filterer)
  }, [])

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

  function renderPeopleResults({ queryText, onClear }) {
    return (
      <>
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
          <div className='loop-empty'>
            <span className='loop-empty__icon' aria-hidden='true'>
              <Users size={22} />
            </span>
            <h2 className='loop-empty__title'>
              {queryText
                ? 'No encontramos personas con ese nombre'
                : 'No hay personas para mostrar'}
            </h2>
            <p className='loop-empty__text'>
              {queryText
                ? `Probá con otro término o revisá si «${queryText}» está bien escrito.`
                : 'Cuando haya nuevos perfiles públicos disponibles aparecerán acá.'}
            </p>
            {queryText && (
              <button
                type='button'
                className='explore-retry-btn'
                onClick={onClear}
              >
                Limpiar búsqueda
              </button>
            )}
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
      </>
    )
  }

  function renderPostsResults({ queryText, onClear }) {
    return (
      <>
        {!queryText && (
          <div className='loop-empty'>
            <span className='loop-empty__icon' aria-hidden='true'>
              <Search size={22} />
            </span>
            <h2 className='loop-empty__title'>Buscá publicaciones en LOOP</h2>
            <p className='loop-empty__text'>
              Escribí una palabra clave o frase para encontrar publicaciones relevantes.
            </p>
          </div>
        )}

        {queryText && postsSearchLoading && (
          <div className='loop-empty'>
            <p className='loop-empty__text'>Buscando publicaciones...</p>
          </div>
        )}

        {queryText && !postsSearchLoading && postsSearchError && (
          <div className='explore-error-box'>
            <Alert variant='error'>{postsSearchError}</Alert>
            <button
              type='button'
              className='explore-retry-btn'
              onClick={() => handleRetryTab('posts')}
            >
              Intentar nuevamente
            </button>
          </div>
        )}

        {queryText && !postsSearchLoading && !postsSearchError && searchedPosts.length === 0 && (
          <div className='loop-empty'>
            <span className='loop-empty__icon' aria-hidden='true'>
              <Search size={22} />
            </span>
            <h2 className='loop-empty__title'>Sin publicaciones coincidentes</h2>
            <p className='loop-empty__text'>
              No encontramos publicaciones para «{queryText}». Probá con otro término.
            </p>
            <button
              type='button'
              className='explore-retry-btn'
              onClick={onClear}
            >
              Limpiar búsqueda
            </button>
          </div>
        )}

        {queryText && !postsSearchLoading && searchedPosts.length > 0 && (
          <div className='explore-posts'>
            {searchedPosts.map((post, idx) => (
              <PostCard
                key={post._id}
                post={post}
                viewerPosts={searchedPosts}
                viewerIndex={idx}
                onPostUpdated={handlePostUpdated}
                onPostDeleted={handlePostDeleted}
              />
            ))}
            {postsSearchHasMore && (
              <button
                type='button'
                className='explore-load-more'
                onClick={handleLoadMoreSearchedPosts}
                disabled={postsSearchLoadingMore}
              >
                {postsSearchLoadingMore ? 'Cargando más...' : 'Cargar más publicaciones'}
              </button>
            )}
          </div>
        )}
      </>
    )
  }

  function renderCommunitiesResults({ queryText, onClear }) {
    return (
      <>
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

        {!communitiesLoading && !communitiesError && communities.length === 0 && (
          <div className='loop-empty'>
            <span className='loop-empty__icon' aria-hidden='true'>
              <Sparkles size={22} />
            </span>
            <h2 className='loop-empty__title'>
              {queryText
                ? 'No encontramos comunidades con ese criterio'
                : 'Todavía no hay comunidades disponibles'}
            </h2>
            <p className='loop-empty__text'>
              {queryText
                ? `Probá con otro término para «${queryText}» o explorá todas las comunidades.`
                : 'Cuando se creen espacios públicos en LOOP aparecerán acá.'}
            </p>
            {queryText && (
              <button
                type='button'
                className='explore-retry-btn'
                onClick={onClear}
              >
                Limpiar búsqueda
              </button>
            )}
          </div>
        )}

        {!communitiesLoading && communities.length > 0 && (
          <>
            <ul className='explore-list'>{communities.map(renderCommunityCard)}</ul>
            {communitiesHasMore && (
              <button
                type='button'
                className='explore-load-more'
                onClick={handleLoadMoreCommunities}
                disabled={communitiesLoadingMore}
              >
                {communitiesLoadingMore ? 'Cargando más...' : 'Cargar más comunidades'}
              </button>
            )}
          </>
        )}
      </>
    )
  }

  function renderUnifiedAllResults() {
    const trimmed = debouncedUnifiedQuery
    const isAnyLoading =
      peopleLoading || communitiesLoading || (Boolean(trimmed) && postsSearchLoading)
    const previewPeople = people.slice(0, ALL_PREVIEW_LIMIT)
    const previewCommunities = communities.slice(0, ALL_PREVIEW_LIMIT)
    const previewPosts = trimmed ? searchedPosts.slice(0, ALL_PREVIEW_LIMIT) : []
    const hasAnyResult =
      previewPeople.length > 0 || previewCommunities.length > 0 || previewPosts.length > 0

    if (isAnyLoading && !hasAnyResult) {
      return (
        <div className='loop-empty'>
          <p className='loop-empty__text'>
            {trimmed ? `Buscando «${trimmed}» en LOOP...` : 'Cargando espacios y personas...'}
          </p>
        </div>
      )
    }

    if (trimmed && !isAnyLoading && !hasAnyResult) {
      return (
        <div className='loop-empty'>
          <span className='loop-empty__icon' aria-hidden='true'>
            <Search size={22} />
          </span>
          <h2 className='loop-empty__title'>Sin resultados para «{trimmed}»</h2>
          <p className='loop-empty__text'>
            Probá con otro término o cambiá el filtro para buscar publicaciones, personas o comunidades.
          </p>
          <button
            type='button'
            className='explore-retry-btn'
            onClick={() => setUnifiedSearchQuery('')}
          >
            Limpiar búsqueda
          </button>
        </div>
      )
    }

    return (
      <>
        {!trimmed && (
          <div className='explore-search-hint'>
            <p className='explore-search-hint__text'>
              Buscá publicaciones, personas o comunidades en un mismo lugar, o explorá los espacios destacados.
            </p>
          </div>
        )}

        {previewCommunities.length > 0 && (
          <section className='explore-section'>
            <div className='explore-section__header'>
              <h2 className='explore-section__title'>Comunidades</h2>
              <button
                type='button'
                className='explore-section__more'
                onClick={() => setSearchFilter('communities')}
              >
                Ver todas
              </button>
            </div>
            <ul className='explore-list'>{previewCommunities.map(renderCommunityCard)}</ul>
          </section>
        )}

        {previewPeople.length > 0 && (
          <section className='explore-section'>
            <div className='explore-section__header'>
              <h2 className='explore-section__title'>Personas</h2>
              <button
                type='button'
                className='explore-section__more'
                onClick={() => setSearchFilter('people')}
              >
                Ver más
              </button>
            </div>
            <ul className='explore-list'>{previewPeople.map(renderPersonCard)}</ul>
          </section>
        )}

        {trimmed && previewPosts.length > 0 && (
          <section className='explore-section'>
            <div className='explore-section__header'>
              <h2 className='explore-section__title'>Publicaciones</h2>
              <button
                type='button'
                className='explore-section__more'
                onClick={() => setSearchFilter('posts')}
              >
                Ver todas
              </button>
            </div>
            <div className='explore-posts'>
              {previewPosts.map((post, idx) => (
                <PostCard
                  key={post._id}
                  post={post}
                  viewerPosts={previewPosts}
                  viewerIndex={idx}
                  onPostUpdated={handlePostUpdated}
                  onPostDeleted={handlePostDeleted}
                />
              ))}
            </div>
          </section>
        )}
      </>
    )
  }

  const panelMotionClass =
    panelTransition.dir === 'forward'
      ? ' explore-panel--enter-forward'
      : panelTransition.dir === 'backward'
        ? ' explore-panel--enter-backward'
        : ''

  return (
    <section
      ref={exploreSectionRef}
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

      <nav
        ref={tabsNavRef}
        className={`explore-tabs${isMobile ? ' explore-tabs--mobile' : ''}`}
        data-indicator-ready={isTabsIndicatorReady ? 'true' : 'false'}
        role='tablist'
        aria-label='Categorías de Explorar'
        onKeyDown={handleTabListKeyDown}
      >
        <span
          className='explore-tabs__indicator'
          style={tabsIndicatorStyle}
          aria-hidden='true'
        />
        {visibleTabs.map((tab) => {
          const isActive = activeTab === tab.id
          return (
            <button
              key={tab.id}
              id={`explore-tab-${tab.id}`}
              ref={registerTabItem(tab.id)}
              type='button'
              role='tab'
              aria-selected={isActive}
              aria-controls={`explore-panel-${tab.id}`}
              tabIndex={isActive ? 0 : -1}
              className={`explore-tab${isActive ? ' explore-tab--active' : ''}`}
              onClick={() => selectTab(tab.id)}
            >
              {tab.label}
            </button>
          )
        })}
      </nav>

      {/* PESTAÑA: PARA VOS */}
      {visitedTabs.has('for_you') && (
        <div
          id='explore-panel-for_you'
          role='tabpanel'
          aria-labelledby='explore-tab-for_you'
          hidden={activeTab !== 'for_you'}
          className={`explore-panel${activeTab === 'for_you' ? panelMotionClass : ''}`}
        >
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
                          onClick={() => selectTab('people')}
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
                          onClick={() => selectTab('communities')}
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
                          onClick={() => selectTab('trending')}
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
      {visitedTabs.has('trending') && (
        <div
          id='explore-panel-trending'
          role='tabpanel'
          aria-labelledby='explore-tab-trending'
          hidden={activeTab !== 'trending'}
          className={`explore-panel${activeTab === 'trending' ? panelMotionClass : ''}`}
        >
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
                Todavía no hay publicaciones destacadas en los últimos 7 días.
              </p>
              <button
                type='button'
                className='explore-retry-btn'
                onClick={() => selectTab('for_you')}
              >
                Ver Para vos
              </button>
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

      {/* PESTAÑA MÓVIL: BUSCAR (CON FILTROS INTEGRADOS) */}
      {isMobile && visitedTabs.has('search') && (
        <div
          id='explore-panel-search'
          role='tabpanel'
          aria-labelledby='explore-tab-search'
          hidden={activeTab !== 'search'}
          className={`explore-panel${activeTab === 'search' ? panelMotionClass : ''}`}
        >
          <div className='explore-search'>
            <Search size={16} className='explore-search__icon' aria-hidden='true' />
            <input
              ref={unifiedSearchInputRef}
              id='explore-unified-search'
              name='explore_unified_search'
              type='search'
              className='explore-search__input explore-search__input--clearable'
              placeholder='Buscar publicaciones, personas o comunidades...'
              value={unifiedSearchQuery}
              onChange={(e) => setUnifiedSearchQuery(e.target.value)}
              aria-label='Buscar en Explorar'
            />
            {unifiedSearchQuery && (
              <button
                type='button'
                className='explore-search__clear'
                onClick={() => {
                  setUnifiedSearchQuery('')
                  unifiedSearchInputRef.current?.focus?.()
                }}
                aria-label='Limpiar búsqueda'
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div
            ref={searchFiltersRef}
            className='explore-search-filters'
            data-indicator-ready={isSearchFilterIndicatorReady ? 'true' : 'false'}
            role='group'
            aria-label='Filtros de búsqueda'
          >
            <span
              className='explore-search-filters__indicator'
              style={searchFilterIndicatorStyle}
              aria-hidden='true'
            />
            {EXPLORE_SEARCH_FILTERS.map((filter) => {
              const isSelected = searchFilter === filter.id
              return (
                <button
                  key={filter.id}
                  ref={registerSearchFilterItem(filter.id)}
                  type='button'
                  aria-pressed={isSelected}
                  className={`explore-search-filter${isSelected ? ' explore-search-filter--active' : ''}`}
                  onClick={() => setSearchFilter(filter.id)}
                >
                  {filter.label}
                </button>
              )
            })}
          </div>

          {searchFilter === 'all' && renderUnifiedAllResults()}
          {searchFilter === 'posts' &&
            renderPostsResults({
              queryText: debouncedUnifiedQuery,
              onClear: () => setUnifiedSearchQuery('')
            })}
          {searchFilter === 'people' &&
            renderPeopleResults({
              queryText: debouncedUnifiedQuery,
              onClear: () => setUnifiedSearchQuery('')
            })}
          {searchFilter === 'communities' &&
            renderCommunitiesResults({
              queryText: debouncedUnifiedQuery,
              onClear: () => setUnifiedSearchQuery('')
            })}
        </div>
      )}

      {/* PESTAÑA ESCRITORIO: PERSONAS */}
      {!isMobile && visitedTabs.has('people') && (
        <div
          id='explore-panel-people'
          role='tabpanel'
          aria-labelledby='explore-tab-people'
          hidden={activeTab !== 'people'}
          className={`explore-panel${activeTab === 'people' ? panelMotionClass : ''}`}
        >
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

          {renderPeopleResults({
            queryText: debouncedPeopleQuery,
            onClear: () => setPeopleQuery('')
          })}
        </div>
      )}

      {/* PESTAÑA ESCRITORIO: PUBLICACIONES (BUSQUEDA REAL EN BACKEND) */}
      {!isMobile && visitedTabs.has('posts') && (
        <div
          id='explore-panel-posts'
          role='tabpanel'
          aria-labelledby='explore-tab-posts'
          hidden={activeTab !== 'posts'}
          className={`explore-panel${activeTab === 'posts' ? panelMotionClass : ''}`}
        >
          <div className='explore-search'>
            <Search size={16} className='explore-search__icon' aria-hidden='true' />
            <input
              id='explore-posts-search'
              name='explore_posts_search'
              type='search'
              className='explore-search__input'
              placeholder='Buscar publicaciones por contenido...'
              value={postsSearchQuery}
              onChange={(e) => setPostsSearchQuery(e.target.value)}
              aria-label='Buscar publicaciones'
            />
          </div>

          {renderPostsResults({
            queryText: debouncedPostsQuery,
            onClear: () => setPostsSearchQuery('')
          })}
        </div>
      )}

      {/* PESTAÑA ESCRITORIO: COMUNIDADES */}
      {!isMobile && visitedTabs.has('communities') && (
        <div
          id='explore-panel-communities'
          role='tabpanel'
          aria-labelledby='explore-tab-communities'
          hidden={activeTab !== 'communities'}
          className={`explore-panel${activeTab === 'communities' ? panelMotionClass : ''}`}
        >
          <div className='explore-search'>
            <Search size={16} className='explore-search__icon' aria-hidden='true' />
            <input
              id='explore-communities-search'
              name='explore_communities_search'
              type='search'
              className='explore-search__input'
              placeholder='Buscar comunidades por nombre o descripción...'
              value={communitiesQuery}
              onChange={(e) => setCommunitiesQuery(e.target.value)}
              aria-label='Buscar comunidades'
            />
          </div>

          {renderCommunitiesResults({
            queryText: communitiesQuery.trim(),
            onClear: () => setCommunitiesQuery('')
          })}
        </div>
      )}
    </section>
  )
}
