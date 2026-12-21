const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_DIMENSION = 512
const TARGET_BYTES = 150 * 1024
const MAX_FINAL_BYTES = 1024 * 1024 // 1 MB
const QUALITY_STEPS = [0.82, 0.72, 0.62, 0.5, 0.4]

function loadImageViaDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => {
      reject(new Error('No se pudo leer la imagen seleccionada.'))
    }
    reader.onload = () => {
      const img = new Image()
      img.onload = () => resolve({ source: img, width: img.naturalWidth || img.width, height: img.naturalHeight || img.height, close: () => {} })
      img.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada.'))
      img.src = reader.result
    }
    reader.readAsDataURL(file)
  })
}

async function loadImage(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        close: () => bitmap.close()
      }
    } catch {
      try {
        const bitmap = await createImageBitmap(file)
        return {
          source: bitmap,
          width: bitmap.width,
          height: bitmap.height,
          close: () => bitmap.close()
        }
      } catch {
        // Fallback a FileReader + Image si createImageBitmap falla con este formato/navegador
      }
    }
  }

  return await loadImageViaDataUrl(file)
}

function canvasToBlob(canvas, mimeType, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('No se pudo procesar la imagen en el navegador.'))
          return
        }
        resolve(blob)
      },
      mimeType,
      quality
    )
  })
}

async function compressCanvas(canvas, quality) {
  const webpBlob = await canvasToBlob(canvas, 'image/webp', quality)
  if (webpBlob.type === 'image/webp') {
    return webpBlob
  }
  // Safari/iOS suele devolver image/png sin compresion al pedir image/webp: usamos JPEG
  return await canvasToBlob(canvas, 'image/jpeg', quality)
}

function buildOptimizedFile(blob, baseName) {
  const actualType = ALLOWED_TYPES.includes(blob.type) ? blob.type : 'image/jpeg'
  const ext =
    actualType === 'image/webp' ? 'webp' : actualType === 'image/png' ? 'png' : 'jpg'
  return new File([blob], `${baseName}.${ext}`, { type: actualType })
}

export async function prepareAvatarFile(file) {
  if (!file) {
    throw new Error('Selecciona una imagen valida.')
  }

  if (!ALLOWED_TYPES.includes(file.type)) {
    throw new Error('Formato no permitido. Usa JPG, PNG o WebP.')
  }

  // Si ya es <= 1 MB no es obligatorio recomprimir; si supera 1 MB optimizamos en canvas
  if (file.size <= MAX_FINAL_BYTES) {
    return file
  }

  const img = await loadImage(file)
  try {
    const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height))
    const targetWidth = Math.max(1, Math.round(img.width * scale))
    const targetHeight = Math.max(1, Math.round(img.height * scale))

    const canvas = document.createElement('canvas')
    canvas.width = targetWidth
    canvas.height = targetHeight

    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new Error('No se pudo procesar la imagen en este navegador.')
    }

    ctx.drawImage(img.source, 0, 0, targetWidth, targetHeight)

    let bestBlob = null

    for (const quality of QUALITY_STEPS) {
      const blob = await compressCanvas(canvas, quality)
      if (!bestBlob || blob.size < bestBlob.size) {
        bestBlob = blob
      }
      if (blob.size <= TARGET_BYTES) {
        break
      }
    }

    if (!bestBlob || bestBlob.size > MAX_FINAL_BYTES) {
      throw new Error('La imagen es demasiado grande incluso tras comprimirla (maximo 1 MB).')
    }

    return buildOptimizedFile(bestBlob, 'avatar')
  } finally {
    img.close()
  }
}

const POST_MAX_ORIGINAL_BYTES = 15 * 1024 * 1024 // 15 MB antes de optimizar en el navegador
const POST_DIMENSION_STEPS = [1200, 960, 800]
const POST_QUALITY_STEPS = [0.82, 0.72, 0.62, 0.5, 0.4, 0.32]
const POST_TARGET_BYTES = 300 * 1024
const POST_MAX_FINAL_BYTES = 2 * 1024 * 1024 // 2 MB por imagen individual (limite Vercel: 4.5 MB, Multer: 10 MB)
const POST_MAX_GIF_BYTES = 4 * 1024 * 1024 // 4 MB para GIF animado (preserva animacion sin pasar por canvas)
const POST_ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']

export async function preparePostImageFile(file) {
  if (!file) {
    throw new Error('Selecciona una imagen valida.')
  }

  if (!POST_ALLOWED_TYPES.includes(file.type)) {
    throw new Error('Formato no permitido. Usa JPG, PNG, WebP o GIF.')
  }

  // GIF animado: preservar archivo original sin pasarlo por <canvas> para no perder fotogramas
  if (file.type === 'image/gif') {
    if (file.size > POST_MAX_GIF_BYTES) {
      throw new Error('El GIF animado no puede superar los 4 MB.')
    }
    return file
  }

  if (file.size > POST_MAX_ORIGINAL_BYTES) {
    throw new Error('La imagen original no puede superar los 15 MB.')
  }

  const img = await loadImage(file)
  try {
    let bestBlob = null

    for (const maxDimension of POST_DIMENSION_STEPS) {
      const scale = Math.min(1, maxDimension / Math.max(img.width, img.height))
      const targetWidth = Math.max(1, Math.round(img.width * scale))
      const targetHeight = Math.max(1, Math.round(img.height * scale))

      const canvas = document.createElement('canvas')
      canvas.width = targetWidth
      canvas.height = targetHeight

      const ctx = canvas.getContext('2d')
      if (!ctx) {
        throw new Error('No se pudo procesar la imagen en este navegador.')
      }

      ctx.drawImage(img.source, 0, 0, targetWidth, targetHeight)

      for (const quality of POST_QUALITY_STEPS) {
        const blob = await compressCanvas(canvas, quality)
        if (!bestBlob || blob.size < bestBlob.size) {
          bestBlob = blob
        }
        if (blob.size <= POST_TARGET_BYTES) {
          return buildOptimizedFile(blob, 'post')
        }
      }

      if (bestBlob && bestBlob.size <= POST_MAX_FINAL_BYTES) {
        return buildOptimizedFile(bestBlob, 'post')
      }
    }

    if (!bestBlob || bestBlob.size > POST_MAX_FINAL_BYTES) {
      throw new Error('La imagen es demasiado grande incluso tras comprimirla.')
    }

    return buildOptimizedFile(bestBlob, 'post')
  } finally {
    img.close()
  }
}
