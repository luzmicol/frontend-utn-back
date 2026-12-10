import { useCallback, useEffect, useState } from 'react'
import { Shield, Flag, Users, History, EyeOff, Ban, RotateCcw, KeyRound } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import {
  getModerationStats,
  getModerationReports,
  resolveModerationReport,
  hideModeratedContent,
  getModerationLogs,
  getModerationUsers,
  deactivateModeratedUser,
  reactivateModeratedUser,
  revokeModeratedUserSessions,
  updateModeratedUserRole
} from '../../services/moderationService'
import './ModerationScreen.css'

const STATUS_LABELS = {
  pending: 'Pendiente',
  reviewing: 'En revisión',
  resolved: 'Resuelto',
  dismissed: 'Desestimado'
}

export default function ModerationScreen() {
  const { user } = useAuth()
  const isAdmin = user?.rol === 'admin'
  const isStaff = user?.rol === 'moderator' || isAdmin

  const [activeTab, setActiveTab] = useState('overview')
  const [stats, setStats] = useState(null)
  const [reports, setReports] = useState([])
  const [reportsPagination, setReportsPagination] = useState({ page: 1, total: 0, has_more: false })
  const [statusFilter, setStatusFilter] = useState('pending')
  const [typeFilter, setTypeFilter] = useState('')
  const [selectedReport, setSelectedReport] = useState(null)
  const [resolutionNote, setResolutionNote] = useState('')

  const [users, setUsers] = useState([])
  const [userSearch, setUserSearch] = useState('')
  const [logs, setLogs] = useState([])

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')

  const loadOverview = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await getModerationStats()
      setStats(data)
    } catch (err) {
      setError(err?.message || 'No se pudieron cargar las métricas de moderación')
    } finally {
      setLoading(false)
    }
  }, [])

  const loadReports = useCallback(async (page = 1) => {
    setLoading(true)
    setError('')
    try {
      const data = await getModerationReports({
        estado: statusFilter,
        tipo_recurso: typeFilter,
        page,
        limit: 20
      })
      setReports(data.reports || [])
      setReportsPagination(data.pagination || { page: 1, total: 0, has_more: false })
    } catch (err) {
      setError(err?.message || 'No se pudieron cargar los reportes')
    } finally {
      setLoading(false)
    }
  }, [statusFilter, typeFilter])

  const loadUsers = useCallback(async (q = '') => {
    if (!isAdmin) return
    setLoading(true)
    setError('')
    try {
      const data = await getModerationUsers({ q, page: 1, limit: 25 })
      setUsers(data.users || [])
    } catch (err) {
      setError(err?.message || 'No se pudieron cargar los usuarios')
    } finally {
      setLoading(false)
    }
  }, [isAdmin])

  const loadLogs = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await getModerationLogs({ page: 1, limit: 30 })
      setLogs(data.logs || [])
    } catch (err) {
      setError(err?.message || 'No se pudo cargar el historial')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!isStaff) return
    let cancelled = false
    Promise.resolve().then(() => {
      if (cancelled) return
      if (activeTab === 'overview') loadOverview()
      else if (activeTab === 'reports') loadReports(1)
      else if (activeTab === 'users' && isAdmin) loadUsers(userSearch)
      else if (activeTab === 'logs') loadLogs()
    })
    return () => { cancelled = true }
  }, [activeTab, isStaff, isAdmin, loadOverview, loadReports, loadUsers, loadLogs, userSearch])

  if (!isStaff) {
    return (
      <section className='loop-page mod-page'>
        <div className='mod-card mod-denied'>
          <Shield size={32} />
          <h1>Acceso restringido</h1>
          <p>No tenés permisos de moderación o administración para ver esta sección.</p>
        </div>
      </section>
    )
  }

  async function handleUpdateReportStatus(reportId, estado) {
    setError('')
    setFeedback('')
    try {
      await resolveModerationReport(reportId, { estado, nota_resolucion: resolutionNote })
      setFeedback(`Reporte marcado como "${STATUS_LABELS[estado] || estado}".`)
      setSelectedReport(null)
      setResolutionNote('')
      loadReports(reportsPagination.page)
    } catch (err) {
      setError(err?.message || 'Error al actualizar el reporte')
    }
  }

  async function handleHideContent(tipo, recursoId) {
    if (!window.confirm(`¿Confirmás ocultar este ${tipo}? Esta acción es reversible mediante administración de base de datos.`)) {
      return
    }
    setError('')
    setFeedback('')
    try {
      await hideModeratedContent(tipo, recursoId, resolutionNote || 'Ocultado desde panel de moderación')
      setFeedback('Contenido ocultado correctamente.')
    } catch (err) {
      setError(err?.message || 'No se pudo ocultar el contenido')
    }
  }

  async function handleToggleUserActive(target) {
    const actionLabel = target.activo ? 'desactivar' : 'reactivar'
    const motivo = window.prompt(`Motivo para ${actionLabel} a @${target.username || target.nombre}:`)
    if (motivo === null) return
    setError('')
    setFeedback('')
    try {
      if (target.activo) {
        await deactivateModeratedUser(target._id, motivo)
      } else {
        await reactivateModeratedUser(target._id, motivo)
      }
      setFeedback(`Cuenta ${target.activo ? 'desactivada' : 'reactivada'} correctamente.`)
      loadUsers(userSearch)
    } catch (err) {
      setError(err?.message || 'Error actualizando el estado de la cuenta')
    }
  }

  async function handleRevokeSessions(target) {
    if (!window.confirm(`¿Revocar todas las sesiones activas de @${target.username || target.nombre}?`)) return
    setError('')
    setFeedback('')
    try {
      await revokeModeratedUserSessions(target._id, 'Revocación administrativa de sesiones')
      setFeedback('Sesiones revocadas correctamente.')
    } catch (err) {
      setError(err?.message || 'Error revocando sesiones')
    }
  }

  async function handleRoleChange(target, newRole) {
    if (!window.confirm(`¿Cambiar el rol de @${target.username || target.nombre} a "${newRole}"?`)) return
    setError('')
    setFeedback('')
    try {
      await updateModeratedUserRole(target._id, { rol: newRole, motivo: `Cambio de rol a ${newRole}` })
      setFeedback(`Rol actualizado a "${newRole}".`)
      loadUsers(userSearch)
    } catch (err) {
      setError(err?.message || 'No se pudo actualizar el rol')
    }
  }

  return (
    <section className='loop-page mod-page'>
      <header className='mod-header'>
        <div>
          <h1 className='mod-header__title'>
            <Shield size={22} /> Panel de Moderación {isAdmin ? 'y Administración' : ''}
          </h1>
          <p className='mod-header__subtitle'>
            Rol actual: <strong>{user.rol}</strong> — Todas las acciones quedan registradas en el historial.
          </p>
        </div>
      </header>

      <nav className='mod-tabs' aria-label='Secciones de moderación'>
        <button type='button' className={`mod-tab${activeTab === 'overview' ? ' mod-tab--active' : ''}`} onClick={() => setActiveTab('overview')}>
          <Shield size={16} /> Resumen
        </button>
        <button type='button' className={`mod-tab${activeTab === 'reports' ? ' mod-tab--active' : ''}`} onClick={() => setActiveTab('reports')}>
          <Flag size={16} /> Reportes
        </button>
        {isAdmin && (
          <button type='button' className={`mod-tab${activeTab === 'users' ? ' mod-tab--active' : ''}`} onClick={() => setActiveTab('users')}>
            <Users size={16} /> Usuarios y Roles
          </button>
        )}
        <button type='button' className={`mod-tab${activeTab === 'logs' ? ' mod-tab--active' : ''}`} onClick={() => setActiveTab('logs')}>
          <History size={16} /> Historial
        </button>
      </nav>

      {error && <div className='mod-alert mod-alert--error'>{error}</div>}
      {feedback && <div className='mod-alert mod-alert--ok'>{feedback}</div>}

      {activeTab === 'overview' && stats && (
        <div className='mod-overview'>
          <div className='mod-stats-grid'>
            <div className='mod-stat-card'>
              <span className='mod-stat-card__label'>Reportes pendientes</span>
              <strong className='mod-stat-card__value'>{stats.reports.pending}</strong>
            </div>
            <div className='mod-stat-card'>
              <span className='mod-stat-card__label'>En revisión</span>
              <strong className='mod-stat-card__value'>{stats.reports.reviewing}</strong>
            </div>
            <div className='mod-stat-card'>
              <span className='mod-stat-card__label'>Resueltos</span>
              <strong className='mod-stat-card__value'>{stats.reports.resolved}</strong>
            </div>
            <div className='mod-stat-card'>
              <span className='mod-stat-card__label'>Usuarios activos / inactivos</span>
              <strong className='mod-stat-card__value'>{stats.users.active} / {stats.users.deactivated}</strong>
            </div>
          </div>

          <div className='mod-card'>
            <h2>Acciones recientes</h2>
            {stats.recent_actions.length === 0 ? (
              <p className='mod-muted'>Todavía no hay acciones registradas.</p>
            ) : (
              <ul className='mod-list'>
                {stats.recent_actions.map((log) => (
                  <li key={log._id} className='mod-list__item'>
                    <div>
                      <strong>{log.accion}</strong> sobre <code>{log.tipo_objetivo}</code> ({log.resultado})
                      <p className='mod-muted'>{log.motivo || 'Sin motivo'}</p>
                    </div>
                    <span className='mod-muted'>
                      @{log.fk_id_actor?.username || 'staff'} · {new Date(log.fecha_creacion).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {activeTab === 'reports' && (
        <div className='mod-card'>
          <div className='mod-filters'>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label='Filtrar por estado'>
              <option value=''>Todos los estados</option>
              <option value='pending'>Pendientes</option>
              <option value='reviewing'>En revisión</option>
              <option value='resolved'>Resueltos</option>
              <option value='dismissed'>Desestimados</option>
            </select>
            <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} aria-label='Filtrar por tipo'>
              <option value=''>Todos los tipos</option>
              <option value='post'>Publicaciones</option>
              <option value='comment'>Comentarios</option>
              <option value='user'>Usuarios</option>
              <option value='community'>Comunidades</option>
              <option value='message'>Mensajes</option>
            </select>
          </div>

          {loading ? (
            <p className='mod-muted'>Cargando reportes...</p>
          ) : reports.length === 0 ? (
            <p className='mod-muted'>No hay reportes para los filtros seleccionados.</p>
          ) : (
            <ul className='mod-list'>
              {reports.map((rep) => (
                <li key={rep._id} className='mod-list__item'>
                  <div>
                    <span className={`mod-badge mod-badge--${rep.estado}`}>{STATUS_LABELS[rep.estado] || rep.estado}</span>{' '}
                    <strong>{rep.tipo_recurso}</strong> · Motivo: <em>{rep.motivo}</em>
                    <p className='mod-muted'>
                      Reportado por @{rep.fk_id_denunciante?.username || 'usuario'} · {new Date(rep.fecha_creacion).toLocaleString()}
                    </p>
                    {rep.descripcion && <p className='mod-desc'>{rep.descripcion}</p>}
                  </div>
                  <button type='button' className='mod-btn' onClick={() => { setSelectedReport(rep); setResolutionNote(rep.nota_resolucion || '') }}>
                    Revisar
                  </button>
                </li>
              ))}
            </ul>
          )}

          {selectedReport && (
            <div className='mod-detail'>
              <h3>Detalle del reporte ({selectedReport.tipo_recurso})</h3>
              <p className='mod-muted'>ID objetivo: <code>{selectedReport.recurso_id}</code></p>
              <textarea
                rows={3}
                placeholder='Nota de resolución o motivo...'
                value={resolutionNote}
                onChange={(e) => setResolutionNote(e.target.value)}
              />
              <div className='mod-actions'>
                <button type='button' className='mod-btn' onClick={() => handleUpdateReportStatus(selectedReport._id, 'reviewing')}>
                  En revisión
                </button>
                <button type='button' className='mod-btn mod-btn--primary' onClick={() => handleUpdateReportStatus(selectedReport._id, 'resolved')}>
                  Resolver
                </button>
                <button type='button' className='mod-btn' onClick={() => handleUpdateReportStatus(selectedReport._id, 'dismissed')}>
                  Desestimar
                </button>
                {(selectedReport.tipo_recurso === 'post' || selectedReport.tipo_recurso === 'comment') && (
                  <button type='button' className='mod-btn mod-btn--danger' onClick={() => handleHideContent(selectedReport.tipo_recurso, selectedReport.recurso_id)}>
                    <EyeOff size={14} /> Ocultar contenido
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'users' && isAdmin && (
        <div className='mod-card'>
          <div className='mod-filters'>
            <input
              type='search'
              placeholder='Buscar por nombre, username o email...'
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
            />
          </div>
          {loading ? (
            <p className='mod-muted'>Cargando usuarios...</p>
          ) : (
            <ul className='mod-list'>
              {users.map((u) => (
                <li key={u._id} className='mod-list__item'>
                  <div>
                    <strong>{u.nombre}</strong> (@{u.username || 'sin-username'}) · <span className='mod-badge'>{u.rol || 'user'}</span>{' '}
                    <span className={`mod-badge ${u.activo ? 'mod-badge--resolved' : 'mod-badge--pending'}`}>
                      {u.activo ? 'Activo' : 'Desactivado'}
                    </span>
                    <p className='mod-muted'>{u.email} · Registro: {new Date(u.fecha_creacion).toLocaleDateString()}</p>
                  </div>
                  {String(u._id) !== String(user._id) && (
                    <div className='mod-actions'>
                      {u.rol !== 'admin' && (
                        <button
                          type='button'
                          className='mod-btn'
                          onClick={() => handleRoleChange(u, u.rol === 'moderator' ? 'user' : 'moderator')}
                        >
                          {u.rol === 'moderator' ? 'Quitar moderador' : 'Hacer moderador'}
                        </button>
                      )}
                      <button type='button' className='mod-btn' onClick={() => handleRevokeSessions(u)}>
                        <KeyRound size={14} /> Revocar sesiones
                      </button>
                      <button type='button' className='mod-btn mod-btn--danger' onClick={() => handleToggleUserActive(u)}>
                        {u.activo ? <><Ban size={14} /> Desactivar</> : <><RotateCcw size={14} /> Reactivar</>}
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {activeTab === 'logs' && (
        <div className='mod-card'>
          <h2>Historial de auditoría</h2>
          {loading ? (
            <p className='mod-muted'>Cargando historial...</p>
          ) : logs.length === 0 ? (
            <p className='mod-muted'>Sin registros todavía.</p>
          ) : (
            <ul className='mod-list'>
              {logs.map((log) => (
                <li key={log._id} className='mod-list__item'>
                  <div>
                    <strong>{log.accion}</strong> · Objetivo: <code>{log.tipo_objetivo}:{log.objetivo_id}</code>
                    <p className='mod-muted'>{log.motivo || 'Sin motivo'} · Resultado: {log.resultado}</p>
                  </div>
                  <span className='mod-muted'>
                    @{log.fk_id_actor?.username || 'staff'} ({log.actor_rol}) · {new Date(log.fecha_creacion).toLocaleString()}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}
