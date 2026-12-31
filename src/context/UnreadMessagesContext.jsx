import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from './AuthContext'
import { useSocket } from './SocketContext'
import { getUnreadMessagesCount } from '../services/conversationService'

const UnreadMessagesContext = createContext(null)
const POLL_INTERVAL_MS = 30000
const VISIBILITY_COOLDOWN_MS = 10000
const SOCKET_REFRESH_DEBOUNCE_MS = 300

export function UnreadMessagesProvider({ children }) {
  const { user } = useAuth()
  const { socket, isConnected } = useSocket()
  const userId = user?._id || null
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0)
  const inFlightRef = useRef(false)
  const lastFetchedAtRef = useRef(0)

  const refreshUnreadMessagesCount = useCallback(async () => {
    if (!userId) {
      setUnreadMessagesCount(0)
      return
    }
    if (inFlightRef.current) return
    inFlightRef.current = true
    try {
      const res = await getUnreadMessagesCount()
      lastFetchedAtRef.current = Date.now()
      setUnreadMessagesCount(res.data?.unread_count ?? 0)
    } catch {
      // Silencioso en polling
    } finally {
      inFlightRef.current = false
    }
  }, [userId])

  useEffect(() => {
    if (!userId || !socket || !isConnected) return
    let debounceTimer = null
    const handleConversationUpdated = (payload) => {
      if (payload?.sender_id && String(payload.sender_id) === String(userId)) return
      if (debounceTimer) clearTimeout(debounceTimer)
      debounceTimer = setTimeout(() => {
        refreshUnreadMessagesCount()
      }, SOCKET_REFRESH_DEBOUNCE_MS)
    }
    socket.on('conversation:updated', handleConversationUpdated)
    return () => {
      if (debounceTimer) clearTimeout(debounceTimer)
      socket.off('conversation:updated', handleConversationUpdated)
    }
  }, [userId, socket, isConnected, refreshUnreadMessagesCount])

  useEffect(() => {
    if (!userId) return

    let isMounted = true

    async function pollUnread() {
      if (inFlightRef.current) return
      inFlightRef.current = true
      try {
        const res = await getUnreadMessagesCount()
        lastFetchedAtRef.current = Date.now()
        if (isMounted) {
          setUnreadMessagesCount(res.data?.unread_count ?? 0)
        }
      } catch {
        // Silencioso
      } finally {
        inFlightRef.current = false
      }
    }

    pollUnread()

    const interval = isConnected
      ? null
      : setInterval(() => {
          if (document.visibilityState === 'visible') {
            pollUnread()
          }
        }, POLL_INTERVAL_MS)

    function handleVisibilityChange() {
      if (
        document.visibilityState === 'visible' &&
        Date.now() - lastFetchedAtRef.current >= VISIBILITY_COOLDOWN_MS
      ) {
        pollUnread()
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      isMounted = false
      if (interval) clearInterval(interval)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [userId, isConnected])

  const effectiveUnreadCount = user ? unreadMessagesCount : 0

  const contextValue = useMemo(
    () => ({
      unreadMessagesCount: effectiveUnreadCount,
      setUnreadMessagesCount,
      refreshUnreadMessagesCount
    }),
    [effectiveUnreadCount, refreshUnreadMessagesCount]
  )

  return (
    <UnreadMessagesContext.Provider value={contextValue}>
      {children}
    </UnreadMessagesContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useUnreadMessages() {
  return useContext(UnreadMessagesContext)
}
