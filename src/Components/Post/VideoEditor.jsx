import { useEffect, useRef, useState } from 'react'
import { Image as ImageIcon, Pause, Play, Scissors, Volume2, VolumeX, X } from 'lucide-react'
import './VideoEditor.css'

const FRAME_COUNT = 10
const MIN_CLIP_SECONDS = 0.5

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  return `${mins}:${String(secs).padStart(2, '0')}`
}

async function extractVideoFrames(srcUrl, duration, count = FRAME_COUNT) {
  if (!srcUrl || !Number.isFinite(duration) || duration <= 0) return []
  return new Promise((resolve) => {
    const video = document.createElement('video')
    video.src = srcUrl
    video.muted = true
    video.playsInline = true
    video.preload = 'auto'

    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    const frames = []
    let cancelled = false

    const cleanup = () => {
      video.removeAttribute('src')
      video.load()
    }

    video.onerror = () => {
      cleanup()
      resolve(frames)
    }

    video.onloadeddata = async () => {
      const targetW = 120
      const ratio = video.videoWidth && video.videoHeight ? video.videoHeight / video.videoWidth : 9 / 16
      canvas.width = targetW
      canvas.height = Math.max(48, Math.round(targetW * ratio))

      for (let i = 0; i < count; i++) {
        if (cancelled) break
        const seekTime = count === 1 ? 0 : Math.min(duration - 0.05, (duration * i) / (count - 1))
        await new Promise((res) => {
          const onSeeked = () => {
            video.removeEventListener('seeked', onSeeked)
            try {
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
              frames.push(canvas.toDataURL('image/jpeg', 0.6))
            } catch {
              // Ignore frame capture errors
            }
            res()
          }
          video.addEventListener('seeked', onSeeked, { once: true })
          try {
            video.currentTime = Math.max(0, seekTime)
          } catch {
            res()
          }
        })
      }
      cleanup()
      resolve(frames)
    }
  })
}

