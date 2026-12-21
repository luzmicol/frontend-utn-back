import { useRef, useState } from 'react'
import { Play, Pause, Volume2, VolumeX, Maximize, RotateCcw } from 'lucide-react'
import './VideoPlayer.css'

function formatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return ''
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  return `${mins}:${String(secs).padStart(2, '0')}`
}

export default function VideoPlayer({ media }) {
  const videoRef = useRef(null)
  const containerRef = useRef(null)
  const [activated, setActivated] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [muted, setMuted] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(media?.duration || 0)

  if (!media?.url && !media?.playback_hls_url) return null

  function getPreferredSource() {
    const probe = typeof document !== 'undefined' ? document.createElement('video') : null
    const supportsNativeHls = Boolean(
      probe &&
      media.playback_hls_url &&
      (probe.canPlayType('application/vnd.apple.mpegurl') || probe.canPlayType('application/x-mpegURL'))
    )
    if (supportsNativeHls) return media.playback_hls_url
    return media.url || media.playback_hls_url
  }

  function handleActivate() {
    setError('')
    setLoading(true)
    setActivated(true)
    setPlaying(true)
  }

  function togglePlay() {
    const el = videoRef.current
    if (!el) return
    if (el.paused) {
      el.play().catch(() => setError('No se pudo iniciar la reproducción.'))
    } else {
      el.pause()
    }
  }

  function toggleMute() {
    const el = videoRef.current
    if (!el) return
    el.muted = !el.muted
    setMuted(el.muted)
  }

  function handleSeek(event) {
    const el = videoRef.current
    if (!el || !duration) return
    const next = Number(event.target.value)
    el.currentTime = next
    setCurrentTime(next)
  }

  function handleFullscreen() {
    const target = videoRef.current || containerRef.current
    if (!target) return
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {})
    } else if (target.requestFullscreen) {
      target.requestFullscreen().catch(() => {})
    } else if (target.webkitEnterFullscreen) {
      target.webkitEnterFullscreen()
    }
  }

  return (
    <div ref={containerRef} className='loop-video-stage'>
      {!activated ? (
        <button
          type='button'
          className='loop-video-poster-btn'
          onClick={handleActivate}
          aria-label='Reproducir video'
        >
          {media.poster_url ? (
            <img
              src={media.poster_url}
              alt='Miniatura del video'
              className='loop-video-poster'
              loading='lazy'
            />
          ) : (
            <div className='loop-video-poster-fallback' />
          )}
          <span className='loop-video-play-circle' aria-hidden='true'>
            <Play size={28} fill='currentColor' />
          </span>
          {duration > 0 && (
            <span className='loop-video-duration-pill'>{formatDuration(duration)}</span>
          )}
        </button>
      ) : (
        <div className='loop-video-active'>
          <video
            ref={videoRef}
            className='loop-video-element'
            src={getPreferredSource()}
            poster={media.poster_url || undefined}
            playsInline
            autoPlay
            preload='none'
            onClick={togglePlay}
            onPlaying={() => { setPlaying(true); setLoading(false) }}
            onPause={() => setPlaying(false)}
            onWaiting={() => setLoading(true)}
            onCanPlay={() => setLoading(false)}
            onLoadedMetadata={(e) => {
              if (Number.isFinite(e.currentTarget.duration)) {
                setDuration(e.currentTarget.duration)
              }
            }}
            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
            onError={() => {
              setLoading(false)
              setPlaying(false)
              setError('No se pudo cargar el video.')
            }}
          />

          {loading && !error && (
            <div className='loop-video-overlay' aria-live='polite'>Cargando...</div>
          )}

          {error && (
            <div className='loop-video-overlay loop-video-overlay--error'>
              <span>{error}</span>
              <button type='button' className='loop-video-retry' onClick={handleActivate}>
                <RotateCcw size={14} /> Reintentar
              </button>
            </div>
          )}

          <div className='loop-video-controls'>
            <button type='button' className='loop-video-ctrl-btn' onClick={togglePlay} aria-label={playing ? 'Pausar' : 'Reproducir'}>
              {playing ? <Pause size={16} /> : <Play size={16} />}
            </button>
            <input
              type='range'
              className='loop-video-scrubber'
              min={0}
              max={duration || 0}
              step={0.1}
              value={currentTime}
              onChange={handleSeek}
              aria-label='Progreso del video'
            />
            <span className='loop-video-time'>
              {formatDuration(currentTime)}{duration ? ` / ${formatDuration(duration)}` : ''}
            </span>
            <button type='button' className='loop-video-ctrl-btn' onClick={toggleMute} aria-label={muted ? 'Activar sonido' : 'Silenciar'}>
              {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>
            <button type='button' className='loop-video-ctrl-btn' onClick={handleFullscreen} aria-label='Pantalla completa'>
              <Maximize size={16} />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
