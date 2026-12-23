import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Shield,
  LayoutDashboard,
  Flag,
  Users,
  FileWarning,
  Gavel,
  Scale,
  Building2,
  Activity,
  Ban,
  BarChart3,
  History,
  Bell,
  BookOpen,
  Download
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { getModerationUsers, revokeModeratedUserSessions, deactivateModeratedUser, reactivateModeratedUser } from '../../services/moderationService'
import {
  getMyTrustContext,
  getTrustDashboard,
  getTrustReports,
  getTrustReportDetail,
  updateTrustReport,
  getUserDossier,
  addUserNote,
  updateGranularUserRole,
  getSanctions,
  issueSanction,
  revokeSanction,
  moderateContentItem,
  createAppeal,
  getAppeals,
  resolveAppeal,
  getModeratedCommunities,
  moderateCommunity,
  getSuspiciousEvents,
  getBlocksAnalytics,
  getTrustAlerts,
  updateTrustAlert,
  getAuditLogs,
  getPolicies
} from '../../services/trustSafetyService'
import './ModerationScreen.css'

const NAV_MODULES = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, perm: 'view_dashboard' },
  { id: 'reports', label: 'Centro de Denuncias', icon: Flag, perm: 'view_reports' },
  { id: 'users', label: 'Expedientes y Roles', icon: Users, perm: 'view_user_dossier' },
  { id: 'sanctions', label: 'Sanciones', icon: Gavel, perm: 'view_user_dossier' },
  { id: 'appeals', label: 'Apelaciones', icon: Scale, perm: 'view_appeals' },
  { id: 'communities', label: 'Comunidades', icon: Building2, perm: 'moderate_communities' },
  { id: 'suspicious', label: 'Actividad Sospechosa', icon: Activity, perm: 'view_suspicious_activity' },
  { id: 'blocks', label: 'Bloqueos', icon: Ban, perm: 'view_blocks_analytics' },
  { id: 'analytics', label: 'Estadísticas & CSV', icon: BarChart3, perm: 'view_analytics' },
  { id: 'audit', label: 'Auditoría', icon: History, perm: 'view_audit_logs' },
  { id: 'alerts', label: 'Alertas', icon: Bell, perm: 'view_alerts' },
  { id: 'policies', label: 'Políticas', icon: BookOpen, perm: 'view_policies' }
]

const STATUS_LABELS = {
  new: 'Nueva',
  pending: 'Pendiente',
  reviewing: 'En revisión',
  assigned: 'Asignada',
  escalated: 'Escalada',
  resolved: 'Resuelta',
  dismissed: 'Rechazada',
  archived: 'Archivada'
}

