import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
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
  Download,
  Search,
  ChevronRight,
  ExternalLink,
  Zap,
  Clock,
  CheckCircle2,
  GitMerge
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { getModerationUsers, deactivateModeratedUser, reactivateModeratedUser } from '../../services/moderationService'
import {
  getMyTrustContext,
  getTrustDashboard,
  getTrustReports,
  getTrustReportDetail,
  updateTrustReport,
  mergeTrustReports,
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
  getPolicies,
  upsertPolicy,
  downloadReportsCsv
} from '../../services/trustSafetyService'
import { ReportsAreaChart, CategoryDonutChart, MiniSparkline } from '../../Components/Moderation/TrustCharts'
import './ModerationScreen.css'

const NAV_MODULES = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, perm: 'view_dashboard' },
  { id: 'reports', label: 'Centro de Denuncias', icon: Flag, perm: 'view_reports', countKey: 'reports_pending' },
  { id: 'users', label: 'Usuarios y Roles', icon: Users, perm: 'view_user_dossier' },
  { id: 'sanctions', label: 'Sanciones', icon: Gavel, perm: 'view_user_dossier' },
  { id: 'appeals', label: 'Apelaciones', icon: Scale, perm: 'view_appeals', countKey: 'pending_appeals' },
  { id: 'communities', label: 'Comunidades', icon: Building2, perm: 'moderate_communities' },
  { id: 'suspicious', label: 'Actividad Sospechosa', icon: Activity, perm: 'view_suspicious_activity' },
  { id: 'blocks', label: 'Bloqueos', icon: Ban, perm: 'view_blocks_analytics' },
  { id: 'analytics', label: 'Estadísticas & CSV', icon: BarChart3, perm: 'view_analytics' },
  { id: 'audit', label: 'Auditoría', icon: History, perm: 'view_audit_logs' },
  { id: 'alerts', label: 'Alertas', icon: Bell, perm: 'view_alerts', countKey: 'open_alerts' },
  { id: 'policies', label: 'Políticas', icon: BookOpen, perm: 'view_policies' }
]

const RESOURCE_LABELS = {
  post: 'Publicación',
  comment: 'Comentario',
  user: 'Perfil',
  community: 'Comunidad',
  message: 'Mensaje'
}

const REASON_LABELS = {
  spam: 'Spam o contenido engañoso',
  harassment: 'Acoso o intimidación',
  bullying: 'Acoso o intimidación',
  hate_speech: 'Odio o discriminación',
  discrimination: 'Odio o discriminación',
  nsfw: 'Contenido sexual o inapropiado',
  violence: 'Violencia o contenido peligroso',
  threats: 'Violencia o contenido peligroso',
  impersonation: 'Suplantación de identidad o fraude',
  scam: 'Suplantación de identidad o fraude',
  fake_account: 'Suplantación de identidad o fraude',
  misleading_ads: 'Spam o contenido engañoso',
  doxxing: 'Exposición de información personal',
  illegal_content: 'Contenido ilegal',
  misinformation: 'Desinformación',
  other: 'Otro motivo'
}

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

const RESTRICTION_OPTIONS = [
  { key: 'no_post', label: 'No publicar' },
  { key: 'no_comment', label: 'No comentar' },
  { key: 'no_message', label: 'No enviar mensajes' },
  { key: 'no_create_community', label: 'No crear comunidades' },
  { key: 'no_invite', label: 'No invitar a grupos' },
  { key: 'no_follow', label: 'No seguir cuentas' },
  { key: 'no_react', label: 'No reaccionar / repostear' },
  { key: 'no_upload_media', label: 'No subir multimedia' }
]

