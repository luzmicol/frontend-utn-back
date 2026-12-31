import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Play, Pause, Volume2, VolumeX, Maximize, RotateCcw } from 'lucide-react'
import './VideoPlayer.css'

const VIDEO_PLAY_EVENT = 'loop:video-play'

let cachedSupportsNativeHls = null
function getSupportsNativeHls() {
  if (cachedSupportsNativeHls !== null) return cachedSupportsNativeHls
  if (typeof document === 'undefined') {
    cachedSupportsNativeHls = false
    return false
  }
  const probe = document.createElement('video')
  cachedSupportsNativeHls = Boolean(
    probe &&
    (probe.canPlayType('application/vnd.apple.mpegurl') || probe.canPlayType('application/x-mpegURL'))
  )
  return cachedSupportsNativeHls
}

function formatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return ''
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  return `${mins}:${String(secs).padStart(2, '0')}`
}

function buildUniversalCloudinaryMp4(url) {
  if (typeof url !== 'string' || !url.includes('res.cloudinary.com') || !url.includes('/video/upload/')) {
    return null
  }
  const [prefix, rest] = url.split('/video/upload/')
  if (!rest) return null
  // Reemplaza la extension (.mov, .webm, etc.) por .mp4 y fuerza H.264/AAC compatible con todos los navegadores de PC
  const mp4Rest = rest.replace(/\.[a-z0-9]+(\?.*)?$/i, '.mp4$1')
  return `${prefix}/video/upload/f_mp4,vc_h264,ac_aac,q_auto/${mp4Rest}`
}

function buildCloudinaryPosterFallback(url) {
  if (typeof url !== 'string' || !url.includes('res.cloudinary.com') || !url.includes('/video/upload/')) {
    return ''
  }
  const [prefix, rest] = url.split('/video/upload/')
  if (!rest) return ''
  const jpgRest = rest.replace(/\.[a-z0-9]+(\?.*)?$/i, '.jpg$1')
  return `${prefix}/video/upload/so_0,f_auto,q_auto/${jpgRest}`
}

function getVideoSources(media) {
  const sources = []
  const supportsNativeHls = Boolean(media?.playback_hls_url && getSupportsNativeHls())

  if (supportsNativeHls && media?.playback_hls_url) {
    sources.push(media.playback_hls_url)
  }

  const universalMp4 = buildUniversalCloudinaryMp4(media?.url)
  if (universalMp4 && !sources.includes(universalMp4)) {
    sources.push(universalMp4)
  }

  if (media?.url && !sources.includes(media.url)) {
    sources.push(media.url)
  }

  if (media?.playback_hls_url && !sources.includes(media.playback_hls_url)) {
    sources.push(media.playback_hls_url)
  }

  return sources
}

