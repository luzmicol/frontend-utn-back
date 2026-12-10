import { useState } from 'react'
import { createReport } from '../../services/moderationService'
import './ReportModal.css'

const REASONS = [
  { value: 'spam', label: 'Spam o autopromoción abusiva' },
  { value: 'harassment', label: 'Acoso o intimidación' },
  { value: 'hate_speech', label: 'Discurso de odio' },
  { value: 'violence', label: 'Violencia o amenazas' },
  { value: 'misinformation', label: 'Información falsa o engañosa' },
  { value: 'nsfw', label: 'Contenido inapropiado (NSFW)' },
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
            <p className='report-modal-muted'>Gracias. Tu reporte fue registrado y será revisado por el equipo de moderación.</p>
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
