import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { acceptLegalTerms, rejectLegalTerms } from '../../services/authService'

const FALLBACK_LEGAL_VERSIONS = {
  terms: '1.0.0',
  privacy: '1.0.0',
  guidelines: '1.0.0'
}

export default function LegalAcceptanceGate() {
  const { user, refreshUser } = useAuth()
  const location = useLocation()
  const [submitting, setSubmitting] = useState(false)
  const [rejectedInfo, setRejectedInfo] = useState(null)
  const [error, setError] = useState('')

  // Siempre permitir acceder a documentos legales y a Configuracion (para poder eliminar la cuenta)
  if (!user || !user.email_verificado || location.pathname.startsWith('/legal') || location.pathname.startsWith('/settings')) {
    return null
  }

  const requiredVersions = user.current_legal_versions || FALLBACK_LEGAL_VERSIONS
  const acc = user.legal_acceptance
  const isUpToDate = user.needs_legal_acceptance === false || Boolean(
    acc &&
    acc.accepted_at &&
    acc.terms_version === requiredVersions.terms &&
    acc.privacy_version === requiredVersions.privacy &&
    acc.guidelines_version === requiredVersions.guidelines
  )

  if (isUpToDate) return null

  const displayVersion = requiredVersions.terms || FALLBACK_LEGAL_VERSIONS.terms

  async function handleAccept() {
    setSubmitting(true)
    setError('')
    try {
      await acceptLegalTerms()
      if (typeof refreshUser === 'function') await refreshUser()
      else window.location.reload()
    } catch (err) {
      setError(err?.message || 'No se pudo registrar tu aceptación')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleReject() {
    setSubmitting(true)
    setError('')
    try {
      const res = await rejectLegalTerms()
      setRejectedInfo(res?.data || { grace_days: 30 })
    } catch (err) {
      setError(err?.message || 'No se pudo registrar tu respuesta')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      role='dialog'
      aria-modal='true'
      aria-label='Aceptación de condiciones legales'
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        background: 'rgba(0, 0, 0, 0.82)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem'
      }}
    >
      <div
        style={{
          maxWidth: '480px',
          width: '100%',
          background: 'var(--surface, #121214)',
          border: '1px solid var(--crystal-border-accent, rgba(var(--accent-rgb), 0.4))',
          borderRadius: '16px',
          padding: '1.5rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.9rem'
        }}
      >
        <h2 style={{ margin: 0, fontSize: '1.25rem' }}>Condiciones de uso de LOOP</h2>
        <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.9rem', lineHeight: 1.5 }}>
          Para utilizar las funciones sociales de LOOP es necesario revisar y aceptar la versión {displayVersion} (publicada el 30 de diciembre de 2026) de nuestras{' '}
          <Link to='/legal/terms' target='_blank' rel='noreferrer'>Bases y Condiciones</Link>,{' '}
          <Link to='/legal/privacy' target='_blank' rel='noreferrer'>Política de Privacidad</Link> y{' '}
          <Link to='/legal/guidelines' target='_blank' rel='noreferrer'>Normas de Comunidad</Link>.
        </p>

        {rejectedInfo && (
          <div style={{ padding: '0.75rem', borderRadius: '10px', background: 'var(--error-bg)', border: '1px solid var(--error-border)', fontSize: '0.84rem' }}>
            No podrás utilizar las funciones sociales sin aceptar las condiciones vigentes. Tenés un plazo de gracia de {rejectedInfo.grace_days || 30} días para aceptarlas o{' '}
            <Link to='/settings' style={{ color: 'var(--primary-soft)', fontWeight: 600 }}>eliminar tu cuenta desde Configuración</Link>.
          </div>
        )}

        {error && <p style={{ margin: 0, color: 'var(--error)', fontSize: '0.84rem' }}>{error}</p>}

        <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          <button
            type='button'
            disabled={submitting}
            onClick={handleReject}
            style={{
              padding: '0.55rem 1rem',
              borderRadius: '10px',
              border: '1px solid var(--border)',
              background: 'transparent',
              color: 'var(--text-muted)',
              cursor: 'pointer'
            }}
          >
            Rechazar
          </button>
          <button
            type='button'
            disabled={submitting}
            onClick={handleAccept}
            style={{
              padding: '0.55rem 1.15rem',
              borderRadius: '10px',
              border: 'none',
              background: 'var(--primary, #8b5cf6)',
              color: '#fff',
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            {submitting ? 'Guardando...' : 'Aceptar y continuar'}
          </button>
        </div>
      </div>
    </div>
  )
}
