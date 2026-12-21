/**
 * Recorta un video directamente en el navegador usando <video> + captureStream() + MediaRecorder
 * antes de subirlo a Cloudinary, reduciendo peso, ancho de banda y consumo de almacenamiento.
 * Si el navegador no soporta MediaRecorder/captureStream, devuelve { file, trimmedLocally: false }
 * para degradar limpiamente al recorte en servidor.
 */
export async function trimVideoInBrowser(
  file,
  { trimStart = 0, trimEnd = 0, muted = false, onProgress } = {}
) {
  if (
    typeof window === 'undefined' ||
    typeof MediaRecorder === 'undefined' ||
    !file ||
    !Number.isFinite(trimEnd) ||
    trimEnd <= trimStart + 0.1
  ) {
    return { file, trimmedLocally: false }
  }

  const candidateTypes = [
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp9,opus',
    'video/webm',
    'video/mp4'
  ]
  const supportedMime = candidateTypes.find((type) => MediaRecorder.isTypeSupported?.(type))
  if (!supportedMime) {
    return { file, trimmedLocally: false }
  }

  const srcUrl = URL.createObjectURL(file)
  const video = document.createElement('video')
  video.src = srcUrl
  video.playsInline = true
  video.preload = 'auto'
  video.muted = muted
  video.volume = muted ? 0 : 1

  const cleanup = () => {
    try {
      video.pause()
      video.removeAttribute('src')
      video.load()
    } catch {
      // Ignore cleanup errors
    }
    URL.revokeObjectURL(srcUrl)
  }

  try {
    await new Promise((resolve, reject) => {
      video.onloadedmetadata = () => resolve()
      video.onerror = () => reject(new Error('No se pudo cargar el video para recortar.'))
    })

    const captureFn = video.captureStream || video.mozCaptureStream
    if (typeof captureFn !== 'function') {
      cleanup()
      return { file, trimmedLocally: false }
    }

    const totalClipDuration = Math.max(0.2, trimEnd - trimStart)
    video.currentTime = Math.max(0, trimStart)
    await new Promise((resolve) => {
      video.addEventListener('seeked', resolve, { once: true })
    })

    const rawStream = captureFn.call(video)
    const tracks = muted
      ? rawStream.getVideoTracks()
      : [...rawStream.getVideoTracks(), ...rawStream.getAudioTracks()]

    if (tracks.length === 0) {
      cleanup()
      return { file, trimmedLocally: false }
    }

    const stream = new MediaStream(tracks)
    const chunks = []
    const recorder = new MediaRecorder(stream, {
      mimeType: supportedMime,
      videoBitsPerSecond: 2_500_000
    })

    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        chunks.push(event.data)
      }
    }

    const stopPromise = new Promise((resolve, reject) => {
      recorder.onstop = () => resolve()
      recorder.onerror = () => reject(new Error('Error durante el recorte local del video.'))
    })

    recorder.start(250)
    await video.play()

    await new Promise((resolve) => {
      const checkTime = () => {
        const elapsed = Math.max(0, video.currentTime - trimStart)
        if (typeof onProgress === 'function') {
          onProgress(Math.min(99, Math.round((elapsed / totalClipDuration) * 100)))
        }
        if (video.currentTime >= trimEnd || video.ended) {
          video.removeEventListener('timeupdate', checkTime)
          video.removeEventListener('ended', onEnded)
          resolve()
        }
      }
      const onEnded = () => {
        video.removeEventListener('timeupdate', checkTime)
        resolve()
      }
      video.addEventListener('timeupdate', checkTime)
      video.addEventListener('ended', onEnded, { once: true })
    })

    video.pause()
    if (recorder.state !== 'inactive') {
      recorder.stop()
    }
    await stopPromise
    stream.getTracks().forEach((t) => t.stop())

    const baseMime = supportedMime.split(';')[0]
    const ext = baseMime === 'video/mp4' ? 'mp4' : 'webm'
    const blob = new Blob(chunks, { type: baseMime })

    if (!blob.size || blob.size >= file.size * 1.15) {
      cleanup()
      return { file, trimmedLocally: false }
    }

    const trimmedFile = new File([blob], `clip-${Date.now()}.${ext}`, {
      type: baseMime,
      lastModified: Date.now()
    })

    if (typeof onProgress === 'function') onProgress(100)
    cleanup()
    return { file: trimmedFile, trimmedLocally: true }
  } catch {
    cleanup()
    return { file, trimmedLocally: false }
  }
}

/**
 * Recorta una foto de portada personalizada al formato 16:9 exacto del reproductor
 * respetando el encuadre (offsetX/offsetY 0-100%) y el zoom elegidos por el usuario,
 * evitando mezclas de formatos (foto vertical en video horizontal o viceversa).
 */
export async function cropCoverImageToAspect(
  file,
  { aspectRatio = 16 / 9, offsetX = 50, offsetY = 50, zoom = 1, targetWidth = 1280 } = {}
) {
  if (!file || typeof document === 'undefined') return file

  const srcUrl = URL.createObjectURL(file)
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('No se pudo leer la imagen de portada.'))
      el.src = srcUrl
    })

    const outW = targetWidth
    const outH = Math.round(targetWidth / aspectRatio)
    const canvas = document.createElement('canvas')
    canvas.width = outW
    canvas.height = outH
    const ctx = canvas.getContext('2d')

    const imgRatio = img.naturalWidth / img.naturalHeight
    const safeZoom = Math.max(1, Math.min(3, Number(zoom) || 1))

    // Dimensiones base tipo object-fit: cover
    let drawW
    let drawH
    if (imgRatio > aspectRatio) {
      drawH = outH * safeZoom
      drawW = drawH * imgRatio
    } else {
      drawW = outW * safeZoom
      drawH = drawW / imgRatio
    }

    const posX = Math.max(0, Math.min(100, Number(offsetX ?? 50))) / 100
    const posY = Math.max(0, Math.min(100, Number(offsetY ?? 50))) / 100
    const dx = (outW - drawW) * posX
    const dy = (outH - drawH) * posY

    ctx.fillStyle = '#09090d'
    ctx.fillRect(0, 0, outW, outH)
    ctx.drawImage(img, dx, dy, drawW, drawH)

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88))
    if (!blob) return file

    return new File([blob], `cover-${Date.now()}.jpg`, {
      type: 'image/jpeg',
      lastModified: Date.now()
    })
  } catch {
    return file
  } finally {
    URL.revokeObjectURL(srcUrl)
  }
}
