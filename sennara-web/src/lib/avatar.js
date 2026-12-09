const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const MAX_SOURCE_BYTES = 15 * 1024 * 1024
const MAX_OUTPUT_BYTES = 40 * 1024
const AVATAR_SIZE = 256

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

export async function compressAvatar(file) {
  if (!file || !ALLOWED_TYPES.has(file.type)) {
    throw new Error('invalid-image-type')
  }

  if (file.size > MAX_SOURCE_BYTES) {
    throw new Error('image-source-too-large')
  }

  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })

  try {
    const cropSize = Math.min(bitmap.width, bitmap.height)
    const sx = Math.floor((bitmap.width - cropSize) / 2)
    const sy = Math.floor((bitmap.height - cropSize) / 2)

    const canvas = document.createElement('canvas')
    canvas.width = AVATAR_SIZE
    canvas.height = AVATAR_SIZE

    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new Error('canvas-failed')
    }

    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE)
    ctx.drawImage(
      bitmap,
      sx,
      sy,
      cropSize,
      cropSize,
      0,
      0,
      AVATAR_SIZE,
      AVATAR_SIZE
    )

    let blob = await canvasToBlob(canvas, 0.6)
    if (!blob || blob.size > MAX_OUTPUT_BYTES) {
      blob = await canvasToBlob(canvas, 0.45)
    }

    if (!blob || blob.size > MAX_OUTPUT_BYTES) {
      throw new Error('avatar-too-large')
    }

    const dataUrl = await blobToDataUrl(blob)
    return { dataUrl, bytes: blob.size }
  } finally {
    bitmap.close()
  }
}
