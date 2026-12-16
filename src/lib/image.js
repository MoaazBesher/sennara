const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const MAX_SOURCE_BYTES = 25 * 1024 * 1024
const MAX_OUTPUT_BYTES = 140 * 1024

const ATTEMPTS = [
  { maxEdge: 900, quality: 0.6 },
  { maxEdge: 900, quality: 0.5 },
  { maxEdge: 720, quality: 0.45 },
]

function canvasToBlob(canvas, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/jpeg', quality)
  })
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('image-read-failed'))
    reader.readAsDataURL(blob)
  })
}

async function renderBitmapToBlob(bitmap, maxEdge, quality) {
  const srcW = bitmap.width
  const srcH = bitmap.height
  const longEdge = Math.max(srcW, srcH)
  const scale = longEdge > maxEdge ? maxEdge / longEdge : 1
  const width = Math.max(1, Math.round(srcW * scale))
  const height = Math.max(1, Math.round(srcH * scale))

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height

  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('canvas-failed')
  }

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)
  ctx.drawImage(bitmap, 0, 0, width, height)

  return canvasToBlob(canvas, quality)
}

export async function compressPhoto(file) {
  if (!file || !ALLOWED_TYPES.has(file.type)) {
    throw new Error('invalid-image-type')
  }

  if (file.size > MAX_SOURCE_BYTES) {
    throw new Error('image-source-too-large')
  }

  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })

  try {
    for (const attempt of ATTEMPTS) {
      const blob = await renderBitmapToBlob(bitmap, attempt.maxEdge, attempt.quality)
      if (blob && blob.size <= MAX_OUTPUT_BYTES) {
        const dataUrl = await blobToDataUrl(blob)
        return { dataUrl, width: bitmap.width, height: bitmap.height, bytes: blob.size }
      }
    }

    throw new Error('image-compress-failed')
  } finally {
    bitmap.close()
  }
}

export async function redrawPhotoForAnalysis(source) {
  if (!source) {
    throw new Error('analysis-photo-failed')
  }
  let bitmap
  try {
    const blob =
      typeof source === 'string'
        ? await (await fetch(source)).blob()
        : source
    bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' })
  } catch {
    throw new Error('analysis-photo-failed')
  }

  try {
    const blob = await renderBitmapToBlob(bitmap, 512, 0.7)
    if (!blob) {
      throw new Error('analysis-photo-failed')
    }
    return await blobToDataUrl(blob)
  } catch {
    throw new Error('analysis-photo-failed')
  } finally {
    bitmap.close()
  }
}
