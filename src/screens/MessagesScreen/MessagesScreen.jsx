import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { MessageSquare, Search, Users, X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useSocket } from '../../context/SocketContext'
import {
  createOrGetConversation,
  getConversations
} from '../../services/conversationService'
import { searchUsers } from '../../services/userService'
import { fetchWithCache, getCachedData, setCachedData } from '../../utils/memoryCache'
import Avatar from '../../Components/UI/Avatar'
import Alert from '../../Components/Alert/Alert'
import ConversationView from '../../Components/Messages/ConversationView'
import CreateGroupModal from '../../Components/Messages/CreateGroupModal'
import './MessagesScreen.css'

const INBOX_FALLBACK_POLL_MS = 30000
const INBOX_VISIBILITY_COOLDOWN_MS = 10000
const SOCKET_UPDATE_DEBOUNCE_MS = 300
const CONVERSATIONS_CACHE_KEY = 'messages:conversations'

function formatConversationTimestamp(dateString) {
  if (!dateString) return ''
  const date = new Date(dateString)
  if (Number.isNaN(date.getTime())) return ''

  const now = new Date()
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const diffDays = Math.round((startOfToday.getTime() - startOfDate.getTime()) / 86400000)

  if (diffDays === 0) {
    return date.toLocaleTimeString('es-AR', {
      hour: '2-digit',
      minute: '2-digit'
    })
  }
  if (diffDays === 1) {
    return 'Ayer'
  }
  return date.toLocaleDateString('es-AR', {
    day: '2-digit',
    month: 'short'
  })
}

function InboxSkeleton() {
  return (
    <div className='messages-skeleton-list' aria-busy='true' aria-label='Cargando conversaciones'>
      {[0, 1, 2, 3, 4].map((idx) => (
        <div key={idx} className='messages-skeleton-item'>
          <span className='messages-skeleton messages-skeleton--avatar' />
          <div className='messages-skeleton-item__lines'>
            <span className='messages-skeleton messages-skeleton--name' />
            <span className='messages-skeleton messages-skeleton--preview' />
          </div>
        </div>
      ))}
    </div>
  )
}

