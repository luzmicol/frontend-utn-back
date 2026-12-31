import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Bookmark,
  Calendar,
  Camera,
  ChevronRight,
  FileText,
  Flag,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Repeat2,
  ShieldBan,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  VolumeX,
  X
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import {
  checkUsernameAvailability,
  deleteMyAvatar,
  followUser,
  getFollowers,
  getFollowing,
  getFollowStatus,
  getMyBookmarks,
  getUserById,
  getUserReposts,
  muteUser,
  unfollowUser,
  unmuteUser,
  updateMyProfile,
  updateMyUsername,
  uploadMyAvatar
} from '../../services/userService'
import { blockUser, unblockUser } from '../../services/moderationService'
import { createOrGetConversation } from '../../services/conversationService'
import { getPosts } from '../../services/postService'
import { prepareAvatarFile } from '../../utils/imageOptimizer'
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
  goBackSafely,
  saveScreenSnapshot
} from '../../utils/navigationContext'
import Avatar from '../../Components/UI/Avatar'
import PostCard from '../../Components/Post/PostCard'
import Alert from '../../Components/Alert/Alert'
import ReportModal from '../../Components/Moderation/ReportModal'
import './ProfileScreen.css'

const USERNAME_REGEX = /^[a-z0-9._]{3,30}$/
const USERNAME_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000
const MAX_BIO_LENGTH = 160

function formatJoinDate(dateString) {
  if (!dateString) return ''
  return new Date(dateString).toLocaleDateString('es-AR', {
    month: 'long',
    year: 'numeric'
  })
}

function formatRepostDate(dateString) {
  if (!dateString) return ''
  return new Date(dateString).toLocaleDateString('es-AR', {
    day: 'numeric',
    month: 'short'
  })
}

function ProfileHeroSkeleton() {
  return (
    <div className='profile-hero profile-hero--skeleton' aria-busy='true' aria-label='Cargando perfil'>
      <div className='profile-hero__body'>
        <div className='profile-hero__top-row'>
          <div className='profile-hero__lead'>
            <div className='profile-hero__avatar-wrap'>
              <span className='profile-skeleton profile-skeleton--avatar' />
            </div>
            <div className='profile-hero__identity'>
              <span className='profile-skeleton profile-skeleton--title' />
              <span className='profile-skeleton profile-skeleton--sub' />
            </div>
          </div>
          <div className='profile-hero__actions'>
            <span className='profile-skeleton profile-skeleton--pill' />
          </div>
        </div>
        <span className='profile-skeleton profile-skeleton--bio' />
        <div className='profile-skeleton profile-skeleton--stats' />
      </div>
    </div>
  )
}

function ProfilePostsSkeleton() {
  return (
    <div className='profile-posts-list' aria-busy='true' aria-label='Cargando contenido'>
      {[0, 1].map((item) => (
        <div key={item} className='profile-post-skeleton'>
          <div className='profile-post-skeleton__head'>
            <span className='profile-skeleton profile-skeleton--mini-avatar' />
            <div className='profile-post-skeleton__lines'>
              <span className='profile-skeleton profile-skeleton--line-md' />
              <span className='profile-skeleton profile-skeleton--line-sm' />
            </div>
          </div>
          <span className='profile-skeleton profile-skeleton--line-full' />
          <span className='profile-skeleton profile-skeleton--line-lg' />
        </div>
      ))}
    </div>
  )
}

