import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { ArrowLeft, Bell, BellOff, Check, CheckCheck, ChevronDown, Copy, Flag, Forward, Info, MoreVertical, Reply, Send, ShieldBan, Trash2, User, Users, X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useSocket } from '../../context/SocketContext'
import { useNotifications } from '../../context/NotificationContext'
import { useUnreadMessages } from '../../context/UnreadMessagesContext'
import { getCacheEpoch, invalidateCache } from '../../utils/memoryCache'
import { clearDraft, getDraft, setDraft } from '../../utils/draftStorage'
import { getAuthToken } from '../../services/apiClient'
import {
  acceptConversationRequest,
  clearActiveConversation,
  deleteConversation,
  deleteConversationRequest,
  deleteMessage,
  getConversationMessages,
  markConversationAsRead,
  sendMessage,
  setActiveConversation,
  toggleMuteConversation
} from '../../services/conversationService'
import { blockUser } from '../../services/moderationService'
import Avatar from '../UI/Avatar'
import EmojiPicker from '../UI/EmojiPicker'
import { insertEmojiAtCursor } from '../../utils/emojiUtils'
import GroupInfoModal from './GroupInfoModal'
import ForwardMessageModal from './ForwardMessageModal'
import ReportModal from '../Moderation/ReportModal'
import Alert from '../Alert/Alert'
import './ConversationView.css'

const PAGE_LIMIT = 30
const POLL_INTERVAL_MS = 6000
const HEARTBEAT_INTERVAL_MS = 10000
const MAX_MESSAGE_LENGTH = 2000

function isMobileSafari() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false
  const ua = navigator.userAgent || ''
  const isIOSDevice =
    /iP(hone|od|ad)/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const isSafariBrowser =
    /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|Chrome|Android/i.test(ua)
  const isCoarsePointer =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches
  const isWebKitTouch =
    typeof window.CSS !== 'undefined' &&
    typeof window.CSS.supports === 'function' &&
    window.CSS.supports('-webkit-touch-callout', 'none')

  return isIOSDevice && isSafariBrowser && isCoarsePointer && isWebKitTouch
}

function formatTime(dateString) {
  if (!dateString) return ''
  return new Date(dateString).toLocaleTimeString('es-AR', {
    hour: '2-digit',
    minute: '2-digit'
  })
}

function getDateKey(dateString) {
  if (!dateString) return ''
  const d = new Date(dateString)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
}

function formatDateSeparator(dateString) {
  if (!dateString) return ''
  const date = new Date(dateString)
  if (Number.isNaN(date.getTime())) return ''

  const now = new Date()
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const diffDays = Math.round((startOfToday.getTime() - startOfDate.getTime()) / 86400000)

  if (diffDays === 0) return 'Hoy'
  if (diffDays === 1) return 'Ayer'

  const sameYear = date.getFullYear() === now.getFullYear()
  return date.toLocaleDateString('es-AR', {
    day: 'numeric',
    month: 'long',
    ...(sameYear ? {} : { year: 'numeric' })
  })
}

function ChatMessagesSkeleton() {
  return (
    <div className='chat-skeleton-list' aria-busy='true' aria-label='Cargando mensajes'>
      <div className='chat-skeleton-row'>
        <span className='chat-skeleton chat-skeleton--bubble-md' />
      </div>
      <div className='chat-skeleton-row chat-skeleton-row--mine'>
        <span className='chat-skeleton chat-skeleton--bubble-lg' />
      </div>
      <div className='chat-skeleton-row'>
        <span className='chat-skeleton chat-skeleton--bubble-sm' />
      </div>
      <div className='chat-skeleton-row chat-skeleton-row--mine'>
        <span className='chat-skeleton chat-skeleton--bubble-md' />
      </div>
    </div>
  )
}

function formatSystemEventText(msg) {
  const actor = msg.fk_id_remitente?.nombre || 'Un usuario'
  const target = msg.fk_id_usuario_objetivo?.nombre || 'un participante'

  switch (msg.evento_sistema) {
    case 'group_created':
      return `${actor} creo el grupo`
    case 'member_added':
      return `${actor} agrego a ${target}`
    case 'member_removed':
      return `${actor} elimino a ${target}`
    case 'member_left':
      return `${actor} abandono el grupo`
    case 'group_renamed':
      return `${actor} cambio el nombre del grupo`
    case 'group_image_updated':
      return `${actor} cambio la imagen del grupo`
    case 'admin_assigned':
      return `${actor} nombro administrador a ${target}`
    case 'admin_removed':
      return `${actor} quito el rol de administrador a ${target}`
    case 'owner_changed':
      return `${actor} ahora es el propietario del grupo`
    default:
      return msg.contenido || 'Evento del grupo'
  }
}

function sortMessagesChronologically(list) {
  return [...list].sort((a, b) => {
    const diff = new Date(a.fecha_creacion).getTime() - new Date(b.fecha_creacion).getTime()
    if (diff !== 0) return diff
    return String(a._id).localeCompare(String(b._id))
  })
}

function mergeMessagesUnique(existing, incoming) {
  const map = new Map()
  for (const m of existing) map.set(m._id, m)
  for (const m of incoming) map.set(m._id, m)
  return sortMessagesChronologically(Array.from(map.values()))
}

function reconcilePolledMessages(existing, polledMessages, { isCompleteConversation, total }) {
  if (total === 0) return []
  if (isCompleteConversation) {
    return mergeMessagesUnique([], polledMessages)
  }
  if (polledMessages.length === 0) {
    return existing
  }

  const sortedPolled = sortMessagesChronologically(polledMessages)
  const windowStartMsg = sortedPolled[0]
  const windowStartTime = new Date(windowStartMsg.fecha_creacion).getTime()
  const windowStartId = String(windowStartMsg._id)

  // Conservamos el historial anterior a la ventana consultada (desempatando por _id
  // para evitar perder mensajes con el mismo milisegundo) y reconciliamos eliminados.
  const keptOlder = existing.filter((m) => {
    const t = new Date(m.fecha_creacion).getTime()
    if (t < windowStartTime) return true
    if (t === windowStartTime) {
      return String(m._id) < windowStartId
    }
    return false
  })

  return mergeMessagesUnique(keptOlder, sortedPolled)
}

