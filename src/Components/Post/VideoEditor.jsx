import { useEffect, useRef, useState } from 'react'
import {
  Check,
  Image as ImageIcon,
  Minus,
  Move,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Scissors,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X
} from 'lucide-react'
import './VideoEditor.css'

const FRAME_COUNT = 10
const MIN_CLIP_SECONDS = 0.5
const MAX_VIDEO_DURATION_SECONDS = 180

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
  const coverDragRef = useRef(null) // { startX, startY, startPosX, startPosY, width, height }

  const [playing, setPlaying] = useState(false)
  const [draggingCover, setDraggingCover] = useState(false)
  const [currentTime, setCurrentTime] = useState(video?.trimStart || 0)
  const [mode, setMode] = useState('trim') // 'trim' | 'audio' | 'cover'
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

  const isTrimmed = Boolean(
    duration > 0 && (trimStart > 0.05 || trimEnd < duration - 0.1)
  )
  const hasCustomCover = Boolean(video?.customPosterPreviewUrl)
  const hasAnyEdits = isTrimmed || muted || hasCustomCover || posterTime > 0.05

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

  function previewTrimmedClip() {
    const el = videoRef.current
    if (!el || loading) return
    el.currentTime = trimStart
    setCurrentTime(trimStart)
    el.play().catch(() => {})
  }

  function toggleMute() {
    if (loading) return
    const nextMuted = !muted
    if (videoRef.current) {
      videoRef.current.muted = nextMuted
    }
    onChange({ muted: nextMuted })
  }

  function handleResetAll() {
    if (loading) return
    if (video?.customPosterPreviewUrl) {
      URL.revokeObjectURL(video.customPosterPreviewUrl)
    }
    if (videoRef.current) {
      videoRef.current.muted = false
      videoRef.current.currentTime = 0
    }
    setCurrentTime(0)
    onChange({
      trimStart: 0,
      trimEnd: duration,
      posterTime: 0,
      muted: false,
      customPosterFile: null,
      customPosterPreviewUrl: '',
      coverPosX: 50,
      coverPosY: 50,
      coverZoom: 1
    })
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

  function handleCoverPointerDown(event) {
    if (loading || !hasCustomCover) return
    event.preventDefault()
    const rect = event.currentTarget.getBoundingClientRect()
    coverDragRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      startPosX: coverPosX,
      startPosY: coverPosY,
      width: Math.max(1, rect.width),
      height: Math.max(1, rect.height)
    }
    setDraggingCover(true)
    event.currentTarget.setPointerCapture?.(event.pointerId)
  }

  function handleCoverPointerMove(event) {
    const drag = coverDragRef.current
    if (!drag) return
    event.preventDefault()
    // Deslizar hacia arriba/izquierda desplaza el encuadre de forma natural
    const sensitivity = 120 / Math.max(1, coverZoom)
    const dxPct = ((drag.startX - event.clientX) / drag.width) * sensitivity
    const dyPct = ((drag.startY - event.clientY) / drag.height) * sensitivity
    const nextX = Math.max(0, Math.min(100, Math.round(drag.startPosX + dxPct)))
    const nextY = Math.max(0, Math.min(100, Math.round(drag.startPosY + dyPct)))
    onChange({ coverPosX: nextX, coverPosY: nextY })
  }

  function handleCoverPointerUp(event) {
    if (!coverDragRef.current) return
    coverDragRef.current = null
    setDraggingCover(false)
    event.currentTarget.releasePointerCapture?.(event.pointerId)
  }

  function adjustCoverZoom(delta) {
    if (loading) return
    const next = Math.max(1, Math.min(2.5, Number((coverZoom + delta).toFixed(2))))
    onChange({ coverZoom: next })
  }

  const startPct = duration > 0 ? (trimStart / duration) * 100 : 0
  const endPct = duration > 0 ? (trimEnd / duration) * 100 : 100
  const playheadPct = duration > 0 ? Math.max(0, Math.min(100, (currentTime / duration) * 100)) : 0
  const coverPct = duration > 0 ? Math.max(startPct, Math.min(endPct, (posterTime / duration) * 100)) : 0
  const clippedDuration = Math.max(0, Number((trimEnd - trimStart).toFixed(1)))

  return (
    <div className={`loop-studio${mobileModalOpen ? ' loop-studio--mobile-modal' : ''}`}>
      {/* Header del Studio */}
      <div className='loop-studio__header'>
        <div className='loop-studio__header-left'>
          <span className='loop-studio__brand'>Video Studio</span>
          <div className='loop-studio__badges'>
            {isTrimmed && (
              <span className='loop-studio__badge loop-studio__badge--accent'>
                {formatTime(clippedDuration)}
              </span>
            )}
            {muted && (
              <span className='loop-studio__badge'>Sin audio</span>
            )}
            {hasCustomCover && (
              <span className='loop-studio__badge'>Portada propia</span>
            )}
          </div>
        </div>

        <div className='loop-studio__header-actions'>
          {hasAnyEdits && !loading && (
            <button
              type='button'
              className='loop-studio__ghost-btn'
              onClick={handleResetAll}
              title='Restablecer cambios'
            >
              <RotateCcw size={13} />
              <span>Restablecer</span>
            </button>
          )}

          {mobileModalOpen ? (
            <button
              type='button'
              className='loop-studio__done-btn'
              onClick={() => setMobileModalOpen(false)}
            >
              <Check size={14} />
              <span>Listo</span>
            </button>
          ) : loading ? (
            <button
              type='button'
              className='loop-studio__danger-btn'
              onClick={onCancelUpload}
            >
              <X size={13} />
              <span>Cancelar</span>
            </button>
          ) : (
            <button
              type='button'
              className='loop-studio__icon-btn'
              onClick={onClear}
              title='Quitar video'
              aria-label='Quitar video'
            >
              <X size={15} />
            </button>
          )}
        </div>
      </div>

      {/* Escenario principal */}
      <div className='loop-studio__stage'>
        {mode === 'cover' && hasCustomCover ? (
          <div
            className={`loop-studio__feed-preview${draggingCover ? ' is-dragging' : ''}`}
            onPointerDown={handleCoverPointerDown}
            onPointerMove={handleCoverPointerMove}
            onPointerUp={handleCoverPointerUp}
            onPointerCancel={handleCoverPointerUp}
            onWheel={(e) => {
              e.preventDefault()
              adjustCoverZoom(e.deltaY < 0 ? 0.1 : -0.1)
            }}
          >
            <img
              src={video.customPosterPreviewUrl}
              alt='Vista previa de portada en el feed'
              className='loop-studio__feed-preview-img'
              draggable={false}
              style={{
                objectPosition: `${coverPosX}% ${coverPosY}%`,
                transform: `scale(${coverZoom})`
              }}
            />
            <div className='loop-studio__crop-frame' aria-hidden='true' />
            <span className='loop-studio__feed-preview-pill'>
              <Move size={12} />
              <span>Deslizá para encuadrar · 16:9</span>
            </span>
            <div
              className='loop-studio__zoom-controls'
              onPointerDown={(e) => e.stopPropagation()}
            >
              <button
                type='button'
                className='loop-studio__zoom-btn'
                onClick={() => adjustCoverZoom(-0.15)}
                disabled={loading || coverZoom <= 1}
                aria-label='Alejar portada'
                title='Alejar'
              >
                <Minus size={14} />
              </button>
              <span className='loop-studio__zoom-val'>{Math.round(coverZoom * 100)}%</span>
              <button
                type='button'
                className='loop-studio__zoom-btn'
                onClick={() => adjustCoverZoom(0.15)}
                disabled={loading || coverZoom >= 2.5}
                aria-label='Acercar portada'
                title='Acercar'
              >
                <Plus size={14} />
              </button>
            </div>
          </div>
        ) : (
          <video
            ref={videoRef}
            src={video.previewUrl}
            muted={muted}
            playsInline
            preload='metadata'
            className='loop-studio__video'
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

        {/* Play minimalista central cuando está pausado */}
        {!playing && !loading && !(mode === 'cover' && hasCustomCover) && (
          <button
            type='button'
            className='loop-studio__center-play'
            onClick={togglePlay}
            aria-label='Reproducir vista previa'
          >
            <Play size={40} fill='currentColor' strokeWidth={1.5} />
          </button>
        )}

        {/* Indicador de tiempo discreto */}
        {!(mode === 'cover' && hasCustomCover) && duration > 0 && (
          <div className='loop-studio__stage-meta'>
            <span>{formatTime(currentTime)} / {formatTime(duration)}</span>
          </div>
        )}

        {/* Botón para abrir modal en mobile */}
        {!mobileModalOpen && !loading && (
          <button
            type='button'
            className='loop-studio__mobile-trigger'
            onClick={() => setMobileModalOpen(true)}
          >
            <SlidersHorizontal size={14} />
            <span>Editar video</span>
          </button>
        )}
      </div>

      {/* Barra de progreso de subida */}
      {loading && uploadPct > 0 && (
        <div className='loop-studio__progress'>
          <div className='loop-studio__progress-bar' style={{ width: `${uploadPct}%` }} />
        </div>
      )}

      {/* Panel de herramientas */}
      {duration > 0 && (
        <div className='loop-studio__panel'>
          {/* Navegación por pestañas */}
          <div className='loop-studio__tabs' role='tablist' aria-label='Herramientas de video'>
            <button
              type='button'
              role='tab'
              aria-selected={mode === 'trim'}
              className={`loop-studio__tab${mode === 'trim' ? ' loop-studio__tab--active' : ''}`}
              onClick={() => setMode('trim')}
              disabled={loading}
            >
              <Scissors size={14} />
              <span>Recortar</span>
            </button>
            <button
              type='button'
              role='tab'
              aria-selected={mode === 'audio'}
              className={`loop-studio__tab${mode === 'audio' ? ' loop-studio__tab--active' : ''}`}
              onClick={() => setMode('audio')}
              disabled={loading}
            >
              {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
              <span>Audio</span>
            </button>
            <button
              type='button'
              role='tab'
              aria-selected={mode === 'cover'}
              className={`loop-studio__tab${mode === 'cover' ? ' loop-studio__tab--active' : ''}`}
              onClick={() => setMode('cover')}
              disabled={loading}
            >
              <ImageIcon size={14} />
              <span>Portada</span>
            </button>
          </div>

          {/* Pestaña 1: Recortar */}
          {mode === 'trim' && (
            <div className='loop-studio__section'>
              <div className='loop-studio__trim-meta'>
                <div className='loop-studio__trim-stat'>
                  <span className='loop-studio__stat-label'>Inicio</span>
                  <span className='loop-studio__stat-val'>{formatTime(trimStart)}</span>
                </div>
                <div className='loop-studio__trim-stat loop-studio__trim-stat--center'>
                  <span className='loop-studio__stat-label'>Duración final</span>
                  <span className='loop-studio__stat-val loop-studio__stat-val--accent'>
                    {formatTime(clippedDuration)}
                    <small> / máx {formatTime(MAX_VIDEO_DURATION_SECONDS)}</small>
                  </span>
                </div>
                <div className='loop-studio__trim-stat loop-studio__trim-stat--right'>
                  <span className='loop-studio__stat-label'>Fin</span>
                  <span className='loop-studio__stat-val'>{formatTime(trimEnd)}</span>
                </div>
              </div>

              <div
                ref={trackRef}
                className='loop-studio__timeline'
                onPointerDown={(e) => handlePointerDown(e, 'scrub')}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
              >
                <div className='loop-studio__filmstrip'>
                  {frames.length > 0 ? (
                    frames.map((src, idx) => (
                      <img key={idx} src={src} alt='' className='loop-studio__frame' draggable={false} />
                    ))
                  ) : (
                    <div className='loop-studio__filmstrip-placeholder' />
                  )}
                </div>

                <div className='loop-studio__dim' style={{ left: 0, width: `${startPct}%` }} />
                <div className='loop-studio__dim' style={{ left: `${endPct}%`, right: 0 }} />

                <div
                  className='loop-studio__selection'
                  style={{ left: `${startPct}%`, width: `${Math.max(0, endPct - startPct)}%` }}
                >
                  <div
                    className='loop-studio__handle loop-studio__handle--left'
                    onPointerDown={(e) => handlePointerDown(e, 'start')}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    role='slider'
                    aria-label='Inicio del recorte'
                    aria-valuemin={0}
                    aria-valuemax={duration}
                    aria-valuenow={trimStart}
                  >
                    <span className='loop-studio__handle-grip' />
                  </div>
                  <div
                    className='loop-studio__handle loop-studio__handle--right'
                    onPointerDown={(e) => handlePointerDown(e, 'end')}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    role='slider'
                    aria-label='Fin del recorte'
                    aria-valuemin={0}
                    aria-valuemax={duration}
                    aria-valuenow={trimEnd}
                  >
                    <span className='loop-studio__handle-grip' />
                  </div>
                </div>

                <div className='loop-studio__playhead' style={{ left: `${playheadPct}%` }} />
              </div>

              <div className='loop-studio__trim-footer'>
                <button
                  type='button'
                  className='loop-studio__secondary-btn'
                  onClick={playing ? togglePlay : previewTrimmedClip}
                  disabled={loading}
                >
                  {playing ? <Pause size={13} /> : <Play size={13} />}
                  <span>{playing ? 'Pausar' : 'Probar recorte'}</span>
                </button>
                <span className='loop-studio__hint'>
                  Arrastrá los bordes violetas para elegir el fragmento
                </span>
              </div>
            </div>
          )}

          {/* Pestaña 2: Audio */}
          {mode === 'audio' && (
            <div className='loop-studio__section'>
              <button
                type='button'
                className={`loop-studio__audio-card${muted ? ' loop-studio__audio-card--muted' : ''}`}
                onClick={toggleMute}
                disabled={loading}
              >
                <div className='loop-studio__audio-icon'>
                  {muted ? <VolumeX size={20} /> : <Volume2 size={20} />}
                </div>
                <div className='loop-studio__audio-copy'>
                  <strong>{muted ? 'Video silenciado' : 'Audio original activo'}</strong>
                  <span>
                    {muted
                      ? 'Se publicará sin sonido. Tocá para volver a activar el audio.'
                      : 'Se conservará el sonido original. Tocá para silenciar el video.'}
                  </span>
                </div>
                <span className={`loop-studio__switch${muted ? ' loop-studio__switch--on' : ''}`} aria-hidden='true' />
              </button>
            </div>
          )}

          {/* Pestaña 3: Portada */}
          {mode === 'cover' && (
            <div className='loop-studio__section'>
              <div className='loop-studio__cover-header'>
                <span className='loop-studio__cover-status'>
                  {hasCustomCover
                    ? 'Portada activa: Foto de galería (16:9)'
                    : `Portada activa: Fotograma del video (${formatTime(posterTime)})`}
                </span>
              </div>

              {!hasCustomCover && (
                <div
                  ref={trackRef}
                  className='loop-studio__timeline'
                  onPointerDown={(e) => handlePointerDown(e, 'cover')}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                >
                  <div className='loop-studio__filmstrip'>
                    {frames.length > 0 ? (
                      frames.map((src, idx) => (
                        <img key={idx} src={src} alt='' className='loop-studio__frame' draggable={false} />
                      ))
                    ) : (
                      <div className='loop-studio__filmstrip-placeholder' />
                    )}
                  </div>
                  <div className='loop-studio__dim' style={{ left: 0, width: `${startPct}%` }} />
                  <div className='loop-studio__dim' style={{ left: `${endPct}%`, right: 0 }} />
                  <div
                    className='loop-studio__cover-marker'
                    style={{ left: `${coverPct}%` }}
                    onPointerDown={(e) => handlePointerDown(e, 'cover')}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                  />
                </div>
              )}

              <div className='loop-studio__cover-actions'>
                <label className={`loop-studio__primary-outline-btn${loading ? ' is-disabled' : ''}`}>
                  <ImageIcon size={14} />
                  <span>{hasCustomCover ? 'Cambiar foto de galería' : 'Elegir foto de galería'}</span>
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
                        customPosterPreviewUrl: URL.createObjectURL(imgFile),
                        coverPosX: 50,
                        coverPosY: 50,
                        coverZoom: 1
                      })
                    }}
                  />
                </label>

                {hasCustomCover && (
                  <button
                    type='button'
                    className='loop-studio__secondary-btn'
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
                  >
                    <RotateCcw size={13} />
                    <span>Usar fotograma del video</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