export default function VideoEditor({
  video,
  loading = false,
  uploadPct = 0,
  onChange,
  onClear,
  onCancelUpload
}) {
  const videoRef = useRef(null)
  const trackRef = useRef(null)
  const dragModeRef = useRef(null) // 'start' | 'end' | 'scrub' | 'cover'

  const [playing, setPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(video?.trimStart || 0)
  const [mode, setMode] = useState('trim') // 'trim' | 'cover'
  const [frames, setFrames] = useState([])
  const [mobileModalOpen, setMobileModalOpen] = useState(false)

  const duration = video?.duration || 0
  const trimStart = video?.trimStart || 0
  const trimEnd = video?.trimEnd || duration
  const posterTime = video?.posterTime ?? trimStart
  const muted = Boolean(video?.muted)
  const coverPosX = video?.coverPosX ?? 50
  const coverPosY = video?.coverPosY ?? 50
  const coverZoom = video?.coverZoom ?? 1

  useEffect(() => {
    let active = true
    if (!video?.previewUrl || !duration) {
      return undefined
    }
    extractVideoFrames(video.previewUrl, duration, FRAME_COUNT).then((result) => {
      if (active) setFrames(result)
    })
    return () => {
      active = false
    }
  }, [video?.previewUrl, duration])

  useEffect(() => {
    if (loading && videoRef.current && !videoRef.current.paused) {
      videoRef.current.pause()
    }
  }, [loading])

  function togglePlay() {
    const el = videoRef.current
    if (!el || loading) return
    if (el.paused) {
      if (el.currentTime < trimStart || el.currentTime >= trimEnd - 0.05) {
        el.currentTime = trimStart
      }
      el.play().catch(() => {})
    } else {
      el.pause()
    }
  }

  function toggleMute() {
    if (loading) return
    const nextMuted = !muted
    if (videoRef.current) {
      videoRef.current.muted = nextMuted
    }
    onChange({ muted: nextMuted })
  }

  function getTimeFromClientX(clientX) {
    const rect = trackRef.current?.getBoundingClientRect()
    if (!rect || !duration) return 0
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
    return Number((ratio * duration).toFixed(1))
  }

  function applyPointerTime(clientX, activeMode) {
    const t = getTimeFromClientX(clientX)
    if (activeMode === 'start') {
      const nextStart = Math.max(0, Math.min(t, Number((trimEnd - MIN_CLIP_SECONDS).toFixed(1))))
      const nextPoster = Math.max(nextStart, Math.min(posterTime, trimEnd))
      onChange({ trimStart: nextStart, posterTime: nextPoster })
      if (videoRef.current) {
        videoRef.current.currentTime = nextStart
      }
      setCurrentTime(nextStart)
    } else if (activeMode === 'end') {
      const nextEnd = Math.min(duration, Math.max(t, Number((trimStart + MIN_CLIP_SECONDS).toFixed(1))))
      const nextPoster = Math.max(trimStart, Math.min(posterTime, nextEnd))
      onChange({ trimEnd: nextEnd, posterTime: nextPoster })
      if (videoRef.current) {
        videoRef.current.currentTime = nextEnd
      }
      setCurrentTime(nextEnd)
    } else if (activeMode === 'cover') {
      const clamped = Math.max(trimStart, Math.min(t, trimEnd))
      onChange({ posterTime: clamped })
      if (videoRef.current) {
        if (!videoRef.current.paused) videoRef.current.pause()
        videoRef.current.currentTime = clamped
      }
      setCurrentTime(clamped)
    } else if (activeMode === 'scrub') {
      const clamped = Math.max(trimStart, Math.min(t, trimEnd))
      if (videoRef.current) {
        videoRef.current.currentTime = clamped
      }
      setCurrentTime(clamped)
    }
  }

  function handlePointerDown(event, targetMode) {
    if (loading || !duration) return
    event.preventDefault()
    event.stopPropagation()
    dragModeRef.current = targetMode
    event.currentTarget.setPointerCapture?.(event.pointerId)
    applyPointerTime(event.clientX, targetMode)
  }

  function handlePointerMove(event) {
    if (!dragModeRef.current) return
    event.preventDefault()
    applyPointerTime(event.clientX, dragModeRef.current)
  }

  function handlePointerUp(event) {
    if (!dragModeRef.current) return
    dragModeRef.current = null
    event.currentTarget.releasePointerCapture?.(event.pointerId)
  }

  const startPct = duration > 0 ? (trimStart / duration) * 100 : 0
  const endPct = duration > 0 ? (trimEnd / duration) * 100 : 100
  const playheadPct = duration > 0 ? Math.max(0, Math.min(100, (currentTime / duration) * 100)) : 0
  const coverPct = duration > 0 ? Math.max(startPct, Math.min(endPct, (posterTime / duration) * 100)) : 0
  const clippedDuration = Math.max(0, Number((trimEnd - trimStart).toFixed(1)))

  return (
    <div className={`capcut-editor${mobileModalOpen ? ' capcut-editor--mobile-modal' : ''}`}>
      {mobileModalOpen && (
        <div className='capcut-editor__mobile-header'>
          <span className='capcut-editor__mobile-title'>Editar video</span>
          <button
            type='button'
            className='capcut-editor__mobile-done'
            onClick={() => setMobileModalOpen(false)}
          >
            Listo
          </button>
        </div>
      )}

      <div className='capcut-editor__stage'>
        {mode === 'cover' && video?.customPosterPreviewUrl ? (
          <div className='capcut-editor__cover-preview-wrap'>
            <img
              src={video.customPosterPreviewUrl}
              alt='Vista previa de portada 16:9'
              className='capcut-editor__cover-preview-img'
              style={{
                objectPosition: `${coverPosX}% ${coverPosY}%`,
                transform: `scale(${coverZoom})`
              }}
            />
            <span className='capcut-editor__cover-badge'>Vista previa de portada (16:9)</span>
          </div>
        ) : (
        <video
          ref={videoRef}
          src={video.previewUrl}
          muted={muted}
          playsInline
          preload='metadata'
          className='capcut-editor__video'
          onClick={togglePlay}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onLoadedMetadata={(e) => {
            const dur = Number.isFinite(e.currentTarget.duration)
              ? Number(e.currentTarget.duration.toFixed(1))
              : 0
            if (dur > 0 && (!duration || trimEnd === 0)) {
              onChange({ duration: dur, trimEnd: dur, posterTime: 0 })
            }
          }}
          onTimeUpdate={(e) => {
            const t = e.currentTarget.currentTime
            setCurrentTime(t)
            if (trimEnd > 0 && t >= trimEnd) {
              e.currentTarget.pause()
              e.currentTarget.currentTime = trimStart
              setCurrentTime(trimStart)
            }
          }}
        />
        )}

        {!mobileModalOpen && !loading && (
          <button
            type='button'
            className='capcut-editor__mobile-open-btn'
            onClick={() => setMobileModalOpen(true)}
          >
            <Scissors size={14} />
            <span>Editar video</span>
          </button>
        )}

        {/* Botón chico de sonido arriba a la izquierda */}
        <button
          type='button'
          className={`capcut-editor__top-btn capcut-editor__top-btn--left${muted ? ' capcut-editor__top-btn--muted' : ''}`}
          onClick={toggleMute}
          disabled={loading}
          title={muted ? 'Activar sonido' : 'Silenciar video'}
          aria-label={muted ? 'Activar sonido' : 'Silenciar video'}
        >
          {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
        </button>

        {/* Botón cerrar / cancelar arriba a la derecha */}
        {loading ? (
          <button
            type='button'
            className='capcut-editor__top-btn capcut-editor__top-btn--right capcut-editor__top-btn--text'
            onClick={onCancelUpload}
          >
            <X size={14} />
            <span>Cancelar</span>
          </button>
        ) : (
          <button
            type='button'
            className='capcut-editor__top-btn capcut-editor__top-btn--right'
            onClick={onClear}
            title='Quitar video'
            aria-label='Quitar video'
          >
            <X size={15} />
          </button>
        )}

        {/* Play central solo cuando está pausado */}
        {!playing && !loading && (
          <button
            type='button'
            className='capcut-editor__center-play'
            onClick={togglePlay}
            aria-label='Reproducir vista previa'
          >
            <Play size={24} fill='currentColor' />
          </button>
        )}

        {/* Indicador de portada cuando está en modo Portada */}
        {mode === 'cover' && !loading && (
          <span className='capcut-editor__cover-badge'>
            Portada · {formatTime(posterTime)}
          </span>
        )}
      </div>

      {/* Línea de tiempo estilo CapCut */}
      {duration > 0 && (
        <div className='capcut-editor__controls'>
          <div className='capcut-editor__mode-bar'>
            <div className='capcut-editor__tabs'>
              <button
                type='button'
                className={`capcut-editor__tab${mode === 'trim' ? ' capcut-editor__tab--active' : ''}`}
                onClick={() => setMode('trim')}
                disabled={loading}
              >
                <Scissors size={13} />
                <span>Cortar</span>
              </button>
              <button
                type='button'
                className={`capcut-editor__tab${mode === 'cover' ? ' capcut-editor__tab--active' : ''}`}
                onClick={() => {
                  setMode('cover')
                  if (videoRef.current) {
                    videoRef.current.pause()
                    videoRef.current.currentTime = posterTime
                  }
                  setCurrentTime(posterTime)
                }}
                disabled={loading}
              >
                <ImageIcon size={13} />
                <span>Portada</span>
              </button>
            </div>

            <div className='capcut-editor__meta'>
              <button
                type='button'
                className='capcut-editor__mini-play'
                onClick={togglePlay}
                disabled={loading}
                aria-label={playing ? 'Pausar' : 'Reproducir'}
              >
                {playing ? <Pause size={13} /> : <Play size={13} />}
              </button>
              <span>{formatTime(clippedDuration)}</span>
            </div>
          </div>

          <div
            ref={trackRef}
            className='capcut-editor__timeline'
            onPointerDown={(e) => handlePointerDown(e, mode === 'cover' ? 'cover' : 'scrub')}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
          >
            {/* Tira de frames */}
            <div className='capcut-editor__filmstrip'>
              {frames.length > 0 ? (
                frames.map((src, idx) => (
                  <img
                    key={idx}
                    src={src}
                    alt=''
                    className='capcut-editor__frame'
                    draggable={false}
                  />
                ))
              ) : (
                <div className='capcut-editor__filmstrip-placeholder' />
              )}
            </div>

            {/* Zonas oscurecidas fuera del recorte */}
            <div className='capcut-editor__dim' style={{ left: 0, width: `${startPct}%` }} />
            <div className='capcut-editor__dim' style={{ left: `${endPct}%`, right: 0 }} />

            {/* Ventana de selección */}
            <div
              className='capcut-editor__selection'
              style={{ left: `${startPct}%`, width: `${Math.max(0, endPct - startPct)}%` }}
            >
              {mode === 'trim' && (
                <>
                  <div
                    className='capcut-editor__handle capcut-editor__handle--left'
                    onPointerDown={(e) => handlePointerDown(e, 'start')}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    role='slider'
                    aria-label='Inicio del recorte'
                    aria-valuemin={0}
                    aria-valuemax={duration}
                    aria-valuenow={trimStart}
                  >
                    <span className='capcut-editor__handle-grip' />
                  </div>
                  <div
                    className='capcut-editor__handle capcut-editor__handle--right'
                    onPointerDown={(e) => handlePointerDown(e, 'end')}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    role='slider'
                    aria-label='Fin del recorte'
                    aria-valuemin={0}
                    aria-valuemax={duration}
                    aria-valuenow={trimEnd}
                  >
                    <span className='capcut-editor__handle-grip' />
                  </div>
                </>
              )}
            </div>

            {/* Aguja de reproducción o selector de portada */}
            {mode === 'trim' ? (
              <div className='capcut-editor__playhead' style={{ left: `${playheadPct}%` }} />
            ) : (
              <div
                className='capcut-editor__cover-marker'
                style={{ left: `${coverPct}%` }}
                onPointerDown={(e) => handlePointerDown(e, 'cover')}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
              />
            )}
          </div>

          {mode === 'cover' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginTop: '0.65rem', flexWrap: 'wrap' }}>
              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  padding: '0.35rem 0.7rem',
                  borderRadius: '8px',
                  background: 'rgba(124, 58, 237, 0.18)',
                  border: '1px solid rgba(124, 58, 237, 0.45)',
                  color: '#f4f4f5',
                  fontSize: '0.8rem',
                  cursor: loading ? 'not-allowed' : 'pointer'
                }}
              >
                <ImageIcon size={14} />
                <span>{video?.customPosterPreviewUrl ? 'Cambiar foto de portada' : 'Elegir foto de galería'}</span>
                <input
                  type='file'
                  accept='image/*'
                  hidden
                  disabled={loading}
                  onChange={(e) => {
                    const imgFile = e.target.files?.[0]
                    e.target.value = ''
                    if (!imgFile) return
                    if (video?.customPosterPreviewUrl) {
                      URL.revokeObjectURL(video.customPosterPreviewUrl)
                    }
                    onChange({
                      customPosterFile: imgFile,
                      customPosterPreviewUrl: URL.createObjectURL(imgFile)
                    })
                  }}
                />
              </label>

              {video?.customPosterPreviewUrl && (
                <>
                  <button
                    type='button'
                    disabled={loading}
                    onClick={() => {
                      if (video?.customPosterPreviewUrl) {
                        URL.revokeObjectURL(video.customPosterPreviewUrl)
                      }
                      onChange({
                        customPosterFile: null,
                        customPosterPreviewUrl: '',
                        coverPosX: 50,
                        coverPosY: 50,
                        coverZoom: 1
                      })
                    }}
                    style={{
                      background: 'transparent',
                      border: '1px solid rgba(255,255,255,0.2)',
                      color: '#d4d4d8',
                      borderRadius: 6,
                      padding: '0.28rem 0.6rem',
                      fontSize: '0.75rem',
                      cursor: 'pointer'
                    }}
                  >
                    Usar frame del video
                  </button>

                  <div className='capcut-editor__cover-sliders'>
                    <label className='capcut-editor__cover-slider'>
                      <span>Vertical</span>
                      <input
                        type='range'
                        min={0}
                        max={100}
                        value={coverPosY}
                        disabled={loading}
                        onChange={(e) => onChange({ coverPosY: Number(e.target.value) })}
                      />
                    </label>
                    <label className='capcut-editor__cover-slider'>
                      <span>Horizontal</span>
                      <input
                        type='range'
                        min={0}
                        max={100}
                        value={coverPosX}
                        disabled={loading}
                        onChange={(e) => onChange({ coverPosX: Number(e.target.value) })}
                      />
                    </label>
                    <label className='capcut-editor__cover-slider'>
                      <span>Zoom</span>
                      <input
                        type='range'
                        min={1}
                        max={2.5}
                        step={0.05}
                        value={coverZoom}
                        disabled={loading}
                        onChange={(e) => onChange({ coverZoom: Number(e.target.value) })}
                      />
                    </label>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {loading && uploadPct > 0 && (
        <div className='capcut-editor__progress'>
          <div className='capcut-editor__progress-bar' style={{ width: `${uploadPct}%` }} />
        </div>
      )}
    </div>
  )
}