export default function ModerationScreen() {
  const { user } = useAuth()
  const [trustCtx, setTrustCtx] = useState(null)
  const [activeTab, setActiveTab] = useState('dashboard')
  const [period, setPeriod] = useState('30d')

  const [dashboard, setDashboard] = useState(null)
  const [reports, setReports] = useState([])
  const [reportFilter, setReportFilter] = useState({ estado: '', tipo_recurso: '', gravedad: '', q: '' })
  const [selectedReportDetail, setSelectedReportDetail] = useState(null)
  const [reportNote, setReportNote] = useState('')

  const [users, setUsers] = useState([])
  const [userSearch, setUserSearch] = useState('')
  const [selectedDossier, setSelectedDossier] = useState(null)
  const [dossierNote, setDossierNote] = useState('')

  const [sanctions, setSanctions] = useState([])
  const [sanctionForm, setSanctionForm] = useState({
    fk_id_usuario: '',
    tipo: 'warning',
    restricciones: [],
    motivo: '',
    regla_infringida: '',
    duracion_horas: ''
  })

  const [appeals, setAppeals] = useState([])
  const [appealForm, setAppealForm] = useState({ fk_id_sancion: '', motivo: '', informacion_adicional: '' })
  const [communities, setCommunities] = useState([])
  const [suspiciousEvents, setSuspiciousEvents] = useState([])
  const [blocksData, setBlocksData] = useState(null)
  const [alerts, setAlerts] = useState([])
  const [auditLogs, setAuditLogs] = useState([])
  const [policies, setPolicies] = useState([])

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')

  const permissions = useMemo(() => trustCtx?.permissions || [], [trustCtx])
  const hasPerm = useCallback((p) => permissions.includes(p), [permissions])
  const isStaff = permissions.includes('view_dashboard') || permissions.includes('moderate_communities')

  const loadContext = useCallback(async () => {
    try {
      const ctx = await getMyTrustContext()
      setTrustCtx(ctx)
    } catch (err) {
      setError(err?.message || 'No se pudo cargar el contexto de Trust & Safety')
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    Promise.resolve().then(() => {
      if (!cancelled) loadContext()
    })
    return () => { cancelled = true }
  }, [loadContext])

  const loadTabData = useCallback(async () => {
    if (!trustCtx) return
    setLoading(true)
    setError('')
    try {
      if (activeTab === 'dashboard' && hasPerm('view_dashboard')) {
        setDashboard(await getTrustDashboard(period))
      } else if (activeTab === 'reports' && hasPerm('view_reports')) {
        const res = await getTrustReports({ ...reportFilter, page: 1, limit: 25 })
        setReports(res.reports || [])
      } else if (activeTab === 'users' && hasPerm('view_user_dossier')) {
        const res = await getModerationUsers({ q: userSearch, page: 1, limit: 25 }).catch(() => ({ users: [] }))
        setUsers(res.users || [])
      } else if (activeTab === 'sanctions' && hasPerm('view_user_dossier')) {
        const res = await getSanctions({ page: 1, limit: 25 })
        setSanctions(res.sanctions || [])
      } else if (activeTab === 'appeals' && hasPerm('view_appeals')) {
        const res = await getAppeals({ page: 1, limit: 25 })
        setAppeals(res.appeals || [])
      } else if (activeTab === 'communities' && hasPerm('moderate_communities')) {
        const res = await getModeratedCommunities({ page: 1, limit: 25 })
        setCommunities(res.communities || [])
      } else if (activeTab === 'suspicious' && hasPerm('view_suspicious_activity')) {
        const res = await getSuspiciousEvents({ page: 1, limit: 25 })
        setSuspiciousEvents(res.events || [])
      } else if (activeTab === 'blocks' && hasPerm('view_blocks_analytics')) {
        setBlocksData(await getBlocksAnalytics({ page: 1, limit: 25 }))
      } else if (activeTab === 'analytics' && hasPerm('view_analytics')) {
        setDashboard(await getTrustDashboard(period))
      } else if (activeTab === 'audit' && hasPerm('view_audit_logs')) {
        const res = await getAuditLogs({ page: 1, limit: 30 })
        setAuditLogs(res.logs || [])
      } else if (activeTab === 'alerts' && hasPerm('view_alerts')) {
        const res = await getTrustAlerts({ page: 1, limit: 25 })
        setAlerts(res.alerts || [])
      } else if (activeTab === 'policies') {
        setPolicies(await getPolicies())
      }
    } catch (err) {
      setError(err?.message || 'Error al cargar datos del módulo')
    } finally {
      setLoading(false)
    }
  }, [trustCtx, activeTab, period, reportFilter, userSearch, hasPerm])

  useEffect(() => {
    let cancelled = false
    Promise.resolve().then(() => {
      if (!cancelled) loadTabData()
    })
    return () => { cancelled = true }
  }, [loadTabData])

  async function handleOpenReport(reportId) {
    setError('')
    try {
      const detail = await getTrustReportDetail(reportId)
      setSelectedReportDetail(detail)
      setReportNote('')
    } catch (err) {
      setError(err?.message || 'No se pudo abrir el expediente de la denuncia')
    }
  }

  async function handleUpdateReport(reportId, estado) {
    setError('')
    setFeedback('')
    try {
      await updateTrustReport(reportId, { estado, nota_resolucion: reportNote })
      setFeedback(`Denuncia actualizada a "${STATUS_LABELS[estado] || estado}".`)
      await handleOpenReport(reportId)
      loadTabData()
    } catch (err) {
      setError(err?.message || 'No se pudo actualizar la denuncia')
    }
  }

  async function handleContentAction(tipo, recursoId, accion) {
    if (!window.confirm(`¿Confirmás ejecutar "${accion}" sobre este ${tipo}?`)) return
    setError('')
    setFeedback('')
    try {
      await moderateContentItem(tipo, recursoId, { accion, motivo: reportNote || `Acción ${accion} desde Trust & Safety` })
      setFeedback(`Acción "${accion}" aplicada correctamente.`)
    } catch (err) {
      setError(err?.message || 'Error al moderar contenido')
    }
  }

  async function handleOpenDossier(userId) {
    setError('')
    try {
      setSelectedDossier(await getUserDossier(userId))
      setDossierNote('')
    } catch (err) {
      setError(err?.message || 'No se pudo cargar el expediente del usuario')
    }
  }

  async function handleAddDossierNote(userId) {
    if (!dossierNote.trim()) return
    setError('')
    try {
      await addUserNote(userId, dossierNote)
      setFeedback('Nota interna registrada en el expediente.')
      handleOpenDossier(userId)
    } catch (err) {
      setError(err?.message || 'No se pudo agregar la nota')
    }
  }

  async function handleIssueSanction(e) {
    e.preventDefault()
    setError('')
    setFeedback('')
    try {
      await issueSanction({
        ...sanctionForm,
        duracion_horas: sanctionForm.duracion_horas ? Number(sanctionForm.duracion_horas) : null
      })
      setFeedback('Sanción aplicada y auditada correctamente.')
      setSanctionForm({ fk_id_usuario: '', tipo: 'warning', restricciones: [], motivo: '', regla_infringida: '', duracion_horas: '' })
      loadTabData()
    } catch (err) {
      setError(err?.message || 'No se pudo aplicar la sanción')
    }
  }

  async function handleRevokeSanction(sanctionId) {
    const motivo = window.prompt('Motivo de revocación de la sanción:')
    if (motivo === null) return
    setError('')
    try {
      await revokeSanction(sanctionId, motivo)
      setFeedback('Sanción revocada conservando su historial.')
      loadTabData()
    } catch (err) {
      setError(err?.message || 'No se pudo revocar la sanción')
    }
  }

  async function handleResolveAppeal(appealId, estado, decision) {
    const nota = window.prompt(`Nota de resolución (${estado}):`, '')
    if (nota === null) return
    setError('')
    try {
      await resolveAppeal(appealId, { estado, decision, nota_resolucion: nota })
      setFeedback(`Apelación marcada como ${estado}.`)
      loadTabData()
    } catch (err) {
      setError(err?.message || 'No se pudo resolver la apelación')
    }
  }

  async function handleSubmitMyAppeal(e) {
    e.preventDefault()
    setError('')
    setFeedback('')
    try {
      await createAppeal(appealForm)
      setFeedback('Tu apelación fue enviada y será revisada por un moderador independiente.')
      setAppealForm({ fk_id_sancion: '', motivo: '', informacion_adicional: '' })
      loadContext()
    } catch (err) {
      setError(err?.message || 'No se pudo enviar la apelación')
    }
  }

  async function handleCommunityAction(communityId, accion) {
    const motivo = window.prompt(`Motivo para ${accion} la comunidad:`)
    if (motivo === null) return
    setError('')
    try {
      await moderateCommunity(communityId, { accion, motivo })
      setFeedback(`Comunidad actualizada (${accion}).`)
      loadTabData()
    } catch (err) {
      setError(err?.message || 'No se pudo moderar la comunidad')
    }
  }

  async function handleRoleChange(targetId, newRole) {
    if (!window.confirm(`¿Confirmás cambiar el rol a "${newRole}"?`)) return
    setError('')
    try {
      await updateGranularUserRole(targetId, { rol: newRole, motivo: `Cambio de rol a ${newRole}` })
      setFeedback(`Rol actualizado a ${newRole}.`)
      loadTabData()
    } catch (err) {
      setError(err?.message || 'No se pudo actualizar el rol')
    }
  }

  // Vista para usuarios comunes: sus sanciones, apelaciones y políticas de LOOP
  if (trustCtx && !isStaff) {
    return (
      <section className='ts-page'>
        <header className='ts-header'>
          <div>
            <h1 className='ts-header__title'><Shield size={22} /> Centro de Seguridad y Apelaciones</h1>
            <p className='ts-header__subtitle'>Consultá el estado de tu cuenta, sanciones activas y presentá apelaciones.</p>
          </div>
          <span className='ts-role-pill'>{user?.rol || 'user'}</span>
        </header>

        {error && <div className='ts-alert ts-alert--error'>{error}</div>}
        {feedback && <div className='ts-alert ts-alert--ok'>{feedback}</div>}

        <div className='ts-card'>
          <h2 className='ts-card__title'>Mis sanciones ({trustCtx.my_sanctions?.length || 0})</h2>
          {!trustCtx.my_sanctions?.length ? (
            <p className='ts-muted'>Tu cuenta no registra sanciones activas ni históricas.</p>
          ) : (
            <ul className='ts-list'>
              {trustCtx.my_sanctions.map((s) => (
                <li key={s._id} className='ts-item'>
                  <div>
                    <span className='ts-badge'>{s.tipo}</span> <span className='ts-badge'>{s.estado}</span>
                    <p>{s.motivo}</p>
                    <p className='ts-muted'>Aplicada: {new Date(s.fecha_aplicacion).toLocaleString()}</p>
                  </div>
                  {s.apelable && s.estado === 'active' && (
                    <button type='button' className='ts-btn ts-btn--primary' onClick={() => setAppealForm((f) => ({ ...f, fk_id_sancion: s._id }))}>
                      Apelar sanción
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        {appealForm.fk_id_sancion && (
          <form className='ts-card' onSubmit={handleSubmitMyAppeal}>
            <h2 className='ts-card__title'>Presentar apelación</h2>
            <textarea
              className='ts-textarea'
              rows={3}
              required
              minLength={10}
              placeholder='Explicá por qué considerás que la sanción debe revisarse...'
              value={appealForm.motivo}
              onChange={(e) => setAppealForm((f) => ({ ...f, motivo: e.target.value }))}
            />
            <div className='ts-actions'>
              <button type='submit' className='ts-btn ts-btn--primary'>Enviar apelación</button>
              <button type='button' className='ts-btn' onClick={() => setAppealForm({ fk_id_sancion: '', motivo: '', informacion_adicional: '' })}>Cancelar</button>
            </div>
          </form>
        )}
      </section>
    )
  }

  const visibleModules = NAV_MODULES.filter((m) => hasPerm(m.perm))
  const maxCategory = Math.max(1, ...(dashboard?.charts?.by_category || []).map((c) => c.count))

  return (
    <section className='ts-page'>
      <header className='ts-header'>
        <div>
          <h1 className='ts-header__title'>
            <Shield size={24} /> LOOP Trust &amp; Safety
          </h1>
          <p className='ts-header__subtitle'>
            Plataforma centralizada de seguridad, moderación, sanciones, apelaciones y auditoría.
          </p>
        </div>
        <span className='ts-role-pill'>{trustCtx?.role || user?.rol}</span>
      </header>

      {error && <div className='ts-alert ts-alert--error'>{error}</div>}
      {feedback && <div className='ts-alert ts-alert--ok'>{feedback}</div>}

      <div className='ts-layout'>
        <nav className='ts-nav' aria-label='Módulos Trust & Safety'>
          {visibleModules.map((mod) => {
            const Icon = mod.icon
            return (
              <button
                key={mod.id}
                type='button'
                className={`ts-nav__btn${activeTab === mod.id ? ' ts-nav__btn--active' : ''}`}
                onClick={() => setActiveTab(mod.id)}
              >
                <Icon size={16} />
                <span>{mod.label}</span>
              </button>
            )
          })}
        </nav>

        <main className='ts-main'>
          {loading && <div className='ts-card'><p className='ts-muted'>Cargando datos en tiempo real...</p></div>}

          {!loading && activeTab === 'dashboard' && dashboard && (
            <>
              <div className='ts-card'>
                <div className='ts-card__header'>
                  <h2 className='ts-card__title'>Salud general de LOOP</h2>
                  <select className='ts-select' value={period} onChange={(e) => setPeriod(e.target.value)} aria-label='Período'>
                    <option value='7d'>Últimos 7 días</option>
                    <option value='30d'>Últimos 30 días</option>
                    <option value='90d'>Últimos 90 días</option>
                  </select>
                </div>
                <div className='ts-kpi-grid'>
                  <div className='ts-kpi'>
                    <span className='ts-kpi__label'>Usuarios activos / totales</span>
                    <strong className='ts-kpi__value'>{dashboard.kpis.active_users} / {dashboard.kpis.total_users}</strong>
                    <span className='ts-kpi__meta'>+{dashboard.kpis.new_users} nuevos ({period})</span>
                  </div>
                  <div className='ts-kpi'>
                    <span className='ts-kpi__label'>Denuncias pendientes</span>
                    <strong className='ts-kpi__value'>{dashboard.kpis.reports_pending}</strong>
                    <span className='ts-kpi__meta'>Críticas sin revisar: {dashboard.kpis.critical_unreviewed}</span>
                  </div>
                  <div className='ts-kpi'>
                    <span className='ts-kpi__label'>Resueltas / Rechazadas</span>
                    <strong className='ts-kpi__value'>{dashboard.kpis.reports_resolved} / {dashboard.kpis.reports_dismissed}</strong>
                    <span className='ts-kpi__meta'>Promedio: {dashboard.kpis.avg_resolution_hours}h</span>
                  </div>
                  <div className='ts-kpi'>
                    <span className='ts-kpi__label'>Suspendidos / Restringidos</span>
                    <strong className='ts-kpi__value'>{dashboard.kpis.suspended_users} / {dashboard.kpis.restricted_users}</strong>
                    <span className='ts-kpi__meta'>Apelaciones pendientes: {dashboard.kpis.pending_appeals}</span>
                  </div>
                </div>
              </div>

              <div className='ts-charts-grid'>
                <div className='ts-card'>
                  <h3 className='ts-card__title'>Denuncias por categoría ({period})</h3>
                  {dashboard.charts.by_category.length === 0 ? (
                    <p className='ts-muted'>Sin denuncias en este período.</p>
                  ) : (
                    dashboard.charts.by_category.map((c) => (
                      <div key={c.category} className='ts-bar-row'>
                        <span>{c.category}</span>
                        <div className='ts-bar-track'>
                          <div className='ts-bar-fill' style={{ width: `${Math.round((c.count / maxCategory) * 100)}%` }} />
                        </div>
                        <strong>{c.count}</strong>
                      </div>
                    ))
                  )}
                </div>

                <div className='ts-card'>
                  <h3 className='ts-card__title'>Alertas prioritarias</h3>
                  {dashboard.alerts.length === 0 ? (
                    <p className='ts-muted'>Sin alertas abiertas actualmente.</p>
                  ) : (
                    <ul className='ts-list'>
                      {dashboard.alerts.map((a) => (
                        <li key={a._id} className='ts-item'>
                          <div>
                            <span className={`ts-badge${a.prioridad === 'critical' ? ' ts-badge--critical' : ''}`}>{a.prioridad}</span>{' '}
                            <strong>{a.titulo}</strong>
                            <p className='ts-muted'>{a.descripcion}</p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </>
          )}

          {!loading && activeTab === 'reports' && (
            <div className='ts-card'>
              <div className='ts-card__header'>
                <h2 className='ts-card__title'>Centro de Denuncias</h2>
                <div className='ts-filters'>
                  <select className='ts-select' value={reportFilter.estado} onChange={(e) => setReportFilter((f) => ({ ...f, estado: e.target.value }))}>
                    <option value=''>Todos los estados</option>
                    {Object.entries(STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                  <select className='ts-select' value={reportFilter.gravedad} onChange={(e) => setReportFilter((f) => ({ ...f, gravedad: e.target.value }))}>
                    <option value=''>Toda gravedad</option>
                    <option value='low'>Baja</option>
                    <option value='medium'>Media</option>
                    <option value='high'>Alta</option>
                    <option value='critical'>Crítica</option>
                  </select>
                  <input
                    className='ts-input'
                    type='search'
                    placeholder='Buscar por ID o texto...'
                    value={reportFilter.q}
                    onChange={(e) => setReportFilter((f) => ({ ...f, q: e.target.value }))}
                  />
                </div>
              </div>

              {reports.length === 0 ? (
                <p className='ts-muted'>No hay denuncias para los filtros seleccionados.</p>
              ) : (
                <ul className='ts-list'>
                  {reports.map((rep) => (
                    <li key={rep._id} className='ts-item'>
                      <div>
                        <span className='ts-badge'>{STATUS_LABELS[rep.estado] || rep.estado}</span>{' '}
                        <span className={`ts-badge${rep.gravedad === 'critical' ? ' ts-badge--critical' : ''}`}>{rep.gravedad || 'medium'}</span>{' '}
                        <strong>{rep.tipo_recurso}</strong> · <em>{rep.motivo}</em>
                        <p className='ts-muted'>Denunciante: @{rep.fk_id_denunciante?.username || 'usuario'} · {new Date(rep.fecha_creacion).toLocaleString()}</p>
                      </div>
                      <button type='button' className='ts-btn' onClick={() => handleOpenReport(rep._id)}>Abrir expediente</button>
                    </li>
                  ))}
                </ul>
              )}

              {selectedReportDetail && (
                <div className='ts-detail-box'>
                  <h3>Expediente de denuncia #{selectedReportDetail.report._id.slice(-6)}</h3>
                  <p className='ts-muted'>
                    Recurso: <code>{selectedReportDetail.report.tipo_recurso}:{selectedReportDetail.report.recurso_id}</code> ·
                    Relacionadas: {selectedReportDetail.related_reports.length} · Sanciones: {selectedReportDetail.related_sanctions.length}
                  </p>
                  {selectedReportDetail.target_snapshot && (
                    <p className='ts-muted'>
                      Snapshot: {selectedReportDetail.target_snapshot.contenido || selectedReportDetail.target_snapshot.nombre || selectedReportDetail.target_snapshot.reason || 'Recurso disponible'}
                    </p>
                  )}
                  <textarea
                    className='ts-textarea'
                    rows={2}
                    placeholder='Nota de resolución o motivo...'
                    value={reportNote}
                    onChange={(e) => setReportNote(e.target.value)}
                  />
                  <div className='ts-actions'>
                    <button type='button' className='ts-btn' onClick={() => handleUpdateReport(selectedReportDetail.report._id, 'reviewing')}>En revisión</button>
                    <button type='button' className='ts-btn' onClick={() => handleUpdateReport(selectedReportDetail.report._id, 'escalated')}>Escalar</button>
                    <button type='button' className='ts-btn ts-btn--primary' onClick={() => handleUpdateReport(selectedReportDetail.report._id, 'resolved')}>Resolver</button>
                    <button type='button' className='ts-btn' onClick={() => handleUpdateReport(selectedReportDetail.report._id, 'dismissed')}>Rechazar</button>
                    {(selectedReportDetail.report.tipo_recurso === 'post' || selectedReportDetail.report.tipo_recurso === 'comment') && (
                      <button type='button' className='ts-btn ts-btn--danger' onClick={() => handleContentAction(selectedReportDetail.report.tipo_recurso, selectedReportDetail.report.recurso_id, 'hide')}>
                        <FileWarning size={14} /> Ocultar contenido
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {!loading && activeTab === 'users' && (
            <div className='ts-card'>
              <div className='ts-card__header'>
                <h2 className='ts-card__title'>Expedientes de Usuarios y Roles</h2>
                <input
                  className='ts-input'
                  type='search'
                  placeholder='Buscar usuario...'
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                />
              </div>
              <ul className='ts-list'>
                {users.map((u) => (
                  <li key={u._id} className='ts-item'>
                    <div>
                      <strong>{u.nombre}</strong> (@{u.username || 'sin-username'}) · <span className='ts-badge'>{u.rol}</span>{' '}
                      <span className={`ts-badge ${u.activo ? 'ts-badge--ok' : 'ts-badge--danger'}`}>{u.activo ? 'Activo' : 'Suspendido'}</span>
                    </div>
                    <div className='ts-actions'>
                      <button type='button' className='ts-btn' onClick={() => handleOpenDossier(u._id)}>Ver expediente</button>
                      {hasPerm('manage_roles') && String(u._id) !== String(user?._id) && (
                        <select className='ts-select' value={u.rol || 'user'} onChange={(e) => handleRoleChange(u._id, e.target.value)} aria-label='Cambiar rol'>
                          <option value='user'>user</option>
                          <option value='community_moderator'>community_moderator</option>
                          <option value='analyst'>analyst</option>
                          <option value='junior_moderator'>junior_moderator</option>
                          <option value='moderator'>moderator</option>
                          <option value='admin'>admin</option>
                        </select>
                      )}
                      {hasPerm('revoke_sessions') && (
                        <button type='button' className='ts-btn' onClick={() => revokeModeratedUserSessions(u._id, 'Revocación Trust & Safety').then(() => setFeedback('Sesiones revocadas.'))}>
                          Revocar sesiones
                        </button>
                      )}
                      {hasPerm('reactivate_user') && (
                        <button
                          type='button'
                          className='ts-btn ts-btn--danger'
                          onClick={() => (u.activo ? deactivateModeratedUser(u._id, 'Desactivado desde Trust & Safety') : reactivateModeratedUser(u._id, 'Reactivado desde Trust & Safety')).then(() => loadTabData())}
                        >
                          {u.activo ? 'Suspender' : 'Reactivar'}
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>

              {selectedDossier && (
                <div className='ts-detail-box'>
                  <h3>Expediente de @{selectedDossier.user.username || selectedDossier.user.nombre}</h3>
                  <div className='ts-kpi-grid'>
                    <div className='ts-kpi'><span className='ts-kpi__label'>Denuncias recibidas</span><strong>{selectedDossier.summary.reports_received}</strong></div>
                    <div className='ts-kpi'><span className='ts-kpi__label'>Infracciones confirmadas</span><strong>{selectedDossier.summary.confirmed_infractions}</strong></div>
                    <div className='ts-kpi'><span className='ts-kpi__label'>Sanciones activas</span><strong>{selectedDossier.summary.active_sanctions}</strong></div>
                    <div className='ts-kpi'><span className='ts-kpi__label'>Bloqueos recibidos</span><strong>{selectedDossier.summary.blocks_received}</strong></div>
                  </div>
                  <div className='ts-actions'>
                    <input className='ts-input' placeholder='Agregar nota interna...' value={dossierNote} onChange={(e) => setDossierNote(e.target.value)} />
                    <button type='button' className='ts-btn ts-btn--primary' onClick={() => handleAddDossierNote(selectedDossier.user._id)}>Guardar nota</button>
                  </div>
                </div>
              )}
            </div>
          )}

          {!loading && activeTab === 'sanctions' && (
            <>
              <form className='ts-card' onSubmit={handleIssueSanction}>
                <h2 className='ts-card__title'>Aplicar nueva sanción</h2>
                <div className='ts-form-grid'>
                  <input className='ts-input' required placeholder='ID de usuario (ObjectId)' value={sanctionForm.fk_id_usuario} onChange={(e) => setSanctionForm((f) => ({ ...f, fk_id_usuario: e.target.value }))} />
                  <select className='ts-select' value={sanctionForm.tipo} onChange={(e) => setSanctionForm((f) => ({ ...f, tipo: e.target.value }))}>
                    <option value='warning'>Advertencia</option>
                    <option value='restriction'>Restricción temporal</option>
                    <option value='partial_suspension'>Suspensión parcial</option>
                    <option value='temp_suspension'>Suspensión temporal</option>
                    <option value='perm_suspension'>Suspensión permanente</option>
                  </select>
                  <input className='ts-input' type='number' min='1' placeholder='Duración en horas (opcional)' value={sanctionForm.duracion_horas} onChange={(e) => setSanctionForm((f) => ({ ...f, duracion_horas: e.target.value }))} />
                  <input className='ts-input' placeholder='Regla infringida' value={sanctionForm.regla_infringida} onChange={(e) => setSanctionForm((f) => ({ ...f, regla_infringida: e.target.value }))} />
                </div>
                <textarea className='ts-textarea' rows={2} required placeholder='Motivo detallado de la sanción...' value={sanctionForm.motivo} onChange={(e) => setSanctionForm((f) => ({ ...f, motivo: e.target.value }))} />
                <div className='ts-actions'>
                  <button type='submit' className='ts-btn ts-btn--primary'>Aplicar sanción</button>
                </div>
              </form>

              <div className='ts-card'>
                <h2 className='ts-card__title'>Sanciones registradas ({sanctions.length})</h2>
                <ul className='ts-list'>
                  {sanctions.map((s) => (
                    <li key={s._id} className='ts-item'>
                      <div>
                        <span className='ts-badge'>{s.tipo}</span> <span className='ts-badge'>{s.estado}</span>{' '}
                        <strong>@{s.fk_id_usuario?.username || s.fk_id_usuario}</strong>
                        <p className='ts-muted'>{s.motivo}</p>
                      </div>
                      {s.estado === 'active' && hasPerm('revoke_sanction') && (
                        <button type='button' className='ts-btn ts-btn--danger' onClick={() => handleRevokeSanction(s._id)}>Revocar</button>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}

          {!loading && activeTab === 'appeals' && (
            <div className='ts-card'>
              <h2 className='ts-card__title'>Centro de Apelaciones</h2>
              {appeals.length === 0 ? <p className='ts-muted'>No hay apelaciones registradas.</p> : (
                <ul className='ts-list'>
                  {appeals.map((a) => (
                    <li key={a._id} className='ts-item'>
                      <div>
                        <span className='ts-badge'>{a.estado}</span> <strong>@{a.fk_id_usuario?.username || 'usuario'}</strong>
                        <p>{a.motivo}</p>
                        <p className='ts-muted'>Sanción: {a.fk_id_sancion?.tipo || 'N/A'}</p>
                      </div>
                      {hasPerm('resolve_appeals') && (a.estado === 'pending' || a.estado === 'reviewing') && (
                        <div className='ts-actions'>
                          <button type='button' className='ts-btn ts-btn--primary' onClick={() => handleResolveAppeal(a._id, 'approved', 'revoke')}>Aprobar y revocar</button>
                          <button type='button' className='ts-btn ts-btn--danger' onClick={() => handleResolveAppeal(a._id, 'rejected', 'uphold')}>Rechazar</button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {!loading && activeTab === 'communities' && (
            <div className='ts-card'>
              <h2 className='ts-card__title'>Moderación de Comunidades</h2>
              <ul className='ts-list'>
                {communities.map((c) => (
                  <li key={c._id} className='ts-item'>
                    <div>
                      <strong>{c.nombre}</strong> · <span className='ts-badge'>{c.suspendida ? 'Suspendida' : c.activa ? 'Activa' : 'Inactiva'}</span>{' '}
                      <span className='ts-badge'>Denuncias: {c.reports_count || 0}</span>
                      <p className='ts-muted'>{c.descripcion || 'Sin descripción'}</p>
                    </div>
                    {hasPerm('suspend_communities') && (
                      <div className='ts-actions'>
                        {c.suspendida ? (
                          <button type='button' className='ts-btn ts-btn--primary' onClick={() => handleCommunityAction(c._id, 'restore')}>Restaurar</button>
                        ) : (
                          <button type='button' className='ts-btn ts-btn--danger' onClick={() => handleCommunityAction(c._id, 'suspend')}>Suspender</button>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {!loading && activeTab === 'suspicious' && (
            <div className='ts-card'>
              <h2 className='ts-card__title'>Detección de Spam y Actividad Sospechosa</h2>
              {suspiciousEvents.length === 0 ? <p className='ts-muted'>Sin eventos sospechosos registrados.</p> : (
                <ul className='ts-list'>
                  {suspiciousEvents.map((ev) => (
                    <li key={ev._id} className='ts-item'>
                      <div>
                        <span className='ts-badge'>{ev.tipo_patron}</span> <span className='ts-badge'>{ev.severidad}</span>
                        <p className='ts-muted'>{ev.descripcion || 'Señal preventiva registrada (requiere revisión humana)'}</p>
                      </div>
                      <span className='ts-muted'>{new Date(ev.fecha_creacion).toLocaleString()}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {!loading && activeTab === 'blocks' && blocksData && (
            <div className='ts-card'>
              <h2 className='ts-card__title'>Analítica de Bloqueos (Total: {blocksData.total_blocks})</h2>
              <p className='ts-muted'>Los bloqueos personales no equivalen a sanciones administrativas y sus motivos privados no se exponen públicamente.</p>
              <ul className='ts-list'>
                {blocksData.most_blocked_accounts.map((row) => (
                  <li key={row.user_id} className='ts-item'>
                    <div>
                      <strong>@{row.user?.username || row.user_id}</strong>
                      <p className='ts-muted'>Último bloqueo: {new Date(row.last_block).toLocaleString()}</p>
                    </div>
                    <span className='ts-badge'>{row.blocks_count} bloqueos</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {!loading && activeTab === 'analytics' && dashboard && (
            <div className='ts-card'>
              <div className='ts-card__header'>
                <h2 className='ts-card__title'>Estadísticas Avanzadas y Exportación</h2>
                {hasPerm('export_reports_csv') && (
                  <a className='ts-btn ts-btn--primary' href={`/api/trust-safety/analytics/export.csv?period=${period}`} target='_blank' rel='noreferrer'>
                    <Download size={14} /> Exportar CSV ({period})
                  </a>
                )}
              </div>
              <p className='ts-muted'>
                Denuncias en período ({period}): <strong>{dashboard.kpis.reports_period}</strong> (período anterior: {dashboard.kpis.reports_period_prev}) ·
                Tiempo medio de resolución: <strong>{dashboard.kpis.avg_resolution_hours}h</strong>.
              </p>
            </div>
          )}

          {!loading && activeTab === 'audit' && (
            <div className='ts-card'>
              <h2 className='ts-card__title'>Auditoría Administrativa Inmutable</h2>
              <ul className='ts-list'>
                {auditLogs.map((log) => (
                  <li key={log._id} className='ts-item'>
                    <div>
                      <strong>{log.accion}</strong> · <code>{log.tipo_objetivo}:{log.objetivo_id}</code>
                      <p className='ts-muted'>{log.motivo || 'Sin motivo'} · Resultado: {log.resultado}</p>
                    </div>
                    <span className='ts-muted'>@{log.fk_id_actor?.username || 'staff'} ({log.actor_rol})</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {!loading && activeTab === 'alerts' && (
            <div className='ts-card'>
              <h2 className='ts-card__title'>Alertas Internas</h2>
              {alerts.length === 0 ? <p className='ts-muted'>Sin alertas registradas.</p> : (
                <ul className='ts-list'>
                  {alerts.map((al) => (
                    <li key={al._id} className='ts-item'>
                      <div>
                        <span className='ts-badge'>{al.prioridad}</span> <strong>{al.titulo}</strong>
                        <p className='ts-muted'>{al.descripcion}</p>
                      </div>
                      {hasPerm('manage_alerts') && al.estado === 'open' && (
                        <div className='ts-actions'>
                          <button type='button' className='ts-btn' onClick={() => updateTrustAlert(al._id, 'resolved').then(loadTabData)}>Resolver</button>
                          <button type='button' className='ts-btn' onClick={() => updateTrustAlert(al._id, 'dismissed').then(loadTabData)}>Descartar</button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {!loading && activeTab === 'policies' && (
            <div className='ts-card'>
              <h2 className='ts-card__title'>Políticas y Reglas de LOOP</h2>
              <ul className='ts-list'>
                {policies.map((pol) => (
                  <li key={pol.slug} className='ts-item'>
                    <div>
                      <strong>{pol.titulo}</strong> <span className='ts-badge'>v{pol.version || 1}</span>
                      <p>{pol.contenido}</p>
                      <p className='ts-muted'>Categoría asociada: {pol.categoria_denuncia} · Sanciones: {(pol.sanciones_aplicables || []).join(', ') || 'N/A'}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </main>
      </div>
    </section>
  )
}
