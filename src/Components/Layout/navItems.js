import { Home, Compass, Users, MessageSquare, User, Settings } from 'lucide-react'

export const NAV_ITEMS = [
  { to: '/', label: 'Feed', icon: Home, end: true },
  { to: '/explore', label: 'Explorar', icon: Compass },
  { to: '/communities', label: 'Comunidades', icon: Users },
  { to: '/messages', label: 'Mensajes', icon: MessageSquare },
  { to: '/profile', label: 'Perfil', icon: User },
  { to: '/settings', label: 'Configuracion', icon: Settings }
]

// Barra inferior movil simplificada a 4 destinos principales (Comunidades pasa a Explorar)
export const MOBILE_NAV_ITEMS = [
  { key: 'home', to: '/', label: 'Inicio', icon: Home, end: true },
  { key: 'explore', to: '/explore', label: 'Explorar', icon: Compass },
  { key: 'messages', to: '/messages', label: 'Mensajes', icon: MessageSquare },
  { key: 'profile', to: '/profile', label: 'Perfil', icon: User }
]
