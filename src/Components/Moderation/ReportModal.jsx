import { useState } from 'react'
import { createReport } from '../../services/moderationService'
import './ReportModal.css'

const REASONS = [
  { value: 'spam', label: 'Spam o autopromoción abusiva' },
  { value: 'harassment', label: 'Acoso u hostigamiento' },
  { value: 'bullying', label: 'Bullying o intimidación' },
  { value: 'discrimination', label: 'Discriminación' },
  { value: 'hate_speech', label: 'Discurso de odio' },
  { value: 'impersonation', label: 'Suplantación de identidad' },
  { value: 'threats', label: 'Amenazas' },
  { value: 'nsfw', label: 'Contenido sexual inapropiado' },
  { value: 'violence', label: 'Contenido violento' },
  { value: 'scam', label: 'Estafas o fraude' },
  { value: 'misleading_ads', label: 'Publicidad engañosa' },
  { value: 'doxxing', label: 'Exposición de información personal' },
  { value: 'illegal_content', label: 'Contenido ilegal' },
  { value: 'fake_account', label: 'Cuenta falsa' },
  { value: 'misinformation', label: 'Desinformación' },
  { value: 'other', label: 'Otro motivo' }
]

export default function ReportModal({ tipoRecurso, recursoId, onClose }) {
  const [motivo, setMotivo] = useState('spam')
  const [descripcion, setDescripcion] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    if (submitting || sent) return
    setSubmitting(true)
    setError('')
    try {
      await createReport({ tipo_recurso: tipoRecurso, recurso_id: recursoId, motivo, descripcion })
      setSent(true)
    } catch (err) {
      setError(err?.message || 'No se pudo enviar el reporte')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className='report-modal-backdrop' role='dialog' aria-modal='true' aria-label='Reportar contenido' onClick={onClose}>
      <div className='report-modal-card' onClick={(e) => e.stopPropagation()}>
        <h3>Reportar {tipoRecurso}</h3>
        {sent ? (
          <div>
            <p className='report-modal-muted'>Gracias. Tu reporte fue registrado en Trust &amp; Safety y será revisado por el equipo.</p>
            <div className='report-modal-actions'>
              <button type='button' className='report-modal-btn report-modal-btn--primary' onClick={onClose}>Cerrar</button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <select value={motivo} onChange={(e) => setMotivo(e.target.value)} aria-label='Motivo del reporte'>
              {REASONS.map((r) => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </select>
            <textarea
              rows={3}
              maxLength={1000}
              placeholder='Detalles adicionales (opcional)...'
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
            />
            {error && <div className='report-modal-error'>{error}</div>}
            <div className='report-modal-actions'>
              <button type='button' className='report-modal-btn' onClick={onClose}>Cancelar</button>
              <button type='submit' className='report-modal-btn report-modal-btn--primary' disabled={submitting}>
                {submitting ? 'Enviando...' : 'Enviar reporte'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