export default function ProfileScreen() {
  const { user_id } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { user: currentUser, setUser, refreshUser } = useAuth()
  const initialSnapshot = getScreenSnapshot(location.key)

  const isOwnRoute = !user_id
  const targetUserId = isOwnRoute ? currentUser?._id : user_id

  const [profile, setProfile] = useState(() => (isOwnRoute ? currentUser : null))
  const [posts, setPosts] = useState([])
  const [postsPage, setPostsPage] = useState(1)
  const [hasMorePosts, setHasMorePosts] = useState(false)
  const [loadingMorePosts, setLoadingMorePosts] = useState(false)
  const [reposts, setReposts] = useState([])
  const [repostsLoaded, setRepostsLoaded] = useState(false)
  const [loadingReposts, setLoadingReposts] = useState(false)
  const [repostsError, setRepostsError] = useState(null)
  const [bookmarks, setBookmarks] = useState([])
  const [bookmarksPage, setBookmarksPage] = useState(1)
  const [hasMoreBookmarks, setHasMoreBookmarks] = useState(false)
  const [loadingMoreBookmarks, setLoadingMoreBookmarks] = useState(false)
  const [bookmarksLoaded, setBookmarksLoaded] = useState(false)
  const [loadingBookmarks, setLoadingBookmarks] = useState(false)
  const [bookmarksError, setBookmarksError] = useState(null)
  const [followers, setFollowers] = useState([])
  const [following, setFollowing] = useState([])
  const [isFollowing, setIsFollowing] = useState(false)
  const [followsMe, setFollowsMe] = useState(false)
  const [showReportModal, setShowReportModal] = useState(false)
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const [showBlockConfirm, setShowBlockConfirm] = useState(false)
  const [showMuteModal, setShowMuteModal] = useState(false)
  const [mutePostsOpt, setMutePostsOpt] = useState(true)
  const [muteNotifsOpt, setMuteNotifsOpt] = useState(true)
  const [isMutedByMe, setIsMutedByMe] = useState(false)
  const [socialActionBusy, setSocialActionBusy] = useState(false)
  const [socialFeedback, setSocialFeedback] = useState('')

  // Sincronizar estado de silencio del usuario objetivo desde AuthContext (persistido en MongoDB)
  useEffect(() => {
    if (isOwnRoute || !targetUserId) return
    const mutedList = Array.isArray(currentUser?.muted_users) ? currentUser.muted_users : []
    const entry = mutedList.find(
      (item) => String(item?.usuario?._id || item?.usuario || '') === String(targetUserId)
    )
    Promise.resolve().then(() => {
      if (entry) {
        setIsMutedByMe(true)
        setMutePostsOpt(entry.mute_posts !== false)
        setMuteNotifsOpt(entry.mute_notifications !== false)
      } else {
        setIsMutedByMe(false)
        setMutePostsOpt(true)
        setMuteNotifsOpt(true)
      }
    })
  }, [isOwnRoute, targetUserId, currentUser?.muted_users])

  const [activeTab, setActiveTab] = useState(() => initialSnapshot?.activeTab || 'posts')
  const [loadingProfile, setLoadingProfile] = useState(!isOwnRoute)

  useEffect(() => {
    saveScreenSnapshot(location.key, { activeTab })
  }, [location.key, activeTab])
  const [loadingPosts, setLoadingPosts] = useState(true)
  const [error, setError] = useState(null)
  const [followBusy, setFollowBusy] = useState(false)
  const [followError, setFollowError] = useState(null)
  const [startingMessage, setStartingMessage] = useState(false)

  // Estados de edicion de perfil propio (ningun cambio impacta en backend hasta "Guardar")
  const [isEditing, setIsEditing] = useState(false)
  const [editName, setEditName] = useState('')
  const [editBio, setEditBio] = useState('')
  const [editUsername, setEditUsername] = useState('')
  const [usernameStatus, setUsernameStatus] = useState({ state: 'idle', message: '' })
  const [selectedFile, setSelectedFile] = useState(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const [removeAvatarPending, setRemoveAvatarPending] = useState(false)
  const [savingProfile, setSavingProfile] = useState(false)
  const [editError, setEditError] = useState(null)
  const [editSuccess, setEditSuccess] = useState(null)
  const [nowMs] = useState(() => Date.now())

  const nextUsernameChangeMs = profile?.username_last_changed_at
    ? new Date(profile.username_last_changed_at).getTime() + USERNAME_COOLDOWN_MS
    : null
  const nextUsernameChangeDate =
    nextUsernameChangeMs && nextUsernameChangeMs > nowMs
      ? new Date(nextUsernameChangeMs)
      : null
  const isUsernameLocked = Boolean(nextUsernameChangeDate)

  useEffect(() => {
    if (!isEditing || isUsernameLocked || !profile) return

    const normalized = editUsername.trim().toLowerCase()
    const current = (profile.username || '').toLowerCase()

    if (!normalized || normalized === current || !USERNAME_REGEX.test(normalized)) {
      return
    }

    let cancelled = false

    const timer = setTimeout(async () => {
      try {
        const res = await checkUsernameAvailability(normalized)
        if (cancelled) return
        if (res.data?.available) {
          setUsernameStatus({ state: 'available', message: `@${normalized} esta disponible` })
        } else {
          setUsernameStatus({ state: 'taken', message: `@${normalized} ya esta en uso` })
        }
      } catch (err) {
        if (!cancelled) {
          setUsernameStatus({ state: 'invalid', message: err.message || 'No se pudo verificar.' })
        }
      }
    }, 350)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [editUsername, isEditing, isUsernameLocked, profile])

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl)
      }
    }
  }, [previewUrl])

  useEffect(() => {
    if (!targetUserId) return

    let isMounted = true

    async function loadProfile() {
      const viewerId = currentUser?._id || 'anon'
      const userCacheKey = `profile:user:${targetUserId}`
      const postsCacheKey = `profile:posts:${targetUserId}`
      const followsCacheKey = `profile:follows:${targetUserId}:${viewerId}`

      const cachedUser = !isOwnRoute ? getCachedData(userCacheKey)?.data : null
      const cachedPosts = getCachedData(postsCacheKey)?.data
      const cachedFollows = getCachedData(followsCacheKey)?.data

      setError(null)
      setFollowError(null)
      setStartingMessage(false)
      const routeSnapshot = getScreenSnapshot(location.key)
      setActiveTab(routeSnapshot?.activeTab || 'posts')
      setIsEditing(false)
      setEditSuccess(null)
      setReposts([])
      setRepostsLoaded(false)
      setLoadingReposts(false)
      setRepostsError(null)
      setBookmarks([])
      setBookmarksPage(1)
      setHasMoreBookmarks(false)
      setLoadingMoreBookmarks(false)
      setBookmarksLoaded(false)
      setLoadingBookmarks(false)
      setBookmarksError(null)

      if (isOwnRoute) {
        setLoadingProfile(false)
      } else if (cachedUser) {
        setProfile(cachedUser)
        setLoadingProfile(false)
      } else {
        setProfile(null)
        setLoadingProfile(true)
      }

      if (cachedPosts) {
        setPosts(cachedPosts.posts)
        setPostsPage(cachedPosts.page ?? 1)
        setHasMorePosts(cachedPosts.hasMore)
        setLoadingPosts(false)
      } else {
        setPosts([])
        setPostsPage(1)
        setHasMorePosts(false)
        setLoadingPosts(true)
      }

      if (cachedFollows) {
        setFollowers(cachedFollows.followers)
        setFollowing(cachedFollows.following)
        setIsFollowing(Boolean(cachedFollows.isFollowing))
        setFollowsMe(Boolean(cachedFollows.followsMe))
      } else {
        setFollowers([])
        setFollowing([])
        setIsFollowing(false)
        setFollowsMe(false)
      }

      if (!isOwnRoute) {
        fetchWithCache(
          userCacheKey,
          async () => {
            const res = await getUserById(targetUserId)
            return res.data?.user ?? null
          },
          { ttlMs: CACHE_TTL.PROFILE }
        )
          .then((userData) => {
            if (isMounted) {
              setProfile(userData)
            }
          })
          .catch((err) => {
            if (isMounted && !cachedUser) {
              setError(err.message || 'No se pudo cargar el perfil.')
            }
          })
          .finally(() => {
            if (isMounted) {
              setLoadingProfile(false)
            }
          })
      }

      fetchWithCache(
        postsCacheKey,
        async () => {
          const postsRes = await getPosts({ user_id: targetUserId, page: 1, limit: 20 })
          return {
            posts: postsRes.data?.posts ?? [],
            hasMore: Boolean(postsRes.data?.pagination?.has_more)
          }
        },
        { ttlMs: CACHE_TTL.PROFILE }
      )
        .then((postsPayload) => {
          if (!isMounted) return
          setPosts(postsPayload.posts)
          setPostsPage(postsPayload.page ?? 1)
          setHasMorePosts(postsPayload.hasMore)
        })
        .catch(() => {
          if (!isMounted || cachedPosts) return
          setPosts([])
          setHasMorePosts(false)
        })
        .finally(() => {
          if (isMounted) setLoadingPosts(false)
        })

      fetchWithCache(
        followsCacheKey,
        async () => {
          const followRequests = [
            getFollowers(targetUserId),
            getFollowing(targetUserId)
          ]
          if (!isOwnRoute) {
            followRequests.push(getFollowStatus(targetUserId))
          }
          const [followersRes, followingRes, statusRes] = await Promise.all(followRequests)
          return {
            followers: followersRes.data?.followers ?? [],
            following: followingRes.data?.following ?? [],
            isFollowing: !isOwnRoute && statusRes ? Boolean(statusRes.data?.is_following) : false,
            followsMe: !isOwnRoute && statusRes ? Boolean(statusRes.data?.follows_me) : false
          }
        },
        { ttlMs: CACHE_TTL.PROFILE }
      )
        .then((followsPayload) => {
          if (!isMounted) return
          setFollowers(followsPayload.followers)
          setFollowing(followsPayload.following)
          setIsFollowing(followsPayload.isFollowing)
          setFollowsMe(Boolean(followsPayload.followsMe))
        })
        .catch(() => {
          if (!isMounted || cachedFollows) return
          setFollowers([])
          setFollowing([])
        })
    }

    loadProfile()

    return () => {
      isMounted = false
    }
  }, [targetUserId, isOwnRoute, currentUser?._id, location.key])

  // Sincronizacion liviana del perfil propio con currentUser sin recargar datos ni resetear pestaña/mensajes
  useEffect(() => {
    if (!isOwnRoute || !currentUser) return
    const frame = requestAnimationFrame(() => {
      setProfile(currentUser)
    })
    return () => cancelAnimationFrame(frame)
  }, [isOwnRoute, currentUser])

  // Carga diferida de reposts: solo consulta cuando el usuario abre la pestaña Reposts
  useEffect(() => {
    if (activeTab !== 'reposts' || !targetUserId || repostsLoaded) return

    let isMounted = true

    async function loadReposts() {
      setLoadingReposts(true)
      setRepostsError(null)
      try {
        const res = await getUserReposts(targetUserId)
        if (!isMounted) return
        setReposts((res.data?.reposts ?? []).filter((item) => item.post))
        setRepostsLoaded(true)
      } catch (err) {
        if (!isMounted) return
        setRepostsError(err.message || 'No se pudieron cargar los reposts.')
      } finally {
        if (isMounted) {
          setLoadingReposts(false)
        }
      }
    }

    loadReposts()

    return () => {
      isMounted = false
    }
  }, [activeTab, targetUserId, repostsLoaded])

  // Carga diferida de guardados: exclusivamente en el perfil propio
  useEffect(() => {
    if (!isOwnRoute || activeTab !== 'bookmarks' || bookmarksLoaded) return

    let isMounted = true

    async function loadBookmarks() {
      setLoadingBookmarks(true)
      setBookmarksError(null)
      try {
        const res = await getMyBookmarks({ page: 1, limit: 20 })
        if (!isMounted) return
        setBookmarks((res.data?.bookmarks ?? []).filter((item) => item.post))
        setBookmarksPage(1)
        setHasMoreBookmarks(Boolean(res.data?.pagination?.has_more))
        setBookmarksLoaded(true)
      } catch (err) {
        if (!isMounted) return
        setBookmarksError(err.message || 'No se pudieron cargar las publicaciones guardadas.')
      } finally {
        if (isMounted) {
          setLoadingBookmarks(false)
        }
      }
    }

    loadBookmarks()

    return () => {
      isMounted = false
    }
  }, [isOwnRoute, activeTab, bookmarksLoaded])

  if (user_id && currentUser?._id && user_id === currentUser._id) {
    return <Navigate to='/profile' replace />
  }

  function syncUpdatedUser(updatedUser) {
    setProfile(updatedUser)
    setUser(updatedUser)
    setPosts((prev) =>
      prev.map((post) =>
        post.fk_id_usuario?._id === updatedUser._id
          ? {
              ...post,
              fk_id_usuario: {
                ...post.fk_id_usuario,
                nombre: updatedUser.nombre,
                username: updatedUser.username || '',
                avatar_url: updatedUser.avatar_url || ''
              }
            }
          : post
      )
    )
  }

  function openEditForm() {
    if (!profile) return
    setEditName(profile.nombre || '')
    setEditBio(profile.bio || '')
    setEditUsername(profile.username || '')
    setUsernameStatus({ state: 'idle', message: '' })
    setSelectedFile(null)
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setPreviewUrl('')
    setRemoveAvatarPending(false)
    setEditError(null)
    setEditSuccess(null)
    setIsEditing(true)
  }

  function closeEditForm() {
    if (savingProfile) return
    setIsEditing(false)
    setEditName(profile?.nombre || '')
    setEditBio(profile?.bio || '')
    setEditUsername(profile?.username || '')
    setUsernameStatus({ state: 'idle', message: '' })
    setSelectedFile(null)
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setPreviewUrl('')
    setRemoveAvatarPending(false)
    setEditError(null)
  }

  function handleFileChange(event) {
    const file = event.target.files?.[0]
    setEditError(null)

    if (!file) return

    const allowed = ['image/jpeg', 'image/png', 'image/webp']
    if (!allowed.includes(file.type)) {
      setEditError('Formato no permitido. Selecciona una imagen JPG, PNG o WebP.')
      event.target.value = ''
      return
    }

    if (previewUrl) {
      URL.revokeObjectURL(previewUrl)
    }

    setSelectedFile(file)
    setPreviewUrl(URL.createObjectURL(file))
    setRemoveAvatarPending(false)
  }

  function handleMarkRemoveAvatar() {
    if (savingProfile) return
    setEditError(null)
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl)
    }
    setSelectedFile(null)
    setPreviewUrl('')
    setRemoveAvatarPending(true)
  }

  async function handleSaveProfile(event) {
    event.preventDefault()
    if (savingProfile || !profile) return

    const trimmedName = editName.trim()
    const trimmedBio = editBio.trim()
    const normalizedUsername = editUsername.trim().toLowerCase()
    const nameChanged = trimmedName !== (profile.nombre || '').trim()
    const bioChanged = trimmedBio !== (profile.bio || '').trim()
    const usernameChanged =
      !isUsernameLocked &&
      Boolean(normalizedUsername) &&
      normalizedUsername !== (profile.username || '').toLowerCase()
    const shouldDeleteAvatar = removeAvatarPending && Boolean(profile.avatar_url)

    if (trimmedName.length < 2 || trimmedName.length > 50) {
      setEditError('El nombre debe tener entre 2 y 50 caracteres.')
      return
    }

    if (trimmedBio.length > MAX_BIO_LENGTH) {
      setEditError(`La biografia no puede superar los ${MAX_BIO_LENGTH} caracteres.`)
      return
    }

    if (usernameChanged) {
      if (!USERNAME_REGEX.test(normalizedUsername)) {
        setEditError('El username debe tener entre 3 y 30 caracteres (letras, numeros, puntos o guion bajo).')
        return
      }
      if (usernameStatus.state === 'taken') {
        setEditError('Ese username ya esta en uso.')
        return
      }
    }

    if (!nameChanged && !bioChanged && !usernameChanged && !selectedFile && !shouldDeleteAvatar) {
      setEditError('No realizaste ningun cambio para guardar.')
      return
    }

    let latestUser = profile

    try {
      setSavingProfile(true)
      setEditError(null)
      setEditSuccess(null)

      if (nameChanged || bioChanged) {
        const profilePayload = {}
        if (nameChanged) profilePayload.nombre = trimmedName
        if (bioChanged) profilePayload.bio = trimmedBio

        const profileRes = await updateMyProfile(profilePayload)
        if (profileRes.data?.user) {
          latestUser = profileRes.data.user
        }
      }

      if (usernameChanged) {
        const usernameRes = await updateMyUsername(normalizedUsername)
        if (usernameRes.data?.user) {
          latestUser = usernameRes.data.user
        }
      }

      if (selectedFile) {
        const optimizedFile = await prepareAvatarFile(selectedFile)
        const avatarRes = await uploadMyAvatar(optimizedFile)
        if (avatarRes.data?.user) {
          latestUser = avatarRes.data.user
        }
      } else if (shouldDeleteAvatar) {
        const deleteRes = await deleteMyAvatar()
        if (deleteRes.data?.user) {
          latestUser = deleteRes.data.user
        }
      }

      syncUpdatedUser(latestUser)
      invalidateCache('feed:posts')
      if (currentUser?._id) {
        invalidateCache(`profile:user:${currentUser._id}`)
      }
      setSelectedFile(null)
      if (previewUrl) URL.revokeObjectURL(previewUrl)
      setPreviewUrl('')
      setRemoveAvatarPending(false)
      setUsernameStatus({ state: 'idle', message: '' })
      setIsEditing(false)
      setEditSuccess('Perfil actualizado correctamente.')
    } catch (err) {
      if (latestUser !== profile) {
        syncUpdatedUser(latestUser)
        invalidateCache('feed:posts')
      }
      setEditError(err.message || 'No se pudieron guardar los cambios.')
    } finally {
      setSavingProfile(false)
    }
  }

  async function handleToggleFollow() {
    if (followBusy || !targetUserId) return

    try {
      setFollowBusy(true)
      setFollowError(null)
      if (isFollowing) {
        await unfollowUser(targetUserId)
        setIsFollowing(false)
        setFollowers((prev) => prev.filter((f) => f._id !== currentUser?._id))
      } else {
        await followUser(targetUserId)
        setIsFollowing(true)
        if (currentUser) {
          setFollowers((prev) => {
            if (prev.some((f) => f._id === currentUser._id)) return prev
            return [
              {
                _id: currentUser._id,
                nombre: currentUser.nombre,
                avatar_url: currentUser.avatar_url || ''
              },
              ...prev
            ]
          })
        }
      }
      invalidateCache('feed:posts')
      invalidateCache(`profile:follows:${targetUserId}:`)
      invalidateCache(SHARED_CACHE_KEYS.PUBLIC_USERS_PAGE1)
      invalidateCache('explore:for-you:users:')
      invalidateCache('explore:people:')
      if (currentUser?._id) {
        invalidateCache(`profile:follows:${currentUser._id}:`)
        invalidateCache(`suggestions:following:${currentUser._id}`)
      }
    } catch (err) {
      setFollowError(err.message || 'No se pudo actualizar el seguimiento.')
    } finally {
      setFollowBusy(false)
    }
  }

  async function handleSendMessage() {
    if (startingMessage || !targetUserId || isOwnRoute) return

    try {
      setStartingMessage(true)
      setFollowError(null)
      const res = await createOrGetConversation(targetUserId)
      const conv = res.data?.conversation
      if (conv?._id) {
        navigate(`/messages?chat=${encodeURIComponent(conv._id)}`, {
          state: { openedConversation: conv }
        })
      } else {
        navigate('/messages')
      }
    } catch (err) {
      setFollowError(err.message || 'No se pudo iniciar la conversación.')
    } finally {
      setStartingMessage(false)
    }
  }

  async function handleLoadMorePosts() {
    if (loadingMorePosts || !hasMorePosts || !targetUserId) return

    try {
      setLoadingMorePosts(true)
      const nextPage = postsPage + 1
      const res = await getPosts({ user_id: targetUserId, page: nextPage, limit: 20 })
      const incoming = res.data?.posts ?? []
      const nextHasMore = Boolean(res.data?.pagination?.has_more)
      setPosts((prev) => {
        const seen = new Set(prev.map((p) => p._id))
        const merged = [...prev, ...incoming.filter((p) => !seen.has(p._id))]
        setCachedData(
          `profile:posts:${targetUserId}`,
          { posts: merged, page: nextPage, hasMore: nextHasMore },
          CACHE_TTL.PROFILE
        )
        return merged
      })
      setPostsPage(nextPage)
      setHasMorePosts(nextHasMore)
    } catch {
      // Mantiene las publicaciones ya cargadas
    } finally {
      setLoadingMorePosts(false)
    }
  }

  async function handleLoadMoreBookmarks() {
    if (loadingMoreBookmarks || !hasMoreBookmarks || !isOwnRoute) return

    try {
      setLoadingMoreBookmarks(true)
      const nextPage = bookmarksPage + 1
      const res = await getMyBookmarks({ page: nextPage, limit: 20 })
      const incoming = (res.data?.bookmarks ?? []).filter((item) => item.post)
      setBookmarks((prev) => {
        const seen = new Set(prev.map((b) => b._id))
        return [...prev, ...incoming.filter((b) => !seen.has(b._id))]
      })
      setBookmarksPage(nextPage)
      setHasMoreBookmarks(Boolean(res.data?.pagination?.has_more))
    } catch {
      // Mantiene los guardados ya cargados
    } finally {
      setLoadingMoreBookmarks(false)
    }
  }

  function handleUnbookmarkedFromProfile(postId) {
    setBookmarks((prev) => prev.filter((item) => item.post?._id !== postId))
    setPosts((prev) =>
      prev.map((item) => (item._id === postId ? { ...item, is_bookmarked: false } : item))
    )
    setReposts((prev) =>
      prev.map((item) =>
        item.post?._id === postId
          ? { ...item, post: { ...item.post, is_bookmarked: false } }
          : item
      )
    )
  }

  function handlePostUpdated(updatedPost) {
    setPosts((prev) =>
      prev.map((item) => (item._id === updatedPost._id ? updatedPost : item))
    )
    setReposts((prev) =>
      prev.map((item) =>
        item.post?._id === updatedPost._id ? { ...item, post: updatedPost } : item
      )
    )
    setBookmarks((prev) =>
      prev.map((item) =>
        item.post?._id === updatedPost._id
          ? { ...item, post: { ...updatedPost, is_bookmarked: true } }
          : item
      )
    )
  }

  function handlePostDeleted(deletedPostId) {
    setPosts((prev) => prev.filter((item) => item._id !== deletedPostId))
    setReposts((prev) => prev.filter((item) => item.post?._id !== deletedPostId))
    setBookmarks((prev) => prev.filter((item) => item.post?._id !== deletedPostId))
  }

  function handleUnrepostedFromProfile(postId) {
    if (isOwnRoute) {
      setReposts((prev) => prev.filter((item) => item.post?._id !== postId))
    }
  }

  function getProfileLink(id) {
    return currentUser?._id === id ? '/profile' : `/users/${id}`
  }

  const editPreviewUrl = removeAvatarPending
    ? ''
    : previewUrl || profile?.avatar_url || ''
  const canShowRemoveBtn = Boolean(previewUrl || (profile?.avatar_url && !removeAvatarPending))

  return (
    <section className='loop-page profile-page'>
      {!isOwnRoute && (
        <div className='profile-page__nav'>
          <button
            type='button'
            className='profile-page__back'
            onClick={() => goBackSafely(navigate, '/')}
          >
            <ArrowLeft size={16} />
            <span>Volver</span>
          </button>
        </div>
      )}

      {loadingProfile && <ProfileHeroSkeleton />}

      {!loadingProfile && error && <Alert variant='error'>{error}</Alert>}

      {!loadingProfile && !error && profile && (
        <>
          <header className='profile-hero'>
            <div className='profile-hero__body'>
              <div className='profile-hero__top-row'>
                <div className='profile-hero__lead'>
                  <div className='profile-hero__avatar-wrap'>
                    <Avatar
                      name={profile.nombre}
                      avatarUrl={profile.avatar_url}
                      size='lg'
                    />
                  </div>

                  <div className='profile-hero__identity'>
                    <div className='profile-hero__name-row'>
                      <h1 className='profile-hero__name'>{profile.nombre}</h1>
                    </div>

                    {profile.username && (
                      <span className='profile-hero__username'>@{profile.username}</span>
                    )}

                    {profile.fecha_creacion && (
                      <div className='profile-hero__meta'>
                        <span className='profile-hero__date'>
                          <Calendar size={13} />
                          <span>Se unió en {formatJoinDate(profile.fecha_creacion)}</span>
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className='profile-hero__actions'>
                  {isOwnRoute ? (
                    !isEditing && (
                      <button
                        type='button'
                        className='profile-action-btn profile-action-btn--glass'
                        onClick={openEditForm}
                      >
                        <Pencil size={15} />
                        <span>Editar perfil</span>
                      </button>
                    )
                  ) : (
                    <>
                      {profile?.is_blocked_by_me ? (
                        <button
                          type='button'
                          className='profile-action-btn profile-action-btn--glass'
                          disabled={socialActionBusy}
                          onClick={async () => {
                            setSocialActionBusy(true)
                            setSocialFeedback('')
                            try {
                              await unblockUser(targetUserId)
                              invalidateCache(`profile:user:${targetUserId}`)
                              setProfile((prev) => (prev ? { ...prev, is_blocked_by_me: false } : prev))
                              setSocialFeedback('Usuario desbloqueado.')
                            } catch (err) {
                              setFollowError(err?.message || 'No se pudo desbloquear al usuario')
                            } finally {
                              setSocialActionBusy(false)
                            }
                          }}
                        >
                          <ShieldBan size={15} />
                          <span>{socialActionBusy ? 'Desbloqueando...' : 'Desbloquear'}</span>
                        </button>
                      ) : (
                        <>
                          <button
                            type='button'
                            className={`profile-follow-btn${isFollowing ? ' profile-follow-btn--following' : ''}${isFollowing && followsMe ? ' profile-follow-btn--mutual' : ''}`}
                            onClick={handleToggleFollow}
                            disabled={followBusy}
                            title={
                              isFollowing
                                ? 'Dejar de seguir'
                                : followsMe
                                  ? 'Seguir también'
                                  : 'Seguir'
                            }
                          >
                            {isFollowing ? <UserCheck size={16} /> : <UserPlus size={16} />}
                            <span>
                              {followBusy
                                ? 'Actualizando...'
                                : isFollowing && followsMe
                                  ? 'Amigos'
                                  : isFollowing
                                    ? 'Siguiendo'
                                    : followsMe
                                      ? 'Te sigue'
                                      : 'Seguir'}
                            </span>
                          </button>

                          {currentUser?._id && (
                            <button
                              type='button'
                              className='profile-action-btn profile-action-btn--glass'
                              onClick={handleSendMessage}
                              disabled={startingMessage}
                              aria-label='Enviar mensaje'
                              title='Enviar mensaje'
                            >
                              <MessageCircle size={15} />
                              <span>{startingMessage ? 'Abriendo...' : 'Mensaje'}</span>
                            </button>
                          )}

                          {currentUser?._id && (
                            <div style={{ position: 'relative' }}>
                              <button
                                type='button'
                                className='profile-action-btn profile-action-btn--subtle'
                                onClick={() => setProfileMenuOpen((prev) => !prev)}
                                aria-label='Más opciones de perfil'
                                aria-haspopup='menu'
                                aria-expanded={profileMenuOpen}
                                title='Más opciones'
                              >
                                <MoreHorizontal size={16} />
                              </button>

                              {profileMenuOpen && (
                                <div
                                  className='post-card__menu'
                                  role='menu'
                                  aria-label='Opciones de usuario'
                                  style={{ position: 'absolute', right: 0, top: 'calc(100% + 6px)', minWidth: 205, zIndex: 50 }}
                                >
                                  <button
                                    type='button'
                                    role='menuitem'
                                    className='post-card__menu-item'
                                    onClick={() => {
                                      setProfileMenuOpen(false)
                                      setShowMuteModal(true)
                                    }}
                                  >
                                    <VolumeX size={15} />
                                    <span>{isMutedByMe ? 'Gestionar silencio' : 'Silenciar usuario'}</span>
                                  </button>

                                  <button
                                    type='button'
                                    role='menuitem'
                                    className='post-card__menu-item post-card__menu-item--danger'
                                    onClick={() => {
                                      setProfileMenuOpen(false)
                                      setShowBlockConfirm(true)
                                    }}
                                  >
                                    <ShieldBan size={15} />
                                    <span>Bloquear usuario</span>
                                  </button>

                                  <button
                                    type='button'
                                    role='menuitem'
                                    className='post-card__menu-item post-card__menu-item--danger'
                                    onClick={() => {
                                      setProfileMenuOpen(false)
                                      setShowReportModal(true)
                                    }}
                                  >
                                    <Flag size={15} />
                                    <span>Reportar perfil</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </>
                      )}
                    </>
                  )}
                </div>
              </div>

              {profile.bio && (
                <p className='profile-hero__bio'>{profile.bio}</p>
              )}

              {editSuccess && !isEditing && <Alert variant='success'>{editSuccess}</Alert>}
              {socialFeedback && <Alert variant='success'>{socialFeedback}</Alert>}
              {followError && <Alert variant='error'>{followError}</Alert>}

              {isOwnRoute && isEditing && (
                <form className='profile-edit-form' onSubmit={handleSaveProfile}>
                  <div className='profile-edit-form__header'>
                    <h2 className='profile-edit-form__title'>Editar perfil</h2>
                    <button
                      type='button'
                      className='profile-edit-form__close'
                      onClick={closeEditForm}
                      disabled={savingProfile}
                      aria-label='Cerrar edición'
                    >
                      <X size={16} />
                    </button>
                  </div>

                  <div className='profile-edit-form__avatar-row'>
                    <div className='profile-edit-form__avatar-preview'>
                      <Avatar
                        name={editName || profile.nombre}
                        avatarUrl={editPreviewUrl}
                        size='lg'
                      />
                    </div>

                    <div className='profile-edit-form__avatar-actions'>
                      <label className='profile-edit-form__file-btn'>
                        <Camera size={15} />
                        <span>{selectedFile ? 'Cambiar foto' : 'Seleccionar foto'}</span>
                        <input
                          id='edit-profile-avatar'
                          name='profile_avatar'
                          type='file'
                          accept='image/jpeg,image/png,image/webp'
                          onChange={handleFileChange}
                          disabled={savingProfile}
                          hidden
                        />
                      </label>

                      {canShowRemoveBtn && (
                        <button
                          type='button'
                          className='profile-edit-form__remove-btn'
                          onClick={handleMarkRemoveAvatar}
                          disabled={savingProfile}
                        >
                          <Trash2 size={14} />
                          <span>Quitar foto</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className='profile-edit-form__field'>
                    <label className='profile-edit-form__label' htmlFor='edit-profile-name'>
                      Nombre
                    </label>
                    <input
                      id='edit-profile-name'
                      name='profile_name'
                      type='text'
                      autoComplete='name'
                      className='profile-edit-form__input'
                      value={editName}
                      onChange={(e) => {
                        setEditName(e.target.value)
                        if (editError) setEditError(null)
                      }}
                      minLength={2}
                      maxLength={50}
                      disabled={savingProfile}
                      required
                    />
                  </div>

                  <div className='profile-edit-form__field'>
                    <div className='profile-edit-form__label-row'>
                      <label className='profile-edit-form__label' htmlFor='edit-profile-bio'>
                        Biografía
                      </label>
                      <span className='profile-edit-form__counter'>
                        {editBio.length}/{MAX_BIO_LENGTH}
                      </span>
                    </div>
                    <textarea
                      id='edit-profile-bio'
                      className='profile-edit-form__input profile-edit-form__textarea'
                      value={editBio}
                      onChange={(e) => {
                        setEditBio(e.target.value.slice(0, MAX_BIO_LENGTH))
                        if (editError) setEditError(null)
                      }}
                      placeholder='Contá un poco sobre vos...'
                      maxLength={MAX_BIO_LENGTH}
                      rows={3}
                      disabled={savingProfile}
                    />
                  </div>

                  <div className='profile-edit-form__field'>
                    <label className='profile-edit-form__label' htmlFor='edit-profile-username'>
                      Username
                    </label>
                    <div className='profile-edit-form__username-wrap'>
                      <span className='profile-edit-form__at'>@</span>
                      <input
                        id='edit-profile-username'
                        name='profile_username'
                        type='text'
                        autoComplete='username'
                        className='profile-edit-form__input profile-edit-form__input--username'
                        value={editUsername}
                        onChange={(e) => {
                          const value = e.target.value.toLowerCase()
                          setEditUsername(value)
                          if (editError) setEditError(null)
                          const normalized = value.trim()
                          const current = (profile?.username || '').toLowerCase()
                          if (!normalized || normalized === current) {
                            setUsernameStatus({ state: 'idle', message: '' })
                          } else if (normalized.length < 3 || normalized.length > 30) {
                            setUsernameStatus({ state: 'invalid', message: 'Debe tener entre 3 y 30 caracteres.' })
                          } else if (!USERNAME_REGEX.test(normalized)) {
                            setUsernameStatus({ state: 'invalid', message: 'Solo letras, números, puntos y guión bajo.' })
                          } else {
                            setUsernameStatus({ state: 'checking', message: 'Verificando disponibilidad...' })
                          }
                        }}
                        minLength={3}
                        maxLength={30}
                        disabled={savingProfile || isUsernameLocked}
                      />
                    </div>
                    {isUsernameLocked ? (
                      <span className='profile-edit-form__hint'>
                        Podés volver a cambiar tu username el{' '}
                        {nextUsernameChangeDate.toLocaleDateString('es-AR', {
                          day: '2-digit',
                          month: 'long',
                          year: 'numeric'
                        })}
                        .
                      </span>
                    ) : usernameStatus.message ? (
                      <span className={`profile-edit-form__status profile-edit-form__status--${usernameStatus.state}`}>
                        {usernameStatus.message}
                      </span>
                    ) : (
                      <span className='profile-edit-form__hint'>
                        Podés cambiarlo una vez cada 7 días.
                      </span>
                    )}
                  </div>

                  {editError && <Alert variant='error'>{editError}</Alert>}

                  <div className='profile-edit-form__footer'>
                    <button
                      type='button'
                      className='profile-edit-form__btn profile-edit-form__btn--ghost'
                      onClick={closeEditForm}
                      disabled={savingProfile}
                    >
                      Cancelar
                    </button>
                    <button
                      type='submit'
                      className='profile-edit-form__btn profile-edit-form__btn--primary'
                      disabled={savingProfile}
                    >
                      {savingProfile ? 'Guardando...' : 'Guardar cambios'}
                    </button>
                  </div>
                </form>
              )}

              <div className='profile-metrics' aria-label='Estadísticas del perfil'>
                <button
                  type='button'
                  className={`profile-metric profile-metric--interactive${activeTab === 'posts' ? ' profile-metric--active' : ''}`}
                  onClick={() => setActiveTab('posts')}
                >
                  <strong>{posts.length}</strong>
                  <span>Publicaciones</span>
                </button>
                <button
                  type='button'
                  className={`profile-metric profile-metric--interactive${activeTab === 'followers' ? ' profile-metric--active' : ''}`}
                  onClick={() => setActiveTab('followers')}
                >
                  <strong>{followers.length}</strong>
                  <span>Seguidores</span>
                </button>
                <button
                  type='button'
                  className={`profile-metric profile-metric--interactive${activeTab === 'following' ? ' profile-metric--active' : ''}`}
                  onClick={() => setActiveTab('following')}
                >
                  <strong>{following.length}</strong>
                  <span>Siguiendo</span>
                </button>
              </div>

              <nav className='profile-tabs' role='tablist' aria-label='Contenido del perfil'>
                <button
                  type='button'
                  role='tab'
                  aria-selected={activeTab === 'posts'}
                  className={`profile-tab${activeTab === 'posts' ? ' profile-tab--active' : ''}`}
                  onClick={() => setActiveTab('posts')}
                >
                  <FileText size={16} />
                  <span>Publicaciones</span>
                </button>
                <button
                  type='button'
                  role='tab'
                  aria-selected={activeTab === 'reposts'}
                  className={`profile-tab${activeTab === 'reposts' ? ' profile-tab--active' : ''}`}
                  onClick={() => setActiveTab('reposts')}
                >
                  <Repeat2 size={16} />
                  <span>Reposts</span>
                </button>
                {isOwnRoute && (
                  <button
                    type='button'
                    role='tab'
                    aria-selected={activeTab === 'bookmarks'}
                    className={`profile-tab${activeTab === 'bookmarks' ? ' profile-tab--active' : ''}`}
                    onClick={() => setActiveTab('bookmarks')}
                  >
                    <Bookmark size={16} />
                    <span>Guardados</span>
                  </button>
                )}
              </nav>
            </div>
          </header>

          {activeTab === 'posts' && (
            loadingPosts ? (
              <ProfilePostsSkeleton />
            ) : posts.length === 0 ? (
              <div className='profile-empty'>
                <span className='profile-empty__icon' aria-hidden='true'>
                  <FileText size={22} />
                </span>
                <h2 className='profile-empty__title'>Sin publicaciones</h2>
                <p className='profile-empty__text'>
                  {isOwnRoute
                    ? 'Todavía no realizaste ninguna publicación. Compartí tu primer momento en LOOP.'
                    : 'Este usuario todavía no realizó publicaciones.'}
                </p>
              </div>
            ) : (
              <div className='profile-posts-list'>
                {posts.map((post, idx) => (
                  <PostCard
                    key={`post-${post._id}`}
                    post={post}
                    viewerPosts={posts}
                    viewerIndex={idx}
                    onPostUpdated={handlePostUpdated}
                    onPostDeleted={handlePostDeleted}
                  />
                ))}

                {hasMorePosts && (
                  <div className='profile-load-more'>
                    <button
                      type='button'
                      className='profile-load-more__btn'
                      onClick={handleLoadMorePosts}
                      disabled={loadingMorePosts}
                    >
                      {loadingMorePosts ? 'Cargando...' : 'Cargar más publicaciones'}
                    </button>
                  </div>
                )}
              </div>
            )
          )}

          {activeTab === 'reposts' && (
            loadingReposts ? (
              <ProfilePostsSkeleton />
            ) : repostsError ? (
              <Alert variant='error'>{repostsError}</Alert>
            ) : reposts.length === 0 ? (
              <div className='profile-empty'>
                <span className='profile-empty__icon' aria-hidden='true'>
                  <Repeat2 size={22} />
                </span>
                <h2 className='profile-empty__title'>Sin reposts</h2>
                <p className='profile-empty__text'>
                  {isOwnRoute
                    ? 'Todavía no reposteaste ninguna publicación.'
                    : 'Este usuario todavía no reposteó publicaciones.'}
                </p>
              </div>
            ) : (
              <div className='profile-posts-list'>
                {reposts.map((item, idx) => (
                  <PostCard
                    key={`repost-${item._id}`}
                    post={item.post}
                    viewerPosts={reposts.map((r) => r.post).filter(Boolean)}
                    viewerIndex={idx}
                    repostedByLabel={
                      item.fecha_repost
                        ? `Reposteado por ${profile.nombre} · ${formatRepostDate(item.fecha_repost)}`
                        : `Reposteado por ${profile.nombre}`
                    }
                    onUnreposted={handleUnrepostedFromProfile}
                    onPostUpdated={handlePostUpdated}
                    onPostDeleted={handlePostDeleted}
                  />
                ))}
              </div>
            )
          )}

          {isOwnRoute && activeTab === 'bookmarks' && (
            loadingBookmarks ? (
              <ProfilePostsSkeleton />
            ) : bookmarksError ? (
              <Alert variant='error'>{bookmarksError}</Alert>
            ) : bookmarks.length === 0 ? (
              <div className='profile-empty'>
                <span className='profile-empty__icon' aria-hidden='true'>
                  <Bookmark size={22} />
                </span>
                <h2 className='profile-empty__title'>Sin guardados</h2>
                <p className='profile-empty__text'>
                  Todavía no guardaste ninguna publicación. Usá el ícono de marcador para guardar tus favoritas.
                </p>
              </div>
            ) : (
              <div className='profile-posts-list'>
                {bookmarks.map((item, idx) => (
                  <PostCard
                    key={`bookmark-${item._id}`}
                    post={item.post}
                    viewerPosts={bookmarks.map((b) => b.post).filter(Boolean)}
                    viewerIndex={idx}
                    onUnbookmarked={handleUnbookmarkedFromProfile}
                    onPostUpdated={handlePostUpdated}
                    onPostDeleted={handlePostDeleted}
                  />
                ))}

                {hasMoreBookmarks && (
                  <div className='profile-load-more'>
                    <button
                      type='button'
                      className='profile-load-more__btn'
                      onClick={handleLoadMoreBookmarks}
                      disabled={loadingMoreBookmarks}
                    >
                      {loadingMoreBookmarks ? 'Cargando...' : 'Cargar más guardados'}
                    </button>
                  </div>
                )}
              </div>
            )
          )}

          {activeTab === 'followers' && (
            <div className='profile-connection-section'>
              <div className='profile-connection-header'>
                <h2 className='profile-connection-header__title'>
                  Seguidores <span>({followers.length})</span>
                </h2>
                <button
                  type='button'
                  className='profile-connection-header__back'
                  onClick={() => setActiveTab('posts')}
                >
                  Ver publicaciones
                </button>
              </div>

              {followers.length === 0 ? (
                <div className='profile-empty'>
                  <span className='profile-empty__icon' aria-hidden='true'>
                    <Users size={22} />
                  </span>
                  <h2 className='profile-empty__title'>Sin seguidores</h2>
                  <p className='profile-empty__text'>Todavía no tiene seguidores.</p>
                </div>
              ) : (
                <ul className='profile-user-list'>
                  {followers.map((person) => (
                    <li key={person._id} className='profile-user-item'>
                      <Link to={getProfileLink(person._id)} className='profile-user-link'>
                        <Avatar name={person.nombre} avatarUrl={person.avatar_url} size='md' />
                        <div className='profile-user-meta'>
                          <span className='profile-user-name'>{person.nombre}</span>
                          {person.username && (
                            <span className='profile-user-handle'>@{person.username}</span>
                          )}
                        </div>
                        <ChevronRight size={16} className='profile-user-chevron' aria-hidden='true' />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {activeTab === 'following' && (
            <div className='profile-connection-section'>
              <div className='profile-connection-header'>
                <h2 className='profile-connection-header__title'>
                  Siguiendo <span>({following.length})</span>
                </h2>
                <button
                  type='button'
                  className='profile-connection-header__back'
                  onClick={() => setActiveTab('posts')}
                >
                  Ver publicaciones
                </button>
              </div>

              {following.length === 0 ? (
                <div className='profile-empty'>
                  <span className='profile-empty__icon' aria-hidden='true'>
                    <Users size={22} />
                  </span>
                  <h2 className='profile-empty__title'>Sin seguidos</h2>
                  <p className='profile-empty__text'>Todavía no sigue a ningún usuario.</p>
                </div>
              ) : (
                <ul className='profile-user-list'>
                  {following.map((person) => (
                    <li key={person._id} className='profile-user-item'>
                      <Link to={getProfileLink(person._id)} className='profile-user-link'>
                        <Avatar name={person.nombre} avatarUrl={person.avatar_url} size='md' />
                        <div className='profile-user-meta'>
                          <span className='profile-user-name'>{person.nombre}</span>
                          {person.username && (
                            <span className='profile-user-handle'>@{person.username}</span>
                          )}
                        </div>
                        <ChevronRight size={16} className='profile-user-chevron' aria-hidden='true' />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </>
      )}
      {showReportModal && !isOwnRoute && targetUserId && (
        <ReportModal
          tipoRecurso='user'
          recursoId={targetUserId}
          onClose={() => setShowReportModal(false)}
        />
      )}

      {showBlockConfirm && !isOwnRoute && targetUserId && (
        <div
          className='report-modal-backdrop'
          role='dialog'
          aria-modal='true'
          aria-label='Confirmar bloqueo de usuario'
          onClick={() => !socialActionBusy && setShowBlockConfirm(false)}
        >
          <div className='report-modal-card' onClick={(e) => e.stopPropagation()}>
            <h3>¿Bloquear a {profile?.nombre || 'este usuario'}?</h3>
            <p className='report-modal-muted'>
              No podrán enviarse mensajes, verse en búsquedas ni interactuar en publicaciones. Se eliminará cualquier seguimiento mutuo. Podrás desbloquearlo en cualquier momento desde Configuración.
            </p>
            <div className='report-modal-actions'>
              <button
                type='button'
                className='report-modal-btn'
                disabled={socialActionBusy}
                onClick={() => setShowBlockConfirm(false)}
              >
                Cancelar
              </button>
              <button
                type='button'
                className='report-modal-btn report-modal-btn--primary'
                style={{ background: 'var(--error, #ef4444)' }}
                disabled={socialActionBusy}
                onClick={async () => {
                  setSocialActionBusy(true)
                  setSocialFeedback('')
                  try {
                    await blockUser(targetUserId)
                    invalidateCache(`profile:user:${targetUserId}`)
                    invalidateCache('feed:')
                    setIsFollowing(false)
                    setFollowsMe(false)
                    setPosts([])
                    setProfile((prev) => (prev ? { ...prev, is_blocked_by_me: true } : prev))
                    setShowBlockConfirm(false)
                    setSocialFeedback('Usuario bloqueado. Ya no podrán interactuar.')
                  } catch (err) {
                    setFollowError(err?.message || 'No se pudo bloquear al usuario')
                    setShowBlockConfirm(false)
                  } finally {
                    setSocialActionBusy(false)
                  }
                }}
              >
                {socialActionBusy ? 'Bloqueando...' : 'Bloquear usuario'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showMuteModal && !isOwnRoute && targetUserId && (
        <div
          className='report-modal-backdrop'
          role='dialog'
          aria-modal='true'
          aria-label='Silenciar usuario'
          onClick={() => !socialActionBusy && setShowMuteModal(false)}
        >
          <div className='report-modal-card' onClick={(e) => e.stopPropagation()}>
            <h3>Silenciar a {profile?.nombre || 'este usuario'}</h3>
            <p className='report-modal-muted'>
              Silenciar no notifica al usuario, no elimina tu seguimiento y te permite seguir visitando su perfil.
            </p>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem', fontSize: '0.9rem' }}>
              <input type='checkbox' checked={mutePostsOpt} onChange={(e) => setMutePostsOpt(e.target.checked)} />
              <span>Silenciar publicaciones en mi feed</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem', fontSize: '0.9rem' }}>
              <input type='checkbox' checked={muteNotifsOpt} onChange={(e) => setMuteNotifsOpt(e.target.checked)} />
              <span>Silenciar notificaciones de este usuario</span>
            </label>
            <div className='report-modal-actions'>
              {isMutedByMe && (
                <button
                  type='button'
                  className='report-modal-btn'
                  disabled={socialActionBusy}
                  onClick={async () => {
                    setSocialActionBusy(true)
                    try {
                      await unmuteUser(targetUserId)
                      setIsMutedByMe(false)
                      setShowMuteModal(false)
                      setSocialFeedback('Silencio quitado.')
                      if (typeof refreshUser === 'function') refreshUser({ retryOnFailure: false, force: true })
                    } catch (err) {
                      setFollowError(err?.message || 'No se pudo quitar el silencio')
                    } finally {
                      setSocialActionBusy(false)
                    }
                  }}
                >
                  Quitar silencio
                </button>
              )}
              <button
                type='button'
                className='report-modal-btn'
                disabled={socialActionBusy}
                onClick={() => setShowMuteModal(false)}
              >
                Cancelar
              </button>
              <button
                type='button'
                className='report-modal-btn report-modal-btn--primary'
                disabled={socialActionBusy}
                onClick={async () => {
                  setSocialActionBusy(true)
                  setSocialFeedback('')
                  try {
                    const res = await muteUser(targetUserId, {
                      mute_posts: mutePostsOpt,
                      mute_notifications: muteNotifsOpt
                    })
                    setIsMutedByMe(Boolean(res?.data?.muted))
                    setShowMuteModal(false)
                    setSocialFeedback(res?.data?.muted ? 'Usuario silenciado.' : 'Silencio quitado.')
                    if (typeof refreshUser === 'function') refreshUser({ retryOnFailure: false, force: true })
                  } catch (err) {
                    setFollowError(err?.message || 'No se pudo guardar el silencio')
                  } finally {
                    setSocialActionBusy(false)
                  }
                }}
              >
                {socialActionBusy ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