export default function MessagesScreen() {
  const { user: currentUser } = useAuth()
  const { socket, isConnected, onlineUsers, checkPresence } = useSocket()
  const location = useLocation()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  const cachedConversations = getCachedData(CONVERSATIONS_CACHE_KEY)?.data
  const [conversations, setConversations] = useState(() => cachedConversations ?? [])
  const selectedId = searchParams.get('chat') || null

  const setSelectedId = useCallback(
    (nextId) => {
      if (nextId) {
        setSearchParams({ chat: nextId })
      } else {
        setSearchParams({})
      }
    },
    [setSearchParams]
  )

  // Detecta cambios posteriores en location.state (conversationId u openedConversation desde Profile)
  useEffect(() => {
    const incomingId = location.state?.conversationId
    const openedConv = location.state?.openedConversation
    if (openedConv?._id) {
      Promise.resolve().then(() => {
        setConversations((prev) => {
          const exists = prev.some((c) => c._id === openedConv._id)
          return exists ? prev : [openedConv, ...prev]
        })
      })
    }
    if (!incomingId) return

    navigate(`/messages?chat=${encodeURIComponent(incomingId)}`, { replace: true, state: null })
  }, [location.state?.conversationId, location.state?.openedConversation, navigate])
  const [loading, setLoading] = useState(() => !cachedConversations)
  const [error, setError] = useState(null)

  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState([])
  const [startingChat, setStartingChat] = useState(false)
  const [inboxTab, setInboxTab] = useState('primary')
  const [showCreateGroup, setShowCreateGroup] = useState(false)

  const inboxInFlightRef = useRef(false)
  const lastInboxFetchRef = useRef(0)

  useEffect(() => {
    let isMounted = true
    let socketDebounceTimer = null

    async function fetchInbox(silent, force = false) {
      if (inboxInFlightRef.current) return
      inboxInFlightRef.current = true
      const hasCached = Boolean(getCachedData(CONVERSATIONS_CACHE_KEY)?.data)
      try {
        const list = await fetchWithCache(
          CONVERSATIONS_CACHE_KEY,
          async () => {
            const res = await getConversations()
            return res.data?.conversations ?? []
          },
          { force }
        )
        lastInboxFetchRef.current = Date.now()
        if (isMounted) {
          setConversations(list)
          if (!silent) setError(null)
        }
      } catch (err) {
        if (isMounted && !silent && !hasCached) {
          setError(err.message || 'No se pudieron cargar las conversaciones.')
        }
      } finally {
        inboxInFlightRef.current = false
        if (isMounted && !silent) setLoading(false)
      }
    }

    fetchInbox(false, false)

    // Solo usar polling de respaldo cuando Socket.IO no esta conectado
    const interval = isConnected
      ? null
      : setInterval(() => {
          if (document.visibilityState === 'visible') {
            fetchInbox(true, true)
          }
        }, INBOX_FALLBACK_POLL_MS)

    function handleVisibilityChange() {
      if (
        document.visibilityState === 'visible' &&
        Date.now() - lastInboxFetchRef.current >= INBOX_VISIBILITY_COOLDOWN_MS
      ) {
        fetchInbox(true, true)
      }
    }

    function handleSocketConversationUpdated() {
      if (socketDebounceTimer) clearTimeout(socketDebounceTimer)
      socketDebounceTimer = setTimeout(() => {
        fetchInbox(true, true)
      }, SOCKET_UPDATE_DEBOUNCE_MS)
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)
    if (socket) {
      socket.on('conversation:updated', handleSocketConversationUpdated)
    }

    return () => {
      isMounted = false
      if (interval) clearInterval(interval)
      if (socketDebounceTimer) clearTimeout(socketDebounceTimer)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      if (socket) {
        socket.off('conversation:updated', handleSocketConversationUpdated)
      }
    }
  }, [socket, isConnected])

  // Clave estable de contactos 1:1 para evitar emitir presence:check en cada poll del inbox
  const peerIdsKey = useMemo(() => {
    const seen = new Set()
    for (const conv of conversations) {
      const isGroup =
        conv.tipo === 'group' ||
        (Array.isArray(conv.miembros_grupo) && conv.miembros_grupo.length > 0)
      if (isGroup) continue
      const other = conv.participantes?.find((p) => p._id !== currentUser?._id)
      if (other?._id) {
        seen.add(String(other._id))
      }
    }
    return Array.from(seen).sort().join(',')
  }, [conversations, currentUser?._id])

  // Consulta presencia en línea solo al conectar/reconectar o cuando cambian los contactos 1:1
  useEffect(() => {
    if (!isConnected || !peerIdsKey) return
    checkPresence(peerIdsKey.split(','))
  }, [isConnected, peerIdsKey, checkPresence])

  // Busqueda de usuarios para iniciar conversacion
  useEffect(() => {
    const trimmed = searchQuery.trim()
    if (!trimmed) return

    let cancelled = false
    const timer = setTimeout(async () => {
      try {
        const res = await searchUsers(trimmed, 6)
        if (cancelled) return
        const filtered = (res.data?.users ?? []).filter(
          (u) => u._id !== currentUser?._id
        )
        setSearchResults(filtered)
      } catch {
        if (!cancelled) setSearchResults([])
      }
    }, 250)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [searchQuery, currentUser?._id])

  async function handleStartConversation(targetUser) {
    if (startingChat || !targetUser?._id || targetUser._id === currentUser?._id) return

    try {
      setStartingChat(true)
      setError(null)
      const res = await createOrGetConversation(targetUser._id)
      const conv = res.data?.conversation
      if (conv) {
        setConversations((prev) => {
          const exists = prev.some((c) => c._id === conv._id)
          return exists ? prev : [conv, ...prev]
        })
        setSelectedId(conv._id)
        setSearchQuery('')
        setSearchResults([])
      }
    } catch (err) {
      setError(err.message || 'No se pudo iniciar la conversación.')
    } finally {
      setStartingChat(false)
    }
  }

  const handleConversationActivity = useCallback((conversationId, previewText) => {
    const nowIso = new Date().toISOString()
    setConversations((prev) => {
      const updated = prev.map((c) =>
        c._id === conversationId
          ? { ...c, ultimo_mensaje: previewText, ultima_actualizacion: nowIso }
          : c
      )
      return updated.sort(
        (a, b) =>
          new Date(b.ultima_actualizacion).getTime() -
          new Date(a.ultima_actualizacion).getTime()
      )
    })
  }, [])

  const handleConversationRead = useCallback((conversationId) => {
    setConversations((prev) => {
      const next = prev.map((c) => (c._id === conversationId ? { ...c, unread_count: 0 } : c))
      setCachedData(CONVERSATIONS_CACHE_KEY, next)
      return next
    })
  }, [])

  const receivedRequests = useMemo(
    () =>
      conversations.filter(
        (c) =>
          c.estado === 'pending' &&
          String(c.solicitada_por) !== String(currentUser?._id)
      ),
    [conversations, currentUser?._id]
  )
  const primaryConversations = useMemo(
    () =>
      conversations.filter(
        (c) =>
          c.estado !== 'pending' ||
          String(c.solicitada_por) === String(currentUser?._id)
      ),
    [conversations, currentUser?._id]
  )

  const normalizedQuery = searchQuery.trim().toLowerCase()
  const displayedConversations = useMemo(() => {
    const base = inboxTab === 'requests' ? receivedRequests : primaryConversations
    if (!normalizedQuery) return base

    return base.filter((conv) => {
      const isGroup =
        conv.tipo === 'group' ||
        (Array.isArray(conv.miembros_grupo) && conv.miembros_grupo.length > 0)
      if (isGroup) {
        return (
          (conv.nombre || '').toLowerCase().includes(normalizedQuery) ||
          (conv.ultimo_mensaje || '').toLowerCase().includes(normalizedQuery)
        )
      }
      const other = conv.participantes?.find((p) => p._id !== currentUser?._id)
      return (
        (other?.nombre || '').toLowerCase().includes(normalizedQuery) ||
        (other?.username || '').toLowerCase().includes(normalizedQuery) ||
        (conv.ultimo_mensaje || '').toLowerCase().includes(normalizedQuery)
      )
    })
  }, [inboxTab, receivedRequests, primaryConversations, normalizedQuery, currentUser?._id])

  const selectedConversation =
    conversations.find((c) => c._id === selectedId) || null

  return (
    <section className='messages-page'>
      <div
        className={`messages-shell${selectedConversation ? ' messages-shell--chat-open' : ''}`}
      >
        <aside className='messages-inbox'>
          <header className='messages-inbox__header'>
            <div className='messages-inbox__title-row'>
              <h1 className='messages-inbox__title'>Mensajes</h1>
              <button
                type='button'
                className='messages-new-group-btn'
                onClick={() => setShowCreateGroup(true)}
                aria-label='Crear grupo'
              >
                <Users size={14} />
                <span>Nuevo grupo</span>
              </button>
            </div>

            <div className='messages-search'>
              <Search size={15} className='messages-search__icon' aria-hidden='true' />
              <input
                id='messages-user-search'
                name='messages_user_search'
                type='search'
                className='messages-search__input'
                placeholder='Buscar chat o usuario...'
                value={searchQuery}
                onChange={(e) => {
                  const val = e.target.value
                  setSearchQuery(val)
                  if (!val.trim()) setSearchResults([])
                }}
                aria-label='Buscar conversación o usuario para chatear'
              />
              {searchQuery && (
                <button
                  type='button'
                  className='messages-search__clear'
                  onClick={() => {
                    setSearchQuery('')
                    setSearchResults([])
                  }}
                  aria-label='Limpiar búsqueda'
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {searchQuery.trim() && (
              <div className='messages-search-results'>
                <span className='messages-search-results__label'>Personas en LOOP</span>
                {searchResults.length === 0 ? (
                  <p className='messages-search-results__empty'>
                    Sin usuarios encontrados.
                  </p>
                ) : (
                  searchResults.map((u) => (
                    <button
                      key={u._id}
                      type='button'
                      className='messages-search-results__item'
                      onClick={() => handleStartConversation(u)}
                      disabled={startingChat}
                    >
                      <Avatar name={u.nombre} avatarUrl={u.avatar_url} size='sm' />
                      <div className='messages-search-results__meta'>
                        <span className='messages-search-results__name'>{u.nombre}</span>
                        {u.username && (
                          <span className='messages-search-results__username'>
                            @{u.username}
                          </span>
                        )}
                      </div>
                    </button>
                  ))
                )}
              </div>
            )}

            <div className='messages-tabs' role='tablist' aria-label='Bandejas de mensajes'>
              <button
                type='button'
                role='tab'
                aria-selected={inboxTab === 'primary'}
                className={`messages-tab${inboxTab === 'primary' ? ' messages-tab--active' : ''}`}
                onClick={() => setInboxTab('primary')}
              >
                <span>Principal</span>
              </button>
              <button
                type='button'
                role='tab'
                aria-selected={inboxTab === 'requests'}
                className={`messages-tab${inboxTab === 'requests' ? ' messages-tab--active' : ''}`}
                onClick={() => setInboxTab('requests')}
              >
                <span>Solicitudes</span>
                {receivedRequests.length > 0 && (
                  <span className='messages-tab__badge'>{receivedRequests.length}</span>
                )}
              </button>
            </div>
          </header>

          {error && (
            <div className='messages-inbox__error'>
              <Alert variant='error'>{error}</Alert>
            </div>
          )}

          {loading ? (
            <InboxSkeleton />
          ) : displayedConversations.length === 0 ? (
            <div className='messages-inbox__empty'>
              <span className='messages-inbox__empty-icon' aria-hidden='true'>
                <MessageSquare size={22} />
              </span>
              <p className='messages-inbox__empty-title'>
                {normalizedQuery
                  ? 'Sin coincidencias'
                  : inboxTab === 'requests'
                    ? 'Sin solicitudes'
                    : 'Sin conversaciones'}
              </p>
              <p className='messages-inbox__empty-text'>
                {normalizedQuery
                  ? 'No encontramos conversaciones que coincidan con tu búsqueda.'
                  : inboxTab === 'requests'
                    ? 'No tenés solicitudes de mensajes pendientes.'
                    : 'Todavía no tenés conversaciones. Buscá un usuario arriba para empezar.'}
              </p>
            </div>
          ) : (
            <ul className='messages-list'>
              {displayedConversations.map((conv) => {
                const isGroup =
                  conv.tipo === 'group' ||
                  (Array.isArray(conv.miembros_grupo) && conv.miembros_grupo.length > 0)
                const other = !isGroup
                  ? conv.participantes?.find((p) => p._id !== currentUser?._id)
                  : null
                const isActive = conv._id === selectedId
                const unreadCount = conv.unread_count ?? 0
                const isOnline = Boolean(!isGroup && other?._id && onlineUsers[String(other._id)]?.online)

                return (
                  <li key={conv._id}>
                    <button
                      type='button'
                      className={`messages-list__item${isActive ? ' messages-list__item--active' : ''}${unreadCount > 0 ? ' messages-list__item--unread' : ''}`}
                      onClick={() => setSelectedId(conv._id)}
                    >
                      <span className='messages-list__avatar-wrap'>
                        {isGroup ? (
                          conv.imagen_url ? (
                            <Avatar name={conv.nombre || 'Grupo'} avatarUrl={conv.imagen_url} size='md' />
                          ) : (
                            <span className='group-avatar-fallback group-avatar-fallback--md' aria-hidden='true'>
                              <Users size={18} />
                            </span>
                          )
                        ) : (
                          <Avatar
                            name={other?.nombre || 'Usuario'}
                            avatarUrl={other?.avatar_url}
                            size='md'
                          />
                        )}
                        {isOnline && (
                          <span
                            className='messages-presence-dot'
                            aria-label='En línea'
                            title='En línea'
                          />
                        )}
                      </span>

                      <div className='messages-list__meta'>
                        <div className='messages-list__top'>
                          <span className='messages-list__name'>
                            {isGroup ? conv.nombre || 'Grupo' : other?.nombre || 'Usuario'}
                          </span>
                          <time className='messages-list__date'>
                            {formatConversationTimestamp(conv.ultima_actualizacion)}
                          </time>
                        </div>

                        {isGroup ? (
                          <span className='messages-list__username'>
                            Grupo · {conv.participantes?.length || 0} miembros
                          </span>
                        ) : (
                          other?.username && (
                            <span className='messages-list__username'>@{other.username}</span>
                          )
                        )}

                        <div className='messages-list__bottom'>
                          <span className='messages-list__preview'>
                            {conv.ultimo_mensaje || 'Sin mensajes todavía'}
                          </span>
                          {unreadCount > 0 && (
                            <span className='messages-list__badge'>
                              {unreadCount > 99 ? '99+' : unreadCount}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </aside>

        <div className='messages-chat-pane'>
          {selectedConversation ? (
            <ConversationView
              conversation={selectedConversation}
              onBack={() => setSelectedId(null)}
              onConversationActivity={handleConversationActivity}
              onConversationRead={handleConversationRead}
              onRequestAccepted={(acceptedConv) => {
                setConversations((prev) => {
                  const next = prev.map((c) =>
                    c._id === acceptedConv._id ? { ...c, ...acceptedConv, estado: 'accepted', solicitada_por: null } : c
                  )
                  setCachedData(CONVERSATIONS_CACHE_KEY, next)
                  return next
                })
                setInboxTab('primary')
              }}
              onRequestDeleted={(deletedId) => {
                setConversations((prev) => {
                  const next = prev.filter((c) => c._id !== deletedId)
                  setCachedData(CONVERSATIONS_CACHE_KEY, next)
                  return next
                })
                setSelectedId(null)
              }}
              onConversationDeleted={(deletedId) => {
                setConversations((prev) => {
                  const next = prev.filter((c) => c._id !== deletedId)
                  setCachedData(CONVERSATIONS_CACHE_KEY, next)
                  return next
                })
                setSelectedId(null)
              }}
              onConversationMuted={(convId, muted) => {
                setConversations((prev) => {
                  const next = prev.map((c) => (c._id === convId ? { ...c, is_muted: muted } : c))
                  setCachedData(CONVERSATIONS_CACHE_KEY, next)
                  return next
                })
              }}
              onGroupUpdated={(updatedGroup) => {
                setConversations((prev) => {
                  const next = prev.map((c) =>
                    c._id === updatedGroup._id ? { ...c, ...updatedGroup } : c
                  )
                  setCachedData(CONVERSATIONS_CACHE_KEY, next)
                  return next
                })
              }}
              onGroupLeft={(leftId) => {
                setConversations((prev) => {
                  const next = prev.filter((c) => c._id !== leftId)
                  setCachedData(CONVERSATIONS_CACHE_KEY, next)
                  return next
                })
                setSelectedId(null)
              }}
            />
          ) : (
            <div className='messages-placeholder'>
              <span className='messages-placeholder__icon' aria-hidden='true'>
                <MessageSquare size={28} />
              </span>
              <h2 className='messages-placeholder__title'>Tus mensajes en LOOP</h2>
              <p className='messages-placeholder__text'>
                Seleccioná una conversación de la lista o buscá un usuario para empezar a chatear en tiempo real.
              </p>
            </div>
          )}
        </div>
      </div>

      {showCreateGroup && (
        <CreateGroupModal
          onClose={() => setShowCreateGroup(false)}
          onGroupCreated={(newGroup) => {
            setConversations((prev) => {
              const next = [newGroup, ...prev]
              setCachedData(CONVERSATIONS_CACHE_KEY, next)
              return next
            })
            setInboxTab('primary')
            setSelectedId(newGroup._id)
          }}
        />
      )}
    </section>
  )
}