export default function VideoPlayer({ media }) {
  const playerId = useId()
  const videoRef = useRef(null)
  const containerRef = useRef(null)
  const hideControlsTimerRef = useRef(null)
  const [activated, setActivated] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [muted, setMuted] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [posterFailed, setPosterFailed] = useState(false)
  const [showControls, setShowControls] = useState(true)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(media?.duration || 0)
  const [sourceIndex, setSourceIndex] = useState(0)

  const mediaUrl = media?.url
  const mediaHlsUrl = media?.playback_hls_url
  const sources = useMemo(
    () => getVideoSources({ url: mediaUrl, playback_hls_url: mediaHlsUrl }),
    [mediaUrl, mediaHlsUrl]
  )
  const effectivePosterUrl = media?.poster_url || buildCloudinaryPosterFallback(media?.url)
  const activeSource = sources[sourceIndex] || media?.url || media?.playback_hls_url || ''

  useEffect(() => {
    return () => {
      if (hideControlsTimerRef.current) clearTimeout(hideControlsTimerRef.current)
    }
  }, [])

  // Pausar este reproductor si otro video en la pagina comienza a reproducirse o al desmontar
  useEffect(() => {
    if (!activated) return
    const videoEl = videoRef.current
    function handleOtherVideoPlay(event) {
      if (event?.detail?.id && event.detail.id !== playerId) {
        const el = videoRef.current
        if (el && !el.paused) {
          el.pause()
        }
      }
    }
    window.addEventListener(VIDEO_PLAY_EVENT, handleOtherVideoPlay)
    return () => {
      window.removeEventListener(VIDEO_PLAY_EVENT, handleOtherVideoPlay)
      if (videoEl && !videoEl.paused) {
        videoEl.pause()
      }
    }
  }, [activated, playerId])

  // Pausar automaticamente cuando el video sale del viewport
  useEffect(() => {
    if (!activated || typeof IntersectionObserver === 'undefined') return
    const node = containerRef.current
    if (!node) return

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) {
            const el = videoRef.current
            if (el && !el.paused) {
              el.pause()
            }
          }
        }
      },
      { threshold: 0.25 }
    )

    observer.observe(node)
    return () => observer.disconnect()
  }, [activated])

  if (!media?.url && !media?.playback_hls_url) return null

  function scheduleHideControls() {
    if (hideControlsTimerRef.current) clearTimeout(hideControlsTimerRef.current)
    hideControlsTimerRef.current = setTimeout(() => {
      setShowControls(false)
    }, 2200)
  }

  function revealControls(autoHide = true) {
    setShowControls(true)
    if (autoHide) {
      scheduleHideControls()
    } else if (hideControlsTimerRef.current) {
      clearTimeout(hideControlsTimerRef.current)
    }
  }

  function handleActivate() {
    setSourceIndex(0)
    setError('')
    setLoading(true)
    setActivated(true)
    setPlaying(true)
    revealControls(true)
  }

  function togglePlay() {
    const el = videoRef.current
    if (!el) return
    if (el.paused) {
      el.play().catch(() => setError('No se pudo iniciar la reproducción.'))
      revealControls(true)
    } else {
      el.pause()
      revealControls(false)
    }
  }

  function toggleMute() {
    const el = videoRef.current
    if (!el) return
    el.muted = !el.muted
    setMuted(el.muted)
    revealControls(playing)
  }

  function handleSeek(event) {
    const el = videoRef.current
    if (!el || !duration) return
    const next = Number(event.target.value)
    el.currentTime = next
    setCurrentTime(next)
    revealControls(playing)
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
    <div
      ref={containerRef}
      className='loop-video-stage'
      onMouseMove={() => {
        if (activated) revealControls(playing)
      }}
      onMouseLeave={() => {
        if (activated && playing) setShowControls(false)
      }}
    >
      {!activated ? (
        <button
          type='button'
          className='loop-video-poster-btn'
          onClick={handleActivate}
          aria-label='Reproducir video'
        >
          {effectivePosterUrl && !posterFailed ? (
            <img
              src={effectivePosterUrl}
              alt='Miniatura del video'
              className='loop-video-poster'
              loading='lazy'
              decoding='async'
              onError={() => setPosterFailed(true)}
            />
          ) : (
            <div className='loop-video-poster-fallback' />
          )}
          <span className='loop-video-poster-scrim' aria-hidden='true' />
          <span className='loop-video-play-badge' aria-hidden='true'>
            <Play size={42} fill='currentColor' strokeWidth={1.5} />
          </span>
          {duration > 0 && (
            <span className='loop-video-duration-pill'>{formatDuration(duration)}</span>
          )}
        </button>
      ) : (
        <div className='loop-video-active'>
          <video
            ref={videoRef}
            key={activeSource}
            className='loop-video-element'
            src={activeSource}
            poster={effectivePosterUrl || undefined}
            playsInline
            autoPlay
            preload='metadata'
            onClick={togglePlay}
            onPlaying={() => {
              window.dispatchEvent(new CustomEvent(VIDEO_PLAY_EVENT, { detail: { id: playerId } }))
              setPlaying(true)
              setLoading(false)
              scheduleHideControls()
            }}
            onPause={() => {
              setPlaying(false)
              revealControls(false)
            }}
            onEnded={() => {
              setPlaying(false)
              revealControls(false)
            }}
            onWaiting={() => setLoading(true)}
            onCanPlay={() => setLoading(false)}
            onLoadedMetadata={(e) => {
              if (Number.isFinite(e.currentTarget.duration)) {
                setDuration(e.currentTarget.duration)
              }
            }}
            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
            onError={() => {
              if (sourceIndex + 1 < sources.length) {
                setSourceIndex((prev) => prev + 1)
                setLoading(true)
                return
              }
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

          <div className={`loop-video-controls${!showControls && playing ? ' loop-video-controls--hidden' : ''}`}>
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