export default function ModerationScreen() {
  const { user } = useAuth()
  const [searchParams] = useSearchParams()
  const deepLinkedReportId = searchParams.get('report')
  const [trustCtx, setTrustCtx] = useState(null)
  const [activeTab, setActiveTab] = useState(() => (deepLinkedReportId ? 'reports' : 'dashboard'))
  const [period, setPeriod] = useState('30d')
  const [chartGranularity, setChartGranularity] = useState('day')
  const [globalQuery, setGlobalQuery] = useState('')

  const [dashboard, setDashboard] = useState(null)
  const [reports, setReports] = useState([])
  const [reportFilter, setReportFilter] = useState({ estado: '', tipo_recurso: '', gravedad: '', q: '' })
  const [selectedReportDetail, setSelectedReportDetail] = useState(null)
  const [reportNote, setReportNote] = useState('')

  const [users, setUsers] = useState([])
  const [userSearch, setUserSearch] = useState('')
  const [suspendTarget, setSuspendTarget] = useState(null)
  const [suspendDays, setSuspendDays] = useState(7)
  const [suspendOpenedAt, setSuspendOpenedAt] = useState(0)
  const [suspendReason, setSuspendReason] = useState('')
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleteReason, setDeleteReason] = useState('')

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
  const [editingPolicy, setEditingPolicy] = useState(null)

  const [loading, setLoading] = useState(false)
  const [exportingCsv, setExportingCsv] = useState(false)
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

  useEffect(() => {
    if (!deepLinkedReportId || !trustCtx || !hasPerm('view_reports')) return
    let cancelled = false
    getTrustReportDetail(deepLinkedReportId)
      .then((detail) => {
        if (!cancelled) {
          setActiveTab('reports')
          setSelectedReportDetail(detail)
        }
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [deepLinkedReportId, trustCtx, hasPerm])

  function handleGlobalSearch(e) {
    e.preventDefault()
    const q = globalQuery.trim()
    if (!q) return
    if (q.startsWith('@') && hasPerm('view_user_dossier')) {
      setUserSearch(q.slice(1))
      setActiveTab('users')
    } else if (hasPerm('view_reports')) {
      setReportFilter((prev) => ({ ...prev, q }))
      setActiveTab('reports')
    }
  }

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

  async function handleMergeDuplicates(primaryId, relatedReports) {
    const ids = relatedReports.map((r) => r._id)
    if (!ids.length || !window.confirm(`¿Fusionar ${ids.length} denuncia(s) duplicadas en este caso principal?`)) return
    setError('')
    try {
      await mergeTrustReports(primaryId, { duplicate_ids: ids, motivo: reportNote || 'Fusión de duplicados' })
      setFeedback(`Se fusionaron ${ids.length} denuncia(s) correctamente.`)
      await handleOpenReport(primaryId)
      loadTabData()
    } catch (err) {
      setError(err?.message || 'No se pudieron fusionar las denuncias')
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

  async function handleConfirmTempSuspend(e) {
    e.preventDefault()
    if (!suspendTarget || !suspendReason.trim()) return
    setError('')
    try {
      await issueSanction({
        fk_id_usuario: suspendTarget._id,
        tipo: 'temp_suspension',
        duracion_horas: Number(suspendDays) * 24,
        motivo: suspendReason.trim()
      })
      setFeedback(`Cuenta @${suspendTarget.username || suspendTarget.nombre} suspendida por ${suspendDays} día(s).`)
      setSuspendTarget(null)
      setSuspendReason('')
      await loadTabData()
    } catch (err) {
      setError(err?.message || 'No se pudo suspender la cuenta')
    }
  }

  async function handleConfirmDeleteUser(e) {
    e.preventDefault()
    if (!deleteTarget || !deleteReason.trim()) return
    setError('')
    try {
      await deactivateModeratedUser(deleteTarget._id, deleteReason.trim())
      setFeedback(`Cuenta @${deleteTarget.username || deleteTarget.nombre} eliminada correctamente.`)
      setDeleteTarget(null)
      setDeleteReason('')
      await loadTabData()
    } catch (err) {
      setError(err?.message || 'No se pudo eliminar la cuenta')
    }
  }

  function toggleRestriction(key) {
    setSanctionForm((prev) => {
      const exists = prev.restricciones.includes(key)
      return {
        ...prev,
        restricciones: exists ? prev.restricciones.filter((r) => r !== key) : [...prev.restricciones, key]
      }
    })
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

  async function handleExportCsv() {
    setExportingCsv(true)
    setError('')
    try {
      await downloadReportsCsv(period)
      setFeedback(`Informe CSV (${period}) descargado correctamente.`)
    } catch (err) {
      setError(err?.message || 'No se pudo descargar el CSV')
    } finally {
      setExportingCsv(false)
    }
  }

  async function handleSavePolicy(e) {
    e.preventDefault()
    if (!editingPolicy) return
    setError('')
    try {
      await upsertPolicy(editingPolicy.slug, {
        titulo: editingPolicy.titulo,
        contenido: editingPolicy.contenido,
        resumen: editingPolicy.resumen || '',
        categoria_denuncia: editingPolicy.categoria_denuncia || 'other',
        sanciones_aplicables: editingPolicy.sanciones_aplicables || [],
        motivo_cambio: editingPolicy.motivo_cambio || 'Actualización desde panel Trust & Safety'
      })
      setFeedback(`Política "${editingPolicy.titulo}" guardada con nueva versión auditada.`)
      setEditingPolicy(null)
      loadTabData()
    } catch (err) {
      setError(err?.message || 'No se pudo guardar la política')
    }
  }

  // Vista para usuarios comunes: sus sanciones y apelaciones
  if (trustCtx && !isStaff) {
    return (
      <section className='ts-page'>
        <div className='ts-hero'>
          <div className='ts-hero__brand'>
            <span className='ts-hero__shield'><Shield size={24} /></span>
            <div>
              <h1 className='ts-hero__title'>Centro de Seguridad y Apelaciones</h1>
              <p className='ts-hero__subtitle'>Consultá el estado de tu cuenta, sanciones activas y presentá apelaciones.</p>
            </div>
          </div>
          <span className='ts-role-pill'>{user?.rol || 'user'}</span>
        </div>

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
  const navCounts = {
    reports_pending: dashboard?.kpis?.reports_pending || 0,
    pending_appeals: dashboard?.kpis?.pending_appeals || 0,
    open_alerts: dashboard?.alerts?.length || 0
  }
  const sparkValues = (dashboard?.charts?.daily_reports || []).slice(-10).map((d) => d.count)

  return (
    <section className='ts-page'>
      <div className='ts-topbar'>
        <form className='ts-search-form' onSubmit={handleGlobalSearch}>
          <Search size={16} color='#8e8e93' />
          <input
            type='search'
            placeholder='Buscar denuncias o @usuario y presionar Enter...'
            value={globalQuery}
            onChange={(e) => setGlobalQuery(e.target.value)}
            aria-label='Buscar en Trust & Safety'
          />
        </form>
        <div className='ts-topbar__right'>
          <select className='ts-select' value={period} onChange={(e) => setPeriod(e.target.value)} aria-label='Período de análisis'>
            <option value='7d'>Últimos 7 días</option>
            <option value='30d'>Últimos 30 días</option>
            <option value='90d'>Últimos 90 días</option>
          </select>
          <span className='ts-role-pill'>{trustCtx?.role || user?.rol}</span>
        </div>
      </div>

      <div className='ts-hero'>
        <div className='ts-hero__brand'>
          <span className='ts-hero__shield'><Shield size={24} /></span>
          <div>
            <h1 className='ts-hero__title'>Trust &amp; Safety</h1>
            <p className='ts-hero__subtitle'>Panel centralizado de moderación, sanciones, apelaciones y seguridad de LOOP</p>
          </div>
        </div>
      </div>

      {error && <div className='ts-alert ts-alert--error'>{error}</div>}
      {feedback && <div className='ts-alert ts-alert--ok'>{feedback}</div>}

      <div className='ts-layout'>
        <nav className='ts-nav' aria-label='Módulos Trust & Safety'>
          {visibleModules.map((mod) => {
            const Icon = mod.icon
            const count = mod.countKey ? navCounts[mod.countKey] : 0
            return (
              <button
                key={mod.id}
                type='button'
                className={`ts-nav__btn${activeTab === mod.id ? ' ts-nav__btn--active' : ''}`}
                onClick={() => setActiveTab(mod.id)}
              >
                <span className='ts-nav__btn-left'>
                  <Icon size={16} />
                  <span>{mod.label}</span>
                </span>
                {count > 0 && <span className='ts-nav__count'>{count}</span>}
              </button>
            )
          })}
        </nav>

        <main className='ts-main'>
          {loading && <div className='ts-card'><p className='ts-muted'>Cargando datos en tiempo real...</p></div>}

          {!loading && activeTab === 'dashboard' && dashboard && (
            <>
              <div className='ts-kpi-grid'>
                <button type='button' className='ts-kpi' onClick={() => hasPerm('view_user_dossier') && setActiveTab('users')}>
                  <span className='ts-kpi__top'><Users size={15} /> Usuarios totales</span>
                  <strong className='ts-kpi__value'>{dashboard.kpis.total_users}</strong>
                  <span className='ts-kpi__meta'>Activos: {dashboard.kpis.active_users} · +{dashboard.kpis.new_users} ({period})</span>
                  <MiniSparkline values={sparkValues} />
                </button>
                <button type='button' className='ts-kpi' onClick={() => hasPerm('view_reports') && setActiveTab('reports')}>
                  <span className='ts-kpi__top'><Flag size={15} /> Denuncias recibidas</span>
                  <strong className='ts-kpi__value'>{dashboard.kpis.reports_total}</strong>
                  <span className='ts-kpi__meta'>En período: {dashboard.kpis.reports_period} (prev: {dashboard.kpis.reports_period_prev})</span>
                  <MiniSparkline values={sparkValues} />
                </button>
                <button type='button' className='ts-kpi' onClick={() => hasPerm('view_reports') && setActiveTab('reports')}>
                  <span className='ts-kpi__top'><Clock size={15} /> Pendientes</span>
                  <strong className='ts-kpi__value'>{dashboard.kpis.reports_pending}</strong>
                  <span className='ts-kpi__meta'>Críticas sin revisar: {dashboard.kpis.critical_unreviewed}</span>
                  <MiniSparkline values={sparkValues} />
                </button>
                <button type='button' className='ts-kpi' onClick={() => hasPerm('view_analytics') && setActiveTab('analytics')}>
                  <span className='ts-kpi__top'><CheckCircle2 size={15} /> Resueltas</span>
                  <strong className='ts-kpi__value'>{dashboard.kpis.reports_resolved}</strong>
                  <span className='ts-kpi__meta'>Promedio: {dashboard.kpis.avg_resolution_hours}h</span>
                  <MiniSparkline values={sparkValues} />
                </button>
                <button type='button' className='ts-kpi' onClick={() => hasPerm('view_user_dossier') && setActiveTab('sanctions')}>
                  <span className='ts-kpi__top'><Ban size={15} /> Suspendidos</span>
                  <strong className='ts-kpi__value'>{dashboard.kpis.suspended_users}</strong>
                  <span className='ts-kpi__meta'>Restringidos: {dashboard.kpis.restricted_users}</span>
                  <MiniSparkline values={sparkValues} />
                </button>
              </div>

              <div className='ts-analytics-grid'>
                <div className='ts-card'>
                  <div className='ts-card__header'>
                    <h2 className='ts-card__title'><BarChart3 size={16} /> Evolución de denuncias</h2>
                    <div className='ts-seg-control'>
                      {[['day', 'Día'], ['week', 'Semana'], ['month', 'Mes']].map(([g, label]) => (
                        <button
                          key={g}
                          type='button'
                          className={`ts-seg-btn${chartGranularity === g ? ' ts-seg-btn--active' : ''}`}
                          onClick={() => setChartGranularity(g)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <ReportsAreaChart dailyReports={dashboard.charts.daily_reports} granularity={chartGranularity} />
                </div>

                <div className='ts-card'>
                  <div className='ts-card__header'>
                    <h2 className='ts-card__title'><Shield size={16} /> Denuncias por categoría</h2>
                    <button type='button' className='ts-link-btn' onClick={() => setActiveTab('reports')}>Ver detalles →</button>
                  </div>
                  <CategoryDonutChart categories={dashboard.charts.by_category} />
                </div>

                <div className='ts-card'>
                  <div className='ts-card__header'>
                    <h2 className='ts-card__title'><Bell size={16} /> Alertas importantes</h2>
                    <button type='button' className='ts-link-btn' onClick={() => setActiveTab('alerts')}>Ver todas →</button>
                  </div>
                  {dashboard.alerts.length === 0 ? (
                    <p className='ts-muted'>Sin alertas abiertas actualmente.</p>
                  ) : (
                    <ul className='ts-list'>
                      {dashboard.alerts.slice(0, 4).map((a) => (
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

              <div className='ts-bottom-grid'>
                <div className='ts-card'>
                  <div className='ts-card__header'>
                    <h2 className='ts-card__title'><Flag size={16} /> Últimos reportes</h2>
                    <button type='button' className='ts-link-btn' onClick={() => setActiveTab('reports')}>Ver todos →</button>
                  </div>
                  {!dashboard.recent_reports?.length ? (
                    <p className='ts-muted'>Todavía no hay reportes registrados.</p>
                  ) : (
                    <div className='ts-table-wrap'>
                      <table className='ts-table'>
                        <thead>
                          <tr>
                            <th>Recurso</th>
                            <th>Motivo</th>
                            <th>Gravedad</th>
                            <th>Estado</th>
                            <th>Fecha</th>
                          </tr>
                        </thead>
                        <tbody>
                          {dashboard.recent_reports.map((rep) => (
                            <tr key={rep._id} onClick={() => { setActiveTab('reports'); handleOpenReport(rep._id) }}>
                              <td><strong>{rep.tipo_recurso}</strong> · @{rep.fk_id_denunciante?.username || 'usuario'}</td>
                              <td><span className='ts-badge'>{rep.motivo}</span></td>
                              <td><span className={`ts-badge${rep.gravedad === 'critical' ? ' ts-badge--critical' : ''}`}>{rep.gravedad || 'medium'}</span></td>
                              <td>{STATUS_LABELS[rep.estado] || rep.estado}</td>
                              <td className='ts-muted'>{new Date(rep.fecha_creacion).toLocaleDateString()}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div className='ts-card'>
                  <h2 className='ts-card__title'><Zap size={16} /> Acciones rápidas</h2>
                  <div className='ts-quick-list'>
                    {hasPerm('view_reports') && (
                      <button type='button' className='ts-quick-btn' onClick={() => setActiveTab('reports')}>
                        <span className='ts-quick-btn__left'><Flag size={15} /> Revisar denuncias</span>
                        <ChevronRight size={15} />
                      </button>
                    )}
                    {hasPerm('view_user_dossier') && (
                      <button type='button' className='ts-quick-btn' onClick={() => setActiveTab('users')}>
                        <span className='ts-quick-btn__left'><Users size={15} /> Gestionar usuarios</span>
                        <ChevronRight size={15} />
                      </button>
                    )}
                    {hasPerm('view_analytics') && (
                      <button type='button' className='ts-quick-btn' onClick={() => setActiveTab('analytics')}>
                        <span className='ts-quick-btn__left'><BarChart3 size={15} /> Ver estadísticas</span>
                        <ChevronRight size={15} />
                      </button>
                    )}
                    <button type='button' className='ts-quick-btn' onClick={() => setActiveTab('policies')}>
                      <span className='ts-quick-btn__left'><BookOpen size={15} /> Políticas y reglas</span>
                      <ChevronRight size={15} />
                    </button>
                  </div>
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
                        <strong>{RESOURCE_LABELS[rep.tipo_recurso] || rep.tipo_recurso}</strong> ·{' '}
                        <span>{REASON_LABELS[rep.motivo] || rep.motivo}</span>
                        <p className='ts-muted'>
                          {rep.fk_id_usuario_denunciado?.username
                            ? `Denunciado: @${rep.fk_id_usuario_denunciado.username} · `
                            : ''}
                          Denunciante: @{rep.fk_id_denunciante?.username || 'usuario'} ·{' '}
                          {new Date(rep.fecha_creacion).toLocaleString('es-AR')}
                        </p>
                      </div>
                      <button type='button' className='ts-btn' onClick={() => handleOpenReport(rep._id)}>Revisar</button>
                    </li>
                  ))}
                </ul>
              )}

              {selectedReportDetail && (() => {
                const rep = selectedReportDetail.report
                const snap = selectedReportDetail.target_snapshot
                const resourceLabel = RESOURCE_LABELS[rep.tipo_recurso] || 'Contenido'
                const reasonLabel = REASON_LABELS[rep.motivo] || rep.motivo
                const reportedUser = rep.fk_id_usuario_denunciado || snap?.fk_id_usuario || null
                const openTargetPath =
                  rep.tipo_recurso === 'post'
                    ? `/posts/${rep.recurso_id}`
                    : rep.tipo_recurso === 'user'
                      ? `/users/${rep.recurso_id}`
                      : rep.tipo_recurso === 'community'
                        ? `/communities/${rep.recurso_id}`
                        : rep.tipo_recurso === 'comment' && snap?.fk_id_publicacion
                          ? `/posts/${snap.fk_id_publicacion}`
                          : null
                const openTargetLabel =
                  rep.tipo_recurso === 'post'
                    ? 'Abrir publicación'
                    : rep.tipo_recurso === 'user'
                      ? 'Abrir perfil'
                      : rep.tipo_recurso === 'community'
                        ? 'Abrir comunidad'
                        : rep.tipo_recurso === 'comment'
                          ? 'Abrir publicación del comentario'
                          : null
                const previewImage = snap?.imagen_url || (Array.isArray(snap?.imagenes) && snap.imagenes[0]?.url) || ''

                return (
                <div className='ts-detail-box'>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
                    <h3 style={{ margin: 0 }}>
                      Denuncia de {resourceLabel.toLowerCase()} · {STATUS_LABELS[rep.estado] || rep.estado}
                    </h3>
                    {openTargetPath && openTargetLabel && (
                      <Link
                        to={openTargetPath}
                        state={
                          rep.tipo_recurso === 'comment'
                            ? { highlightCommentId: String(rep.recurso_id), fromModerationReport: rep._id }
                            : { fromModerationReport: rep._id }
                        }
                        className='ts-btn ts-btn--primary'
                        style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                      >
                        <ExternalLink size={14} />
                        <span>{openTargetLabel}</span>
                      </Link>
                    )}
                  </div>

                  {snap ? (
                    <div style={{ padding: '12px', borderRadius: '12px', background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border)' }}>
                      <p style={{ margin: '0 0 6px', fontSize: '0.88rem', color: 'var(--text)' }}>
                        {snap.contenido || snap.nombre || snap.bio || snap.reason || 'Contenido disponible para inspección.'}
                      </p>
                      {previewImage && (
                        <img
                          src={previewImage}
                          alt='Vista previa del contenido denunciado'
                          style={{ maxWidth: '100%', maxHeight: '220px', borderRadius: '10px', objectFit: 'cover', display: 'block', marginTop: '8px' }}
                        />
                      )}
                      {snap.activo === false && (
                        <p className='ts-muted' style={{ margin: '6px 0 0' }}>
                          Estado del contenido: oculto por moderación.
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className='ts-muted'>El contenido original ya no está disponible o fue eliminado.</p>
                  )}

                  <div className='ts-muted' style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '0.86rem' }}>
                    <span><strong>Motivo:</strong> {reasonLabel}</span>
                    {reportedUser && (
                      <span>
                        <strong>Usuario denunciado:</strong>{' '}
                        <Link to={`/users/${reportedUser._id}`} style={{ color: 'var(--primary-soft)' }}>
                          {reportedUser.nombre || 'Usuario'}{reportedUser.username ? ` (@${reportedUser.username})` : ''}
                        </Link>
                      </span>
                    )}
                    <span>
                      <strong>Denunciante:</strong>{' '}
                      {rep.fk_id_denunciante?._id ? (
                        <Link to={`/users/${rep.fk_id_denunciante._id}`} style={{ color: 'var(--primary-soft)' }}>
                          {rep.fk_id_denunciante.nombre || 'Usuario'}{rep.fk_id_denunciante.username ? ` (@${rep.fk_id_denunciante.username})` : ''}
                        </Link>
                      ) : 'Usuario'}
                    </span>
                    {rep.descripcion && (
                      <span><strong>Descripción:</strong> {rep.descripcion}</span>
                    )}
                    <span><strong>Recibida:</strong> {new Date(rep.fecha_creacion).toLocaleString('es-AR')}</span>
                  </div>

                  <textarea
                    className='ts-textarea'
                    rows={2}
                    placeholder='Nota de resolución o motivo (opcional)...'
                    value={reportNote}
                    onChange={(e) => setReportNote(e.target.value)}
                  />
                  <div className='ts-actions'>
                    <button type='button' className='ts-btn' onClick={() => handleUpdateReport(rep._id, 'reviewing')}>Poner en revisión</button>
                    {(rep.tipo_recurso === 'post' || rep.tipo_recurso === 'comment') && (
                      <>
                        <button type='button' className='ts-btn ts-btn--danger' onClick={() => handleContentAction(rep.tipo_recurso, rep.recurso_id, 'hide')}>
                          <FileWarning size={14} /> Retirar contenido
                        </button>
                        {hasPerm('restore_content') && (
                          <button type='button' className='ts-btn' onClick={() => handleContentAction(rep.tipo_recurso, rep.recurso_id, 'restore')}>
                            Restaurar contenido
                          </button>
                        )}
                      </>
                    )}
                    <button type='button' className='ts-btn ts-btn--primary' onClick={() => handleUpdateReport(rep._id, 'resolved')}>Resolver</button>
                    <button type='button' className='ts-btn' onClick={() => handleUpdateReport(rep._id, 'dismissed')}>Cerrar sin medidas</button>
                    {hasPerm('escalate_reports') && (
                      <button type='button' className='ts-btn' onClick={() => handleUpdateReport(rep._id, 'escalated')}>Escalar</button>
                    )}
                    {hasPerm('merge_reports') && selectedReportDetail.related_reports.length > 0 && (
                      <button type='button' className='ts-btn' onClick={() => handleMergeDuplicates(rep._id, selectedReportDetail.related_reports)}>
                        <GitMerge size={14} /> Fusionar duplicados ({selectedReportDetail.related_reports.length})
                      </button>
                    )}
                    {rep.tipo_recurso === 'post' && (
                      <>
                        <button type='button' className='ts-btn' onClick={() => handleContentAction('post', rep.recurso_id, 'mark_sensitive')}>Marcar sensible</button>
                        <button type='button' className='ts-btn' onClick={() => handleContentAction('post', rep.recurso_id, 'lock_comments')}>Bloquear comentarios</button>
                      </>
                    )}
                  </div>
                </div>
                )
              })()}
            </div>
          )}

          {!loading && activeTab === 'users' && (
            <div className='ts-card'>
              <div className='ts-card__header'>
                <h2 className='ts-card__title'>Usuarios</h2>
                <input
                  className='ts-input'
                  type='search'
                  placeholder='Buscar por nombre o @username...'
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                />
              </div>

              {users.length === 0 ? (
                <p className='ts-muted'>No se encontraron usuarios.</p>
              ) : (
                <ul className='ts-list'>
                  {users.map((u) => {
                    const isSelf = String(u._id) === String(user?._id)
                    const isSuperadminTarget = u.rol === 'superadmin'
                    const isAdminTarget = u.rol === 'admin' || isSuperadminTarget
                    const isModeratorTarget = u.rol === 'moderator'
                    const actorIsSuperadmin = (trustCtx?.role || user?.rol) === 'superadmin'
                    const canActOnTarget = actorIsSuperadmin ? !isSelf : (!isSelf && !isAdminTarget)
                    const canManageRole = hasPerm('manage_roles') && canActOnTarget
                    const canSuspendOrDelete = hasPerm('reactivate_user') && canActOnTarget

                    return (
                      <li key={u._id} className='ts-item'>
                        <div>
                          <Link to={`/users/${u._id}`} style={{ color: 'var(--text)', textDecoration: 'none', fontWeight: 600 }}>
                            {u.nombre}
                          </Link>{' '}
                          <span className='ts-muted'>@{u.username || 'sin-username'}</span>{' '}
                          <span className='ts-badge'>
                            {isAdminTarget ? 'Administrador' : isModeratorTarget ? 'Moderador' : 'Usuario'}
                          </span>{' '}
                          <span className={`ts-badge ${u.activo ? 'ts-badge--ok' : 'ts-badge--danger'}`}>
                            {u.activo ? 'Activo' : 'Suspendido'}
                          </span>
                        </div>

                        <div className='ts-actions'>
                          {canManageRole && (
                            <button
                              type='button'
                              className='ts-btn'
                              onClick={() => handleRoleChange(u._id, isModeratorTarget ? 'user' : 'moderator')}
                            >
                              {isModeratorTarget ? 'Quitar moderador' : 'Hacer moderador'}
                            </button>
                          )}

                          {canSuspendOrDelete && u.activo && (
                            <button
                              type='button'
                              className='ts-btn'
                              onClick={() => {
                                setDeleteTarget(null)
                                setSuspendTarget(u)
                                setSuspendDays(7)
                                setSuspendOpenedAt(Date.now())
                                setSuspendReason('')
                              }}
                            >
                              Suspender temporalmente
                            </button>
                          )}

                          {canSuspendOrDelete && !u.activo && (
                            <button
                              type='button'
                              className='ts-btn ts-btn--primary'
                              onClick={() => reactivateModeratedUser(u._id, 'Reactivado desde moderación').then(() => { setFeedback('Cuenta reactivada.'); loadTabData() })}
                            >
                              Reactivar
                            </button>
                          )}

                          {canSuspendOrDelete && u.activo && (
                            <button
                              type='button'
                              className='ts-btn ts-btn--danger'
                              onClick={() => {
                                setSuspendTarget(null)
                                setDeleteTarget(u)
                                setDeleteReason('')
                              }}
                            >
                              Eliminar cuenta
                            </button>
                          )}
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}

              {suspendTarget && (
                <form className='ts-detail-box' onSubmit={handleConfirmTempSuspend}>
                  <h3 style={{ margin: 0 }}>Suspender temporalmente a @{suspendTarget.username || suspendTarget.nombre}</h3>
                  <div className='ts-actions'>
                    {[1, 3, 7, 15, 30].map((days) => (
                      <button
                        key={days}
                        type='button'
                        className={`ts-btn${suspendDays === days ? ' ts-btn--primary' : ''}`}
                        onClick={() => setSuspendDays(days)}
                      >
                        {days} {days === 1 ? 'día' : 'días'}
                      </button>
                    ))}
                  </div>
                  <p className='ts-muted' style={{ margin: 0 }}>
                    La cuenta recuperará el acceso automáticamente el{' '}
                    <strong>
                      {new Date((suspendOpenedAt || 0) + suspendDays * 86400000).toLocaleString('es-AR')}
                    </strong>
                    .
                  </p>
                  <textarea
                    className='ts-textarea'
                    rows={2}
                    required
                    minLength={5}
                    placeholder='Motivo de la suspensión (obligatorio)...'
                    value={suspendReason}
                    onChange={(e) => setSuspendReason(e.target.value)}
                  />
                  <div className='ts-actions'>
                    <button type='button' className='ts-btn' onClick={() => setSuspendTarget(null)}>Cancelar</button>
                    <button type='submit' className='ts-btn ts-btn--primary'>Confirmar suspensión</button>
                  </div>
                </form>
              )}

              {deleteTarget && (
                <form className='ts-detail-box' onSubmit={handleConfirmDeleteUser}>
                  <h3 style={{ margin: 0 }}>Eliminar cuenta de @{deleteTarget.username || deleteTarget.nombre}</h3>
                  <p className='ts-muted' style={{ margin: 0 }}>
                    Esta acción desactivará la cuenta y revocará su acceso de forma inmediata. Indicá el motivo para el registro de moderación.
                  </p>
                  <textarea
                    className='ts-textarea'
                    rows={2}
                    required
                    minLength={5}
                    placeholder='Motivo de la eliminación (obligatorio)...'
                    value={deleteReason}
                    onChange={(e) => setDeleteReason(e.target.value)}
                  />
                  <div className='ts-actions'>
                    <button type='button' className='ts-btn' onClick={() => setDeleteTarget(null)}>Cancelar</button>
                    <button type='submit' className='ts-btn ts-btn--danger'>Confirmar eliminación</button>
                  </div>
                </form>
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
                {(sanctionForm.tipo === 'restriction' || sanctionForm.tipo === 'partial_suspension') && (
                  <div className='ts-checks-grid'>
                    {RESTRICTION_OPTIONS.map((opt) => (
                      <label key={opt.key} className='ts-check-label'>
                        <input
                          type='checkbox'
                          checked={sanctionForm.restricciones.includes(opt.key)}
                          onChange={() => toggleRestriction(opt.key)}
                        />
                        <span>{opt.label}</span>
                      </label>
                    ))}
                  </div>
                )}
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
                  <button type='button' className='ts-btn ts-btn--primary' onClick={handleExportCsv} disabled={exportingCsv}>
                    <Download size={14} /> {exportingCsv ? 'Exportando...' : `Exportar CSV (${period})`}
                  </button>
                )}
              </div>
              <p className='ts-muted'>
                Denuncias en período ({period}): <strong>{dashboard.kpis.reports_period}</strong> (período anterior: {dashboard.kpis.reports_period_prev}) ·
                Tiempo medio de resolución: <strong>{dashboard.kpis.avg_resolution_hours}h</strong>.
              </p>
              <ReportsAreaChart dailyReports={dashboard.charts.daily_reports} granularity={chartGranularity} />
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
              {editingPolicy && (
                <form className='ts-detail-box' onSubmit={handleSavePolicy}>
                  <h3>Editando política: {editingPolicy.titulo}</h3>
                  <input className='ts-input' required value={editingPolicy.titulo} onChange={(e) => setEditingPolicy((p) => ({ ...p, titulo: e.target.value }))} />
                  <textarea className='ts-textarea' rows={4} required value={editingPolicy.contenido} onChange={(e) => setEditingPolicy((p) => ({ ...p, contenido: e.target.value }))} />
                  <input className='ts-input' placeholder='Motivo del cambio (auditado)...' value={editingPolicy.motivo_cambio || ''} onChange={(e) => setEditingPolicy((p) => ({ ...p, motivo_cambio: e.target.value }))} />
                  <div className='ts-actions'>
                    <button type='submit' className='ts-btn ts-btn--primary'>Guardar nueva versión</button>
                    <button type='button' className='ts-btn' onClick={() => setEditingPolicy(null)}>Cancelar</button>
                  </div>
                </form>
              )}
              <ul className='ts-list'>
                {policies.map((pol) => (
                  <li key={pol.slug} className='ts-item'>
                    <div>
                      <strong>{pol.titulo}</strong> <span className='ts-badge'>v{pol.version || 1}</span>
                      <p>{pol.contenido}</p>
                      <p className='ts-muted'>Categoría asociada: {pol.categoria_denuncia} · Sanciones: {(pol.sanciones_aplicables || []).join(', ') || 'N/A'}</p>
                    </div>
                    {hasPerm('manage_policies') && (
                      <button type='button' className='ts-btn' onClick={() => setEditingPolicy({ ...pol, motivo_cambio: '' })}>Editar versión</button>
                    )}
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
