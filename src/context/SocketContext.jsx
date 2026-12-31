import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { io } from 'socket.io-client'
import { useAuth } from './AuthContext'
import { getAuthToken } from '../services/apiClient'

const SocketContext = createContext(null)

function getSocketBaseUrl() {
  const configured = (import.meta.env.VITE_APP_URL_BACKEND || '').trim().replace(/\/+$/, '')
  if (configured) return configured
  return import.meta.env.DEV ? 'http://localhost:8080' : ''
}

export function SocketProvider({ children }) {
  const { user, logout } = useAuth()
  const socketRef = useRef(null)
  const [socket, setSocket] = useState(null)
  const [isConnected, setIsConnected] = useState(false)
  const [onlineUsers, setOnlineUsers] = useState({})

  useEffect(() => {
    const token = getAuthToken()
    const baseUrl = getSocketBaseUrl()
    if (!user?._id || user?.suspended || user?.appeal_only || !token || !baseUrl) {
      if (socketRef.current) {
        socketRef.current.disconnect()
        socketRef.current = null
      }
      Promise.resolve().then(() => {
        setSocket(null)
        setIsConnected(false)
        setOnlineUsers({})
      })
      return
    }

    const instance = io(baseUrl, {
      // WebSocket directo obligatorio para compatibilidad con Vercel Functions
      transports: ['websocket'],
      auth: { token },
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 15000
    })

    socketRef.current = instance
    Promise.resolve().then(() => setSocket(instance))

    instance.on('connect', () => {
      setIsConnected(true)
    })

    instance.on('disconnect', () => {
      setIsConnected(false)
    })

    instance.on('session:revoked', () => {
      setIsConnected(false)
      instance.disconnect()
      logout()
    })

    instance.on('connect_error', (err) => {
      setIsConnected(false)
      const msg = String(err?.message || '')
      if (msg === 'SESSION_REVOKED' || msg === 'ACCOUNT_SUSPENDED' || msg === 'AUTH_INVALID') {
        instance.disconnect()
        logout()
      }
    })

    instance.on('presence:update', (payload) => {
      if (!payload?.user_id) return
      setOnlineUsers((prev) => ({
        ...prev,
        [String(payload.user_id)]: {
          online: Boolean(payload.online),
          last_seen: payload.last_seen || null
        }
      }))
    })

    return () => {
      instance.removeAllListeners()
      instance.disconnect()
      if (socketRef.current === instance) {
        socketRef.current = null
      }
      setIsConnected(false)
    }
  }, [user?._id, user?.suspended, user?.appeal_only, logout])

  const checkPresence = useCallback((userIds) => {
    const current = socketRef.current
    if (!current || !current.connected || !Array.isArray(userIds) || userIds.length === 0) return
    current.emit('presence:check', userIds, (res) => {
      if (res?.ok && res.statuses) {
        setOnlineUsers((prev) => ({ ...prev, ...res.statuses }))
      }
    })
  }, [])

  const contextValue = useMemo(
    () => ({ socket, isConnected, onlineUsers, checkPresence }),
    [socket, isConnected, onlineUsers, checkPresence]
  )

  return (
    <SocketContext.Provider value={contextValue}>
      {children}
    </SocketContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useSocket() {
  return useContext(SocketContext) || {
    socket: null,
    isConnected: false,
    onlineUsers: {},
    checkPresence: () => {}
  }
}