export default function ConversationView({
  conversation,
  onBack,
  onConversationActivity,
  onConversationRead,
  onRequestAccepted,
  onRequestDeleted,
  onGroupUpdated,
  onGroupLeft,
  onConversationDeleted,
  onConversationMuted
}) {
  const { user: currentUser } = useAuth()
  const { socket, isConnected, onlineUsers, checkPresence } = useSocket()
  const [typingUsers, setTypingUsers] = useState({})
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false)
  const [isConvMuted, setIsConvMuted] = useState(Boolean(conversation?.is_muted))
  const [confirmAction, setConfirmAction] = useState(null) // 'block' | 'delete' | null
  const [actionBusy, setActionBusy] = useState(false)
  const [reportTarget, setReportTarget] = useState(null) // { tipo, id } | null
  const headerMenuRef = useRef(null)
  const typingTimeoutRef = useRef(null)
  const { setUnreadCount } = useNotifications()
  const { setUnreadMessagesCount } = useUnreadMessages()
  const listRef = useRef(null)
  const messagesContentRef = useRef(null)
  const inputRef = useRef(null)
  const latestPageRef = useRef(1)
  const pollingInFlightRef = useRef(false)
  const activeConversationIdRef = useRef(conversation?._id || null)
  const pendingInitialScrollRef = useRef(true)
  const lastMessageIdRef = useRef(null)
  const isNearBottomRef = useRef(true)
  const forceScrollBottomRef = useRef(false)
  const pendingScrollRestoreRef = useRef(null)
  const onConversationReadRef = useRef(onConversationRead)
  const onConversationActivityRef = useRef(onConversationActivity)

  useEffect(() => {
    onConversationReadRef.current = onConversationRead
  }, [onConversationRead])

  useEffect(() => {
    onConversationActivityRef.current = onConversationActivity
  }, [onConversationActivity])

  const [messages, setMessages] = useState([])
  const [newMessagesCount, setNewMessagesCount] = useState(0)
  const [oldestLoadedPage, setOldestLoadedPage] = useState(1)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState(null)

  const [text, setText] = useState(() =>
    getDraft(currentUser?._id, 'chat', conversation?._id)
  )
  const textRef = useRef(text)
  const activeDraftTargetRef = useRef({
    userId: currentUser?._id || null,
    convId: conversation?._id || null
  })
  const draftTimerRef = useRef(null)
  const [sending, setSending] = useState(false)

  useEffect(() => {
    textRef.current = text
  }, [text])

  // Restaurar borrador al cambiar de conversacion o usuario, protegiendo contra logout (epoch) y cambios rapidos
  useEffect(() => {
    let cancelled = false
    const userId = currentUser?._id || null
    const convId = conversation?._id || null
    const effectEpoch = getCacheEpoch()

    if (!userId || !convId) {
      activeDraftTargetRef.current = { userId: null, convId: null }
      textRef.current = ''
      Promise.resolve().then(() => {
        if (!cancelled) setText('')
      })
      return () => {
        cancelled = true
      }
    }

    const restored = getDraft(userId, 'chat', convId)
    activeDraftTargetRef.current = { userId, convId }
    textRef.current = restored

    Promise.resolve().then(() => {
      if (!cancelled) setText(restored)
    })

    return () => {
      cancelled = true
      if (draftTimerRef.current) {
        clearTimeout(draftTimerRef.current)
        draftTimerRef.current = null
      }
      if (
        effectEpoch === getCacheEpoch() &&
        activeDraftTargetRef.current.userId === userId &&
        activeDraftTargetRef.current.convId === convId
      ) {
        setDraft(userId, 'chat', convId, textRef.current, { expectedEpoch: effectEpoch })
      }
    }
  }, [currentUser?._id, conversation?._id])

  // Guardar borrador con debounce mientras el usuario escribe (sin escribir en cada pulsacion)
  useEffect(() => {
    const userId = currentUser?._id || null
    const convId = conversation?._id || null
    if (!userId || !convId) return undefined
    const debounceEpoch = getCacheEpoch()
    if (draftTimerRef.current) clearTimeout(draftTimerRef.current)
    draftTimerRef.current = setTimeout(() => {
      draftTimerRef.current = null
      if (
        activeDraftTargetRef.current.userId === userId &&
        activeDraftTargetRef.current.convId === convId
      ) {
        setDraft(userId, 'chat', convId, text, { expectedEpoch: debounceEpoch })
      }
    }, 350)
    return () => {
      if (draftTimerRef.current) {
        clearTimeout(draftTimerRef.current)
        draftTimerRef.current = null
      }
    }
  }, [text, currentUser?._id, conversation?._id])
  const [confirmDeleteId, setConfirmDeleteId] = useState(null)
  const [deletingId, setDeletingId] = useState(null)
  const [showGroupInfo, setShowGroupInfo] = useState(false)
  const [replyingTo, setReplyingTo] = useState(null)
  const [forwardingMsg, setForwardingMsg] = useState(null)
  const [contextMenu, setContextMenu] = useState(null)
  const [highlightedId, setHighlightedId] = useState(null)
  const [copyToast, setCopyToast] = useState(null)
  const longPressTimerRef = useRef(null)
  const copyToastTimerRef = useRef(null)
  const highlightTimerRef = useRef(null)
  const touchStartPosRef = useRef({ x: 0, y: 0 })

  useEffect(() => {
    return () => {
      if (copyToastTimerRef.current) clearTimeout(copyToastTimerRef.current)
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current)
    }
  }, [])

  // Autoajuste suave de altura del composer segun el texto (hasta 120px)
  // Si esta vacio o el formulario esta oculto (scrollHeight === 0), limpia el inline height para evitar colapsar el input
  useEffect(() => {
    const el = inputRef.current
    if (!el) return
    if (!text) {
      el.style.height = ''
      return
    }
    el.style.height = 'auto'
    if (el.scrollHeight > 0) {
      el.style.height = `${Math.min(el.scrollHeight, 120)}px`
    } else {
      el.style.height = ''
    }
  }, [text])
  const isGroup =
    conversation?.tipo === 'group' ||
    (Array.isArray(conversation?.miembros_grupo) && conversation.miembros_grupo.length > 0)

  const otherUser = conversation?.participantes?.find(
    (p) => p._id !== currentUser?._id
  )

  useEffect(() => {
    const root = document.documentElement
    root.classList.add('chat-route-active')

    // Bandera diagnostica temporal (?diag=no-kb-js | ?diag=no-height | ?diag=no-class | ?diag=no-autoscroll)
    const diagParam =
      typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('diag')
        : null
    const diagNoKbJs = diagParam === 'no-kb-js'
    const diagNoHeight = diagParam === 'no-height'
    const diagNoClass = diagParam === 'no-class'
    const diagNoAutoscroll = diagParam === 'no-autoscroll'

    if (diagNoKbJs || isMobileSafari()) {
      return () => {
        root.style.removeProperty('--chat-viewport-height')
        root.style.removeProperty('--chat-viewport-top')
        root.classList.remove('chat-keyboard-open')
        root.classList.remove('chat-route-active')
      }
    }

    const vv = window.visualViewport
    let rafId = null
    let baselineHeight = Math.max(window.innerHeight, vv ? vv.height : 0)
    let wasKeyboardOpen = false

    function isComposerFocused() {
      return Boolean(inputRef.current && document.activeElement === inputRef.current)
    }

    function applyViewport() {
      rafId = null
      const focused = isComposerFocused()
      const currentHeight = vv ? vv.height : window.innerHeight

      if (!focused && currentHeight > baselineHeight) {
        baselineHeight = currentHeight
      }

      const heightDelta = baselineHeight - currentHeight
      const keyboardOpen = focused || heightDelta > 100

      if (!diagNoHeight) {
        if (keyboardOpen) {
          root.style.setProperty('--chat-viewport-height', `${Math.round(currentHeight)}px`)
          const offsetTop = vv ? Math.max(0, Math.round(vv.offsetTop)) : 0
          root.style.setProperty('--chat-viewport-top', `${offsetTop}px`)
        } else {
          root.style.removeProperty('--chat-viewport-height')
          root.style.removeProperty('--chat-viewport-top')
        }
      }

      if (!diagNoClass) {
        root.classList.toggle('chat-keyboard-open', keyboardOpen)
      }

      if (!diagNoAutoscroll && keyboardOpen && !wasKeyboardOpen && listRef.current) {
        const container = listRef.current
        const distanceFromBottom =
          container.scrollHeight - container.scrollTop - container.clientHeight
        if (distanceFromBottom < 140) {
          container.scrollTop = container.scrollHeight
        }
      }

      wasKeyboardOpen = keyboardOpen
    }

    function scheduleSync() {
      if (rafId !== null) return
      rafId = requestAnimationFrame(applyViewport)
    }

    function handleFocusChange() {
      scheduleSync()
    }

    function handleOrientationChange() {
      baselineHeight = Math.max(window.innerHeight, vv ? vv.height : 0)
      scheduleSync()
    }

    applyViewport()
    if (vv) {
      vv.addEventListener('resize', scheduleSync)
    }
    window.addEventListener('orientationchange', handleOrientationChange)
    document.addEventListener('focusin', handleFocusChange)
    document.addEventListener('focusout', handleFocusChange)

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId)
      if (vv) {
        vv.removeEventListener('resize', scheduleSync)
      }
      window.removeEventListener('orientationchange', handleOrientationChange)
      document.removeEventListener('focusin', handleFocusChange)
      document.removeEventListener('focusout', handleFocusChange)
      root.style.removeProperty('--chat-viewport-height')
      root.style.removeProperty('--chat-viewport-top')
      root.classList.remove('chat-keyboard-open')
      root.classList.remove('chat-route-active')
    }
  }, [])

  const scrollToBottom = useCallback(() => {
    const apply = () => {
      if (listRef.current) {
        listRef.current.scrollTop = listRef.current.scrollHeight
        isNearBottomRef.current = true
      }
    }
    apply()
    requestAnimationFrame(apply)
  }, [])

  // Mantiene el scroll al fondo si el teclado virtual o el contenido (imagenes/multilinea) cambia de altura
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return
    const listEl = listRef.current
    const contentEl = messagesContentRef.current
    if (!listEl) return

    const observer = new ResizeObserver(() => {
      if (pendingScrollRestoreRef.current) return
      if (isNearBottomRef.current || forceScrollBottomRef.current) {
        listEl.scrollTop = listEl.scrollHeight
      }
    })

    observer.observe(listEl)
    if (contentEl) {
      observer.observe(contentEl)
    }

    return () => {
      observer.disconnect()
    }
  }, [conversation?._id, loading])

  // Carga inicial al cambiar de conversacion
  useEffect(() => {
    const conversationId = conversation?._id
    activeConversationIdRef.current = conversationId || null
    pollingInFlightRef.current = false
    pendingInitialScrollRef.current = true
    pendingScrollRestoreRef.current = null
    lastMessageIdRef.current = null
    isNearBottomRef.current = true
    forceScrollBottomRef.current = false

    if (!conversationId) return

    let isMounted = true

    async function loadInitial() {
      try {
        setLoading(true)
        setError(null)
        setConfirmDeleteId(null)
        setNewMessagesCount(0)
        setMessages([])
        setHasMore(false)
        setOldestLoadedPage(1)
        latestPageRef.current = 1

        const firstRes = await getConversationMessages(conversationId, {
          page: 1,
          limit: PAGE_LIMIT
        })
        if (!isMounted || activeConversationIdRef.current !== conversationId) return

        const total = firstRes.data?.pagination?.total ?? 0
        const lastPage = Math.max(1, Math.ceil(total / PAGE_LIMIT))

        if (lastPage > 1) {
          const lastRes = await getConversationMessages(conversationId, {
            page: lastPage,
            limit: PAGE_LIMIT
          })
          if (!isMounted || activeConversationIdRef.current !== conversationId) return
          setMessages(sortMessagesChronologically(lastRes.data?.messages ?? []))
          setOldestLoadedPage(lastPage)
          latestPageRef.current = lastPage
          setHasMore(true)
        } else {
          setMessages(sortMessagesChronologically(firstRes.data?.messages ?? []))
          setOldestLoadedPage(1)
          latestPageRef.current = 1
          setHasMore(false)
        }
        // Marcar como leidos los mensajes recibidos de esta conversacion
        markConversationAsRead(conversationId)
          .then((readRes) => {
            if (isMounted && activeConversationIdRef.current === conversationId) {
              setUnreadMessagesCount(readRes.data?.unread_count ?? 0)
              if (typeof readRes.data?.notifications_unread_count === 'number') {
                setUnreadCount(readRes.data.notifications_unread_count)
                invalidateCache('notifications:list')
              }
              if (onConversationReadRef.current) onConversationReadRef.current(conversationId)
            }
          })
          .catch(() => {
            // Silencioso
          })
      } catch (err) {
        if (isMounted && activeConversationIdRef.current === conversationId) {
          setError(err.message || 'No se pudieron cargar los mensajes.')
        }
      } finally {
        if (isMounted && activeConversationIdRef.current === conversationId) {
          setLoading(false)
        }
      }
    }

    loadInitial()

    return () => {
      isMounted = false
    }
  }, [conversation?._id, setUnreadMessagesCount, setUnreadCount])

  // Posiciona en el ultimo mensaje al abrir un chat, preserva posicion al paginar arriba
  // y acompaña mensajes nuevos solo si el usuario envio o esta cerca del final
  useLayoutEffect(() => {
    if (loading) return

    const container = listRef.current
    if (pendingScrollRestoreRef.current && container) {
      const { prevScrollHeight, prevScrollTop } = pendingScrollRestoreRef.current
      pendingScrollRestoreRef.current = null
      container.scrollTop = container.scrollHeight - prevScrollHeight + prevScrollTop
      return
    }

    const newestMsg = messages.length > 0 ? messages[messages.length - 1] : null
    const newestId = newestMsg?._id || null

    if (pendingInitialScrollRef.current) {
      pendingInitialScrollRef.current = false
      lastMessageIdRef.current = newestId
      scrollToBottom()
      return
    }

    if (newestId && newestId !== lastMessageIdRef.current) {
      lastMessageIdRef.current = newestId
      if (forceScrollBottomRef.current) {
        forceScrollBottomRef.current = false
        scrollToBottom()
        return
      }
      if (isNearBottomRef.current) {
        scrollToBottom()
      }
    } else if (forceScrollBottomRef.current) {
      forceScrollBottomRef.current = false
      scrollToBottom()
    }
  }, [loading, messages, scrollToBottom])

  // Suscripcion en tiempo real con Socket.IO (join/leave + message:new / message:deleted / conversation:read)
  useEffect(() => {
    const conversationId = conversation?._id
    if (!conversationId || !socket || !isConnected) return

    socket.emit('conversation:join', conversationId)
    if (otherUser?._id) {
      checkPresence([otherUser._id])
    }

    const handleNewMessage = (payload) => {
      if (!payload?.message || String(payload.conversation_id) !== String(conversationId)) return
      setMessages((prev) => mergeMessagesUnique(prev, [payload.message]))
      const senderId = String(payload.message.fk_id_remitente?._id || payload.message.fk_id_remitente || '')
      if (senderId && senderId !== String(currentUser?._id)) {
        if (!isNearBottomRef.current) {
          setNewMessagesCount((prev) => prev + 1)
        }
        if (document.visibilityState === 'visible') {
          markConversationAsRead(conversationId).catch(() => {})
        }
      }
    }

    const handleDeletedMessage = (payload) => {
      if (!payload?.message_id || String(payload.conversation_id) !== String(conversationId)) return
      setMessages((prev) => prev.filter((m) => String(m._id) !== String(payload.message_id)))
    }

    const handleRead = (payload) => {
      if (!payload?.user_id || String(payload.conversation_id) !== String(conversationId)) return
      const readerId = String(payload.user_id)
      setMessages((prev) =>
        prev.map((m) => {
          const readBy = Array.isArray(m.leido_por) ? m.leido_por.map(String) : []
          if (readBy.includes(readerId)) return m
          return { ...m, leido_por: [...(m.leido_por || []), readerId] }
        })
      )
    }

    const handleTypingStart = (payload) => {
      if (!payload?.user_id || String(payload.conversation_id) !== String(conversationId)) return
      if (String(payload.user_id) === String(currentUser?._id)) return
      setTypingUsers((prev) => ({ ...prev, [String(payload.user_id)]: payload.name || 'Alguien' }))
    }

    const handleTypingStop = (payload) => {
      if (!payload?.user_id || String(payload.conversation_id) !== String(conversationId)) return
      setTypingUsers((prev) => {
        if (!prev[String(payload.user_id)]) return prev
        const next = { ...prev }
        delete next[String(payload.user_id)]
        return next
      })
    }

    socket.on('message:new', handleNewMessage)
    socket.on('message:deleted', handleDeletedMessage)
    socket.on('conversation:read', handleRead)
    socket.on('typing:start', handleTypingStart)
    socket.on('typing:stop', handleTypingStop)

    return () => {
      socket.emit('conversation:leave', conversationId)
      socket.off('message:new', handleNewMessage)
      socket.off('message:deleted', handleDeletedMessage)
      socket.off('conversation:read', handleRead)
      socket.off('typing:start', handleTypingStart)
      socket.off('typing:stop', handleTypingStop)
      setTypingUsers({})
    }
  }, [conversation?._id, socket, isConnected, currentUser?._id, checkPresence, otherUser?._id])

  // Polling periodico de mensajes recientes cuando la pestaña esta visible (pausa automatica si Socket.IO esta conectado)
  useEffect(() => {
    const conversationId = conversation?._id
    if (!conversationId || isConnected) return

    let isMounted = true

    const pollLatest = async () => {
      if (document.visibilityState !== 'visible') return
      if (pollingInFlightRef.current) return
      if (activeConversationIdRef.current !== conversationId) return

      pollingInFlightRef.current = true
      try {
        const targetPage = latestPageRef.current
        const res = await getConversationMessages(conversationId, {
          page: targetPage,
          limit: PAGE_LIMIT
        })
        if (!isMounted || activeConversationIdRef.current !== conversationId) return

        const total = res.data?.pagination?.total ?? 0
        const serverLastPage = Math.max(1, Math.ceil(total / PAGE_LIMIT))
        let polledMessages = res.data?.messages ?? []

        if (serverLastPage > targetPage) {
          // Nuevos mensajes cruzaron el limite de pagina: traemos tambien la nueva ultima pagina
          const nextRes = await getConversationMessages(conversationId, {
            page: serverLastPage,
            limit: PAGE_LIMIT
          })
          if (!isMounted || activeConversationIdRef.current !== conversationId) return
          polledMessages = mergeMessagesUnique(polledMessages, nextRes.data?.messages ?? [])
          latestPageRef.current = serverLastPage
        } else if (serverLastPage < targetPage) {
          // Eliminaciones redujeron la cantidad total de paginas
          latestPageRef.current = serverLastPage
          setOldestLoadedPage((prev) => {
            const next = Math.min(prev, serverLastPage)
            setHasMore(next > 1)
            return next
          })
          const adjustedRes = await getConversationMessages(conversationId, {
            page: serverLastPage,
            limit: PAGE_LIMIT
          })
          if (!isMounted || activeConversationIdRef.current !== conversationId) return
          polledMessages = adjustedRes.data?.messages ?? []
        }

        const isCompleteConversation = serverLastPage === 1
        setMessages((prev) =>
          reconcilePolledMessages(prev, polledMessages, {
            isCompleteConversation,
            total
          })
        )

        const hasUnreadFromOther = polledMessages.some(
          (m) =>
            m.fk_id_remitente?._id !== currentUser?._id &&
            !(m.leido_por || []).includes(currentUser?._id)
        )
        if (hasUnreadFromOther) {
          markConversationAsRead(conversationId)
            .then((readRes) => {
              if (isMounted && activeConversationIdRef.current === conversationId) {
                setUnreadMessagesCount(readRes.data?.unread_count ?? 0)
                if (typeof readRes.data?.notifications_unread_count === 'number') {
                  setUnreadCount(readRes.data.notifications_unread_count)
                  invalidateCache('notifications:list')
                }
                if (onConversationReadRef.current) onConversationReadRef.current(conversationId)
              }
            })
            .catch(() => {
              // Silencioso
            })
        }
      } catch {
        // Silencioso en polling
      } finally {
        pollingInFlightRef.current = false
      }
    }

    const interval = setInterval(pollLatest, POLL_INTERVAL_MS)

    function handleVisibilityChange() {
      if (document.visibilityState === 'visible') {
        pollLatest()
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      isMounted = false
      clearInterval(interval)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [conversation?._id, isConnected, currentUser?._id, setUnreadMessagesCount, setUnreadCount])

  useEffect(() => {
    Promise.resolve().then(() => {
      setIsConvMuted(Boolean(conversation?.is_muted))
      setHeaderMenuOpen(false)
      setConfirmAction(null)
    })
  }, [conversation?._id, conversation?.is_muted])

  useEffect(() => {
    if (!headerMenuOpen) return
    function handleOutside(e) {
      if (headerMenuRef.current && !headerMenuRef.current.contains(e.target)) {
        setHeaderMenuOpen(false)
      }
    }
    function handleEsc(e) {
      if (e.key === 'Escape') setHeaderMenuOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleEsc)
    }
  }, [headerMenuOpen])

  async function handleToggleConvMute() {
    if (!conversation?._id || actionBusy) return
    const nextMuted = !isConvMuted
    setActionBusy(true)
    setHeaderMenuOpen(false)
    try {
      await toggleMuteConversation(conversation._id, nextMuted)
      setIsConvMuted(nextMuted)
      if (onConversationMuted) onConversationMuted(conversation._id, nextMuted)
      setCopyToast(nextMuted ? 'Notificaciones de la conversación silenciadas' : 'Notificaciones activadas')
      setTimeout(() => setCopyToast(''), 2500)
    } catch (err) {
      setError(err?.message || 'No se pudo actualizar el silencio de la conversación')
    } finally {
      setActionBusy(false)
    }
  }

  async function handleConfirmBlockUser() {
    if (!otherUser?._id || actionBusy) return
    setActionBusy(true)
    try {
      await blockUser(otherUser._id)
      invalidateCache('messages:')
      setConfirmAction(null)
      if (onConversationDeleted) onConversationDeleted(conversation._id)
      else if (onRequestDeleted) onRequestDeleted(conversation._id)
    } catch (err) {
      setError(err?.message || 'No se pudo bloquear al usuario')
      setConfirmAction(null)
    } finally {
      setActionBusy(false)
    }
  }

  async function handleConfirmDeleteConversation() {
    if (!conversation?._id || actionBusy) return
    setActionBusy(true)
    try {
      await deleteConversation(conversation._id)
      setConfirmAction(null)
      if (onConversationDeleted) onConversationDeleted(conversation._id)
      else if (onRequestDeleted) onRequestDeleted(conversation._id)
    } catch (err) {
      setError(err?.message || 'No se pudo eliminar la conversación')
      setConfirmAction(null)
    } finally {
      setActionBusy(false)
    }
  }

  // Presencia activa por sesion: registro inmediato al entrar, heartbeat periodico y limpieza al salir/ocultar
  useEffect(() => {
    const conversationId = conversation?._id
    if (!conversationId) return

    const sendHeartbeat = () => {
      if (document.visibilityState !== 'visible') return
      setActiveConversation(conversationId).catch(() => {
        // Silencioso
      })
    }

    const sendClear = () => {
      if (!getAuthToken()) return
      clearActiveConversation({ conversation_id: conversationId, keepalive: true }).catch(() => {
        // Silencioso
      })
    }

    sendHeartbeat()
    const heartbeatInterval = setInterval(sendHeartbeat, HEARTBEAT_INTERVAL_MS)

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        sendHeartbeat()
      } else {
        sendClear()
      }
    }

    const handleFocusOrShow = () => {
      if (document.visibilityState === 'visible') {
        sendHeartbeat()
      }
    }

    const handlePageHide = () => {
      sendClear()
    }

    document.addEventListener('visibilitychange', handleVisibility)
    window.addEventListener('focus', handleFocusOrShow)
    window.addEventListener('pageshow', handleFocusOrShow)
    window.addEventListener('pagehide', handlePageHide)

    return () => {
      clearInterval(heartbeatInterval)
      document.removeEventListener('visibilitychange', handleVisibility)
      window.removeEventListener('focus', handleFocusOrShow)
      window.removeEventListener('pageshow', handleFocusOrShow)
      window.removeEventListener('pagehide', handlePageHide)
      sendClear()
    }
  }, [conversation?._id])

  async function handleLoadPrevious() {
    const conversationId = conversation?._id
    if (loadingMore || !hasMore || oldestLoadedPage <= 1 || !conversationId) return

    const container = listRef.current
    const prevScrollHeight = container ? container.scrollHeight : 0
    const prevScrollTop = container ? container.scrollTop : 0

    try {
      setLoadingMore(true)
      const prevPage = oldestLoadedPage - 1
      const res = await getConversationMessages(conversationId, {
        page: prevPage,
        limit: PAGE_LIMIT
      })
      if (activeConversationIdRef.current !== conversationId) return

      const older = res.data?.messages ?? []
      pendingScrollRestoreRef.current = { prevScrollHeight, prevScrollTop }
      setMessages((prev) => mergeMessagesUnique(older, prev))
      setOldestLoadedPage(prevPage)
      setHasMore(prevPage > 1)
    } catch (err) {
      pendingScrollRestoreRef.current = null
      if (activeConversationIdRef.current === conversationId) {
        setError(err.message || 'No se pudieron cargar mensajes anteriores.')
      }
    } finally {
      setLoadingMore(false)
    }
  }

  function handleScroll(event) {
    const el = event.currentTarget
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight
    const nearBottom = distanceFromBottom < 160
    isNearBottomRef.current = nearBottom
    if (nearBottom && newMessagesCount > 0) {
      setNewMessagesCount(0)
    }

    if (el.scrollTop < 40 && hasMore && !loadingMore) {
      handleLoadPrevious()
    }
  }

  useEffect(() => {
    if (!contextMenu) return
    function handleKeyDown(event) {
      if (event.key === 'Escape') setContextMenu(null)
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [contextMenu])

  useEffect(() => {
    return () => {
      if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current)
    }
  }, [])

  function openContextMenuAt(msg, clientX, clientY) {
    if (!msg || msg.tipo === 'system') return
    const menuWidth = 188
    const menuHeight = 196
    const maxX = Math.max(12, window.innerWidth - menuWidth - 12)
    const maxY = Math.max(12, window.innerHeight - menuHeight - 16)
    const x = Math.min(Math.max(12, clientX), maxX)
    const y = Math.min(Math.max(12, clientY), maxY)
    setContextMenu({ msg, x, y })
  }

  function handleBubbleTouchStart(event, msg) {
    if (msg.tipo === 'system') return
    const touch = event.touches?.[0]
    if (!touch) return
    touchStartPosRef.current = { x: touch.clientX, y: touch.clientY }
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current)
    longPressTimerRef.current = setTimeout(() => {
      openContextMenuAt(msg, touch.clientX - 80, touch.clientY - 24)
    }, 450)
  }

  function handleBubbleTouchMove(event) {
    if (!longPressTimerRef.current) return
    const touch = event.touches?.[0]
    if (!touch) return
    const dx = Math.abs(touch.clientX - touchStartPosRef.current.x)
    const dy = Math.abs(touch.clientY - touchStartPosRef.current.y)
    if (dx > 10 || dy > 10) {
      clearTimeout(longPressTimerRef.current)
      longPressTimerRef.current = null
    }
  }

  function handleBubbleTouchEnd() {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current)
      longPressTimerRef.current = null
    }
  }

  function getMessageSnippet(msg) {
    if (!msg) return 'Mensaje no disponible'
    if (msg.contenido && msg.contenido.trim()) return msg.contenido.trim()
    if (msg.tipo === 'shared_post') return 'Publicacion compartida'
    return 'Mensaje'
  }

  async function handleCopyMessage(msg) {
    let textToCopy
    if (msg.tipo === 'shared_post') {
      const post = msg.fk_id_publicacion_compartida
      const postUrl = post?._id ? `${window.location.origin}/posts/${post._id}` : ''
      const parts = []
      if (msg.contenido) parts.push(msg.contenido)
      if (post?.contenido) parts.push(post.contenido)
      if (postUrl) parts.push(postUrl)
      textToCopy = parts.join('\n') || 'Publicacion compartida'
    } else {
      textToCopy = msg.contenido || ''
    }

    if (!textToCopy) return

    let copied = false
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(textToCopy)
        copied = true
      }
    } catch {
      copied = false
    }

    if (!copied) {
      try {
        const helper = document.createElement('textarea')
        helper.value = textToCopy
        helper.setAttribute('readonly', '')
        helper.style.position = 'fixed'
        helper.style.opacity = '0'
        document.body.appendChild(helper)
        helper.select()
        copied = document.execCommand('copy')
        document.body.removeChild(helper)
      } catch {
        copied = false
      }
    }

    setCopyToast(copied ? 'Mensaje copiado' : 'No se pudo copiar al portapapeles')
    if (copyToastTimerRef.current) clearTimeout(copyToastTimerRef.current)
    copyToastTimerRef.current = setTimeout(() => {
      copyToastTimerRef.current = null
      setCopyToast(null)
    }, 1800)
  }

  function handleJumpToMessage(targetId) {
    if (!targetId || !listRef.current) return
    const targetEl = listRef.current.querySelector(`[data-message-id="${targetId}"]`)
    if (!targetEl) return
    targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' })
    setHighlightedId(targetId)
    if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current)
    highlightTimerRef.current = setTimeout(() => {
      highlightTimerRef.current = null
      setHighlightedId((prev) => (prev === targetId ? null : prev))
    }, 1500)
  }

  async function submitMessage() {
    const trimmed = text.trim()
    if (!trimmed || sending || !conversation?._id) return

    const replyId = replyingTo?._id || null

    try {
      setSending(true)
      setError(null)
      forceScrollBottomRef.current = true
      const res = await sendMessage(conversation._id, trimmed, {
        reply_to_message_id: replyId
      })
      const created = res.data?.message
      if (draftTimerRef.current) {
        clearTimeout(draftTimerRef.current)
        draftTimerRef.current = null
      }
      clearDraft(currentUser?._id, 'chat', conversation._id)
      textRef.current = ''
      setText('')
      if (socket && isConnected && conversation?._id) {
        if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current)
        socket.emit('typing:stop', { conversation_id: conversation._id })
      }
      setReplyingTo(null)
      if (created) {
        forceScrollBottomRef.current = true
        setNewMessagesCount(0)
        setMessages((prev) => mergeMessagesUnique(prev, [created]))
        if (onConversationActivityRef.current) {
          onConversationActivityRef.current(conversation._id, trimmed)
        }
      }
    } catch (err) {
      forceScrollBottomRef.current = false
      setError(err.message || 'No se pudo enviar el mensaje.')
    } finally {
      setSending(false)
      requestAnimationFrame(() => {
        inputRef.current?.focus()
      })
    }
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      submitMessage()
    }
  }

  async function handleConfirmDelete(messageId) {
    try {
      setDeletingId(messageId)
      setError(null)
      await deleteMessage(messageId)
      setMessages((prev) => prev.filter((m) => m._id !== messageId))
      setConfirmDeleteId(null)
    } catch (err) {
      setError(err.message || 'No se pudo eliminar el mensaje.')
    } finally {
      setDeletingId(null)
    }
  }

  const typingNames = Object.values(typingUsers)
  const isTypingActive = typingNames.length > 0
  const isOtherOnline = Boolean(!isGroup && otherUser?._id && onlineUsers[String(otherUser._id)]?.online)

  return (
    <div className='chat-view'>
      <header className='chat-view__header'>
        <button
          type='button'
          className='chat-view__back'
          onClick={onBack}
          aria-label='Volver a conversaciones'
        >
          <ArrowLeft size={19} />
        </button>

        {isGroup ? (
          <div className='chat-view__group-header'>
            {conversation.imagen_url ? (
              <Avatar name={conversation.nombre || 'Grupo'} avatarUrl={conversation.imagen_url} size='md' priority />
            ) : (
              <span className='group-avatar-fallback group-avatar-fallback--md' aria-hidden='true'>
                <Users size={18} />
              </span>
            )}
            <div className='chat-view__group-meta'>
              <span className='chat-view__name'>{conversation.nombre || 'Grupo'}</span>
              {isTypingActive ? (
                <span className='chat-view__status-text chat-view__status-text--typing'>
                  {typingNames.length === 1
                    ? `${typingNames[0]} está escribiendo...`
                    : `${typingNames.slice(0, 2).join(', ')} están escribiendo...`}
                </span>
              ) : (
                <span className='chat-view__group-members'>
                  {(conversation.participantes || [])
                    .map((p) => p?.nombre)
                    .filter(Boolean)
                    .join(', ')}
                </span>
              )}
            </div>
            <button
              type='button'
              className='chat-view__group-info-btn'
              onClick={() => setShowGroupInfo(true)}
              aria-label='Ver información del grupo'
              title='Información del grupo'
            >
              <Info size={18} strokeWidth={2} />
            </button>
          </div>
        ) : otherUser && (
          <Link to={`/users/${otherUser._id}`} className='chat-view__user'>
            <span className='chat-view__avatar-wrap'>
              <Avatar name={otherUser.nombre} avatarUrl={otherUser.avatar_url} size='md' priority />
              {isOtherOnline && (
                <span className='chat-view__presence-dot' aria-hidden='true' />
              )}
            </span>
            <div className='chat-view__user-meta'>
              <span className='chat-view__name'>{otherUser.nombre}</span>
              {isTypingActive ? (
                <span className='chat-view__status-text chat-view__status-text--typing'>
                  Escribiendo...
                </span>
              ) : isOtherOnline ? (
                <span className='chat-view__status-text chat-view__status-text--online'>
                  <span className='chat-view__online-pip' aria-hidden='true' />
                  En línea
                </span>
              ) : otherUser.username ? (
                <span className='chat-view__username'>@{otherUser.username}</span>
              ) : null}
            </div>
          </Link>
        )}

        {conversation?._id && (
          <div className='chat-header-menu-wrap' ref={headerMenuRef} style={{ marginLeft: 'auto', position: 'relative' }}>
            <button
              type='button'
              className='chat-view__group-info-btn'
              onClick={() => setHeaderMenuOpen((prev) => !prev)}
              aria-label='Opciones de la conversación'
              aria-haspopup='menu'
              aria-expanded={headerMenuOpen}
              title='Opciones de la conversación'
            >
              <MoreVertical size={18} strokeWidth={2} />
            </button>

            {headerMenuOpen && (
              <div
                className='chat-context-menu'
                role='menu'
                aria-label='Opciones de conversación'
                style={{ position: 'absolute', right: 0, top: 'calc(100% + 6px)', left: 'auto', minWidth: 215, zIndex: 60 }}
              >
                {!isGroup && otherUser?._id && (
                  <Link
                    to={`/users/${otherUser._id}`}
                    role='menuitem'
                    className='chat-context-menu__item'
                    style={{ textDecoration: 'none' }}
                    onClick={() => setHeaderMenuOpen(false)}
                  >
                    <User size={15} />
                    <span>Ver perfil</span>
                  </Link>
                )}

                <button
                  type='button'
                  role='menuitem'
                  className='chat-context-menu__item'
                  onClick={handleToggleConvMute}
                  disabled={actionBusy}
                >
                  {isConvMuted ? <Bell size={15} /> : <BellOff size={15} />}
                  <span>{isConvMuted ? 'Activar notificaciones' : 'Silenciar notificaciones'}</span>
                </button>

                <button
                  type='button'
                  role='menuitem'
                  className='chat-context-menu__item'
                  onClick={() => {
                    setHeaderMenuOpen(false)
                    setReportTarget({ tipo: 'conversation', id: conversation._id })
                  }}
                >
                  <Flag size={15} />
                  <span>Reportar conversación</span>
                </button>

                {!isGroup && otherUser?._id && (
                  <button
                    type='button'
                    role='menuitem'
                    className='chat-context-menu__item chat-context-menu__item--danger'
                    onClick={() => {
                      setHeaderMenuOpen(false)
                      setConfirmAction('block')
                    }}
                  >
                    <ShieldBan size={15} />
                    <span>Bloquear usuario</span>
                  </button>
                )}

                <button
                  type='button'
                  role='menuitem'
                  className='chat-context-menu__item chat-context-menu__item--danger'
                  onClick={() => {
                    setHeaderMenuOpen(false)
                    setConfirmAction('delete')
                  }}
                >
                  <Trash2 size={15} />
                  <span>Eliminar conversación</span>
                </button>
              </div>
            )}
          </div>
        )}
      </header>

      <div ref={listRef} className='chat-view__messages' onScroll={handleScroll}>
        <div ref={messagesContentRef} className='chat-view__messages-inner'>
        {hasMore && (
          <button
            type='button'
            className='chat-view__load-more'
            onClick={handleLoadPrevious}
            disabled={loadingMore}
          >
            {loadingMore ? 'Cargando anteriores...' : 'Cargar mensajes anteriores'}
          </button>
        )}

        {loading && <ChatMessagesSkeleton />}

        {!loading && messages.length === 0 && (
          <div className='chat-view__empty'>
            <p className='chat-view__empty-title'>Iniciá la conversación</p>
            <p className='chat-view__status'>
              Todavía no hay mensajes. Enviá el primero para comenzar a chatear.
            </p>
          </div>
        )}

        {!loading &&
          messages.map((msg, index) => {
            const prevMsg = index > 0 ? messages[index - 1] : null
            const nextMsg = index < messages.length - 1 ? messages[index + 1] : null
            const currentDateKey = getDateKey(msg.fecha_creacion)
            const prevDateKey = prevMsg ? getDateKey(prevMsg.fecha_creacion) : ''
            const nextDateKey = nextMsg ? getDateKey(nextMsg.fecha_creacion) : ''
            const showDateSeparator = Boolean(currentDateKey && currentDateKey !== prevDateKey)

            const dateSeparatorNode = showDateSeparator ? (
              <div className='chat-date-separator' role='separator'>
                <span className='chat-date-separator__pill'>
                  {formatDateSeparator(msg.fecha_creacion)}
                </span>
              </div>
            ) : null

            if (msg.tipo === 'system') {
              return (
                <div key={msg._id} className='chat-message-block'>
                  {dateSeparatorNode}
                  <div className='chat-system-event' role='status'>
                    <span className='chat-system-event__pill'>
                      {formatSystemEventText(msg)}
                    </span>
                  </div>
                </div>
              )
            }

            const senderId = String(msg.fk_id_remitente?._id || msg.fk_id_remitente || '')
            const prevSenderId = prevMsg && prevMsg.tipo !== 'system'
              ? String(prevMsg.fk_id_remitente?._id || prevMsg.fk_id_remitente || '')
              : ''
            const nextSenderId = nextMsg && nextMsg.tipo !== 'system'
              ? String(nextMsg.fk_id_remitente?._id || nextMsg.fk_id_remitente || '')
              : ''

            const isGroupedWithPrev =
              Boolean(prevMsg) &&
              !showDateSeparator &&
              prevSenderId === senderId &&
              Math.abs(new Date(msg.fecha_creacion).getTime() - new Date(prevMsg.fecha_creacion).getTime()) < 5 * 60 * 1000
            const isGroupedWithNext =
              Boolean(nextMsg) &&
              currentDateKey === nextDateKey &&
              nextSenderId === senderId &&
              Math.abs(new Date(nextMsg.fecha_creacion).getTime() - new Date(msg.fecha_creacion).getTime()) < 5 * 60 * 1000

            const isMine = msg.fk_id_remitente?._id === currentUser?._id
            const otherId = otherUser?._id
            const isReadByOther = Boolean(
              isMine && otherId && (msg.leido_por || []).includes(otherId)
            )
            const isDeliveredToOther = Boolean(
              isMine && otherId && (msg.entregado_a || []).includes(otherId)
            )
            return (
              <div key={msg._id} className='chat-message-block'>
                {dateSeparatorNode}
                <div
                  data-message-id={msg._id}
                  className={`chat-bubble-row${isMine ? ' chat-bubble-row--mine' : ''}${isGroupedWithPrev ? ' chat-bubble-row--grouped-prev' : ''}`}
                >
                  <div
                    className={`chat-bubble${isMine ? ' chat-bubble--mine' : ''}${isGroupedWithPrev ? ' chat-bubble--grouped-prev' : ''}${isGroupedWithNext ? ' chat-bubble--grouped-next' : ''}${highlightedId === msg._id ? ' chat-bubble--highlighted' : ''}`}
                    onTouchStart={(e) => handleBubbleTouchStart(e, msg)}
                    onTouchMove={handleBubbleTouchMove}
                    onTouchEnd={handleBubbleTouchEnd}
                    onTouchCancel={handleBubbleTouchEnd}
                  >
                    <button
                      type='button'
                      className='chat-bubble__menu-trigger'
                      onClick={(e) => {
                        e.stopPropagation()
                        const rect = e.currentTarget.getBoundingClientRect()
                        openContextMenuAt(msg, isMine ? rect.right - 188 : rect.left, rect.bottom + 4)
                      }}
                      aria-label='Opciones del mensaje'
                      title='Opciones'
                    >
                      <ChevronDown size={15} />
                    </button>

                    {msg.reenviado && (
                      <span className='chat-bubble__forwarded'>
                        <Forward size={11} /> Reenviado
                      </span>
                    )}

                    {isGroup && !isMine && !isGroupedWithPrev && msg.fk_id_remitente?.nombre && (
                      <span className='chat-bubble__sender'>
                        {msg.fk_id_remitente.nombre}
                      </span>
                    )}

                    {msg.fk_id_mensaje_respondido !== null && msg.fk_id_mensaje_respondido !== undefined && (
                      msg.fk_id_mensaje_respondido && msg.fk_id_mensaje_respondido.activo !== false ? (
                        <button
                          type='button'
                          className='chat-reply-quote'
                          onClick={() => handleJumpToMessage(msg.fk_id_mensaje_respondido._id)}
                        >
                          <span className='chat-reply-quote__author'>
                            {msg.fk_id_mensaje_respondido.fk_id_remitente?.nombre || 'Usuario'}
                          </span>
                          <span className='chat-reply-quote__text'>
                            {getMessageSnippet(msg.fk_id_mensaje_respondido)}
                          </span>
                        </button>
                      ) : (
                        <div className='chat-reply-quote chat-reply-quote--unavailable'>
                          <span className='chat-reply-quote__text'>Mensaje no disponible</span>
                        </div>
                      )
                    )}

                    {msg.tipo === 'shared_post' && (
                      msg.fk_id_publicacion_compartida ? (
                        <Link
                          to={`/posts/${msg.fk_id_publicacion_compartida._id}`}
                          className='chat-shared-post'
                        >
                          <span className='chat-shared-post__badge'>Publicación compartida</span>
                          <div className='chat-shared-post__author'>
                            <Avatar
                              name={msg.fk_id_publicacion_compartida.fk_id_usuario?.nombre || 'Usuario'}
                              avatarUrl={msg.fk_id_publicacion_compartida.fk_id_usuario?.avatar_url}
                              size='xs'
                            />
                            <div className='chat-shared-post__author-meta'>
                              <span className='chat-shared-post__author-name'>
                                {msg.fk_id_publicacion_compartida.fk_id_usuario?.nombre || 'Usuario'}
                              </span>
                              {msg.fk_id_publicacion_compartida.fk_id_usuario?.username && (
                                <span className='chat-shared-post__author-handle'>
                                  @{msg.fk_id_publicacion_compartida.fk_id_usuario.username}
                                </span>
                              )}
                            </div>
                          </div>
                          {msg.fk_id_publicacion_compartida.contenido && (
                            <p className='chat-shared-post__text'>
                              {msg.fk_id_publicacion_compartida.contenido}
                            </p>
                          )}
                          {msg.fk_id_publicacion_compartida.imagen_url && (
                            <img
                              src={msg.fk_id_publicacion_compartida.imagen_url}
                              alt='Publicación compartida'
                              className='chat-shared-post__image'
                            />
                          )}
                        </Link>
                      ) : (
                        <div className='chat-shared-post chat-shared-post--unavailable'>
                          <span className='chat-shared-post__badge'>Publicación compartida</span>
                          <p className='chat-shared-post__unavailable-text'>
                            Esta publicación ya no está disponible.
                          </p>
                        </div>
                      )
                    )}
                    {msg.contenido && (
                      <p className='chat-bubble__text'>{msg.contenido}</p>
                    )}
                    <div className='chat-bubble__meta'>
                      <time className='chat-bubble__time'>{formatTime(msg.fecha_creacion)}</time>
                      {isMine && (
                        <span
                          className={`chat-bubble__status${isReadByOther ? ' chat-bubble__status--read' : ''}`}
                          aria-label={
                            isReadByOther
                              ? 'Visto'
                              : isDeliveredToOther
                                ? 'Entregado'
                                : 'Enviado'
                          }
                          title={
                            isReadByOther
                              ? 'Visto'
                              : isDeliveredToOther
                                ? 'Entregado'
                                : 'Enviado'
                          }
                        >
                          {isReadByOther || isDeliveredToOther ? (
                            <CheckCheck size={14} strokeWidth={2.2} />
                          ) : (
                            <Check size={14} strokeWidth={2.2} />
                          )}
                        </span>
                      )}
                    </div>

                    {isMine && confirmDeleteId === msg._id && (
                      <div className='chat-bubble__confirm'>
                        <span>¿Eliminar?</span>
                        <button
                          type='button'
                          className='chat-bubble__confirm-btn'
                          onClick={() => setConfirmDeleteId(null)}
                          disabled={deletingId === msg._id}
                        >
                          No
                        </button>
                        <button
                          type='button'
                          className='chat-bubble__confirm-btn chat-bubble__confirm-btn--danger'
                          onClick={() => handleConfirmDelete(msg._id)}
                          disabled={deletingId === msg._id}
                        >
                          {deletingId === msg._id ? '...' : 'Sí'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
          {isTypingActive && (
            <div className='chat-typing-bubble' aria-label='Escribiendo' role='status'>
              <span className='chat-typing-dot' />
              <span className='chat-typing-dot' />
              <span className='chat-typing-dot' />
            </div>
          )}
        </div>
      </div>

      {error && (
        <div className='chat-view__error'>
          <Alert variant='error'>{error}</Alert>
        </div>
      )}

      {copyToast && (
        <div className='chat-copy-toast' role='status'>
          {copyToast}
        </div>
      )}

      {newMessagesCount > 0 && (
        <div className='chat-new-messages-bar'>
          <button
            type='button'
            className='chat-new-messages-btn'
            onClick={() => {
              setNewMessagesCount(0)
              scrollToBottom()
            }}
          >
            <ChevronDown size={15} />
            <span>
              {newMessagesCount === 1
                ? '1 mensaje nuevo'
                : `${newMessagesCount} mensajes nuevos`}
            </span>
          </button>
        </div>
      )}

      {replyingTo && (
        <div className='chat-reply-preview'>
          <div className='chat-reply-preview__body'>
            <span className='chat-reply-preview__author'>
              Respondiendo a {replyingTo.fk_id_remitente?.nombre || 'Usuario'}
            </span>
            <span className='chat-reply-preview__text'>
              {getMessageSnippet(replyingTo)}
            </span>
          </div>
          <button
            type='button'
            className='chat-reply-preview__close'
            onClick={() => setReplyingTo(null)}
            aria-label='Cancelar respuesta'
          >
            <X size={15} />
          </button>
        </div>
      )}

      <form
        className='chat-view__composer'
        style={
          conversation?.estado === 'pending' &&
          (String(conversation?.solicitada_por) !== String(currentUser?._id) || messages.length >= 1)
            ? { display: 'none' }
            : undefined
        }
        onSubmit={(e) => {
          e.preventDefault()
          submitMessage()
        }}
      >
        <div className='chat-view__composer-pill'>
          <EmojiPicker
            placement='top'
            align='left'
            disabled={sending}
            onSelect={(emoji) => {
              insertEmojiAtCursor(inputRef, text, emoji, MAX_MESSAGE_LENGTH, setText)
            }}
          />
          <textarea
            id='chat-message-input'
            name='chat_message'
            ref={inputRef}
            className='chat-view__input'
            placeholder='Escribí un mensaje...'
            value={text}
            onChange={(e) => {
              const val = e.target.value
              setText(val)
              if (socket && isConnected && conversation?._id) {
                if (val.trim()) {
                  socket.emit('typing:start', { conversation_id: conversation._id })
                  if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current)
                  typingTimeoutRef.current = setTimeout(() => {
                    socket.emit('typing:stop', { conversation_id: conversation._id })
                  }, 2000)
                } else {
                  if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current)
                  socket.emit('typing:stop', { conversation_id: conversation._id })
                }
              }
            }}
            onKeyDown={handleKeyDown}
            maxLength={MAX_MESSAGE_LENGTH}
            rows={1}
            readOnly={sending}
          />
          <button
            type='submit'
            className='chat-view__send'
            onMouseDown={(e) => e.preventDefault()}
            disabled={sending || !text.trim()}
            aria-label='Enviar mensaje'
          >
            <Send size={16} />
          </button>
        </div>
      </form>

      {conversation?.estado === 'pending' &&
        String(conversation?.solicitada_por) !== String(currentUser?._id) && (
          <div className='chat-request-bar'>
            <p className='chat-request-bar__text'>
              Solicitud de mensaje. Acepta para responder o eliminala sin notificar al remitente.
            </p>
            <div className='chat-request-bar__actions'>
              <button
                type='button'
                className='chat-request-bar__btn chat-request-bar__btn--danger'
                disabled={sending}
                onClick={async () => {
                  try {
                    setSending(true)
                    setError(null)
                    await deleteConversationRequest(conversation._id)
                    if (onRequestDeleted) onRequestDeleted(conversation._id)
                  } catch (err) {
                    setError(err.message || 'No se pudo eliminar la solicitud.')
                  } finally {
                    setSending(false)
                  }
                }}
              >
                Eliminar
              </button>
              <button
                type='button'
                className='chat-request-bar__btn chat-request-bar__btn--primary'
                disabled={sending}
                onClick={async () => {
                  try {
                    setSending(true)
                    setError(null)
                    const res = await acceptConversationRequest(conversation._id)
                    if (onRequestAccepted && res.data?.conversation) {
                      onRequestAccepted(res.data.conversation)
                    }
                  } catch (err) {
                    setError(err.message || 'No se pudo aceptar la solicitud.')
                  } finally {
                    setSending(false)
                  }
                }}
              >
                Aceptar
              </button>
            </div>
          </div>
        )}

      {conversation?.estado === 'pending' &&
        String(conversation?.solicitada_por) === String(currentUser?._id) &&
        messages.length >= 1 && (
          <div className='chat-request-bar'>
            <p className='chat-request-bar__text'>
              Solicitud enviada. Podras enviar mas mensajes cuando la acepten.
            </p>
          </div>
        )}

      {contextMenu && (
        <>
          <div
            className='chat-context-menu__backdrop'
            onClick={() => setContextMenu(null)}
            aria-hidden='true'
          />
          <div
            className='chat-context-menu'
            role='menu'
            aria-label='Acciones del mensaje'
            style={{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }}
          >
            <button
              type='button'
              role='menuitem'
              className='chat-context-menu__item'
              onClick={() => {
                setReplyingTo(contextMenu.msg)
                setContextMenu(null)
                requestAnimationFrame(() => inputRef.current?.focus())
              }}
            >
              <Reply size={15} />
              <span>Responder</span>
            </button>
            <button
              type='button'
              role='menuitem'
              className='chat-context-menu__item'
              onClick={() => {
                setForwardingMsg(contextMenu.msg)
                setContextMenu(null)
              }}
            >
              <Forward size={15} />
              <span>Reenviar</span>
            </button>
            {(contextMenu.msg.contenido || contextMenu.msg.tipo === 'shared_post') && (
              <button
                type='button'
                role='menuitem'
                className='chat-context-menu__item'
                onClick={() => {
                  const target = contextMenu.msg
                  setContextMenu(null)
                  handleCopyMessage(target)
                }}
              >
                <Copy size={15} />
                <span>Copiar</span>
              </button>
            )}
            {contextMenu.msg.fk_id_remitente?._id === currentUser?._id ? (
              <button
                type='button'
                role='menuitem'
                className='chat-context-menu__item chat-context-menu__item--danger'
                onClick={() => {
                  setConfirmDeleteId(contextMenu.msg._id)
                  setContextMenu(null)
                }}
              >
                <Trash2 size={15} />
                <span>Eliminar</span>
              </button>
            ) : (
              <button
                type='button'
                role='menuitem'
                className='chat-context-menu__item chat-context-menu__item--danger'
                onClick={() => {
                  setReportTarget({ tipo: 'message', id: contextMenu.msg._id })
                  setContextMenu(null)
                }}
              >
                <Flag size={15} />
                <span>Reportar mensaje</span>
              </button>
            )}
          </div>
        </>
      )}

      {confirmAction && createPortal(
        <div
          className='report-modal-backdrop'
          role='dialog'
          aria-modal='true'
          aria-label={confirmAction === 'block' ? 'Confirmar bloqueo' : 'Confirmar eliminación'}
          onClick={() => !actionBusy && setConfirmAction(null)}
        >
          <div className='report-modal-card' onClick={(e) => e.stopPropagation()}>
            <h3>
              {confirmAction === 'block'
                ? `¿Bloquear a ${otherUser?.nombre || 'este usuario'}?`
                : '¿Eliminar conversación?'}
            </h3>
            <p className='report-modal-muted'>
              {confirmAction === 'block'
                ? 'No podrán enviarse mensajes, verse en búsquedas ni interactuar en publicaciones. Se eliminará cualquier seguimiento mutuo. Podrás desbloquearlo desde Configuración.'
                : 'Se eliminará esta conversación de tu bandeja de mensajes. La otra persona conservará su copia.'}
            </p>
            <div className='report-modal-actions'>
              <button
                type='button'
                className='report-modal-btn'
                disabled={actionBusy}
                onClick={() => setConfirmAction(null)}
              >
                Cancelar
              </button>
              <button
                type='button'
                className='report-modal-btn report-modal-btn--primary'
                style={{ background: 'var(--error, #ef4444)', borderColor: 'var(--error, #ef4444)' }}
                disabled={actionBusy}
                onClick={confirmAction === 'block' ? handleConfirmBlockUser : handleConfirmDeleteConversation}
              >
                {actionBusy
                  ? 'Procesando...'
                  : confirmAction === 'block'
                    ? 'Bloquear'
                    : 'Eliminar'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {reportTarget && (
        <ReportModal
          tipoRecurso={reportTarget.tipo}
          recursoId={reportTarget.id}
          onClose={() => setReportTarget(null)}
        />
      )}

      {forwardingMsg && (
        <ForwardMessageModal
          message={forwardingMsg}
          onClose={() => setForwardingMsg(null)}
        />
      )}

      {isGroup && showGroupInfo && (
        <GroupInfoModal
          conversation={conversation}
          onClose={() => setShowGroupInfo(false)}
          onGroupUpdated={onGroupUpdated}
          onGroupLeft={onGroupLeft}
        />
      )}
    </div>
  )
}
