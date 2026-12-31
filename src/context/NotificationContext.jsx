import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from './AuthContext'
import { useSocket } from './SocketContext'
import { getUnreadCount } from '../services/notificationService'
import { SHARED_CACHE_KEYS, invalidateCache } from '../utils/memoryCache'

const NotificationContext = createContext(null)
const POLL_INTERVAL_MS = 30000
const VISIBILITY_COOLDOWN_MS = 10000

export function NotificationProvider({ children }) {
  const { user } = useAuth()
  const { socket, isConnected } = useSocket()
  const userId = user?._id || null
  const [unreadCount, setUnreadCount] = useState(0)
  const inFlightRef = useRef(false)
  const lastFetchedAtRef = useRef(0)

  const refreshUnreadCount = useCallback(async () => {
    if (!userId) {
      setUnreadCount(0)
      return
    }
    if (inFlightRef.current) return
    inFlightRef.current = true
    try {
      const res = await getUnreadCount()
      lastFetchedAtRef.current = Date.now()
      setUnreadCount(res.data?.unread_count ?? 0)
    } catch {
      // Silencioso en polling
    } finally {
      inFlightRef.current = false
    }
  }, [userId])

  useEffect(() => {
    if (!userId || !socket || !isConnected) return
    const handleNewNotification = () => {
      setUnreadCount((prev) => prev + 1)
      invalidateCache(SHARED_CACHE_KEYS.NOTIFICATIONS_LIST)
    }
    socket.on('notification:new', handleNewNotification)
    return () => {
      socket.off('notification:new', handleNewNotification)
    }
  }, [userId, socket, isConnected])

  useEffect(() => {
    if (!userId) return

    let isMounted = true

    async function pollUnread() {
      if (inFlightRef.current) return
      inFlightRef.current = true
      try {
        const res = await getUnreadCount()
        lastFetchedAtRef.current = Date.now()
        if (isMounted) {
          setUnreadCount(res.data?.unread_count ?? 0)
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

  const decrementUnread = useCallback(() => {
    setUnreadCount((prev) => Math.max(0, prev - 1))
  }, [])

  const effectiveUnreadCount = user ? unreadCount : 0

  const contextValue = useMemo(
    () => ({
      unreadCount: effectiveUnreadCount,
      setUnreadCount,
      refreshUnreadCount,
      decrementUnread
    }),
    [effectiveUnreadCount, refreshUnreadCount, decrementUnread]
  )

  return (
    <NotificationContext.Provider value={contextValue}>
      {children}
    </NotificationContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useNotifications() {
  return useContext(NotificationContext)
}
