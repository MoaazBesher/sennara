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

export async function compressPhoto(file) {
  if (!file || !ALLOWED_TYPES.has(file.type)) {
    throw new Error('invalid-image-type')
  }

  if (file.size > MAX_SOURCE_BYTES) {
    throw new Error('image-source-too-large')
  }

  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })

  try {
    const srcW = bitmap.width
    const srcH = bitmap.height
    const longEdge = Math.max(srcW, srcH)

    for (const attempt of ATTEMPTS) {
      const scale = longEdge > attempt.maxEdge ? attempt.maxEdge / longEdge : 1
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

      const blob = await canvasToBlob(canvas, attempt.quality)
      if (blob && blob.size <= MAX_OUTPUT_BYTES) {
        const dataUrl = await blobToDataUrl(blob)
        return { dataUrl, width, height, bytes: blob.size }
      }
    }

    throw new Error('image-compress-failed')
  } finally {
    bitmap.close()
  }
}
