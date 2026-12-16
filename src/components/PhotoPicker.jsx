import { useRef, useState } from 'react'
import { ImagePlus, X } from 'lucide-react'
import { useLang } from '../i18n'
import { toArabicError } from '../lib/errors'
import { compressPhoto } from '../lib/image'

const MAX_PHOTOS = 2

async function processPhotoFile(file) {
  const result = await compressPhoto(file)
  return {
    data: result.dataUrl,
    width: result.width,
    height: result.height,
  }
}

export default function PhotoPicker({
  photos = [],
  onChange,
  onCompressingChange,
  disabled = false,
}) {
  const { t } = useLang()
  const inputRef = useRef(null)
  const [pendingIds, setPendingIds] = useState([])
  const [error, setError] = useState('')

  const totalSlotsUsed = photos.length + pendingIds.length
  const canAddMore = totalSlotsUsed < MAX_PHOTOS && !disabled

  function updatePending(nextIds) {
    setPendingIds(nextIds)
    if (onCompressingChange) {
      onCompressingChange(nextIds.length > 0)
    }
  }

  async function handleFileChange(e) {
    const pickedFiles = Array.from(e.target.files || [])
    e.target.value = ''
    if (pickedFiles.length === 0) return

    setError('')

    const availableSlots = MAX_PHOTOS - (photos.length + pendingIds.length)
    if (availableSlots <= 0) return

    const filesToProcess = pickedFiles.slice(0, availableSlots)
    const batchEntries = filesToProcess.map((file, idx) => ({
      id: `${Date.now()}-${idx}-${Math.random()}`,
      file,
    }))

    let currentPending = [...pendingIds, ...batchEntries.map((item) => item.id)]
    updatePending(currentPending)

    let currentPhotos = [...photos]

    for (const entry of batchEntries) {
      try {
        const processed = await processPhotoFile(entry.file)
        currentPhotos = [...currentPhotos, processed].slice(0, MAX_PHOTOS)
        onChange(currentPhotos)
      } catch (err) {
        if (import.meta.env.DEV) {
          console.error('Photo compression failed:', err)
        }
        setError(toArabicError(err))
      } finally {
        currentPending = currentPending.filter((id) => id !== entry.id)
        updatePending(currentPending)
      }
    }
  }

  function handleRemove(index) {
    setError('')
    onChange(photos.filter((_, idx) => idx !== index))
  }

  return (
    <div className="flex flex-col gap-2 text-start">
      <span className="text-sm leading-[1.7] font-semibold text-ink-text">
        {t('photos.label')}
      </span>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        disabled={!canAddMore}
        onChange={handleFileChange}
        className="hidden"
      />

      <div className="flex flex-wrap items-center gap-2">
        {photos.map((photo, idx) => (
          <div
            key={idx}
            className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-hairline bg-skeleton"
          >
            <img
              src={photo.data}
              alt={t('photos.alt', { index: idx + 1 })}
              className="h-full w-full object-cover"
            />
            <button
              type="button"
              disabled={disabled}
              onClick={() => handleRemove(idx)}
              aria-label={t('photos.remove')}
              className="absolute top-1 start-1 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-ink/80 text-canvas hover:bg-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-50"
            >
              <X size={14} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        ))}

        {pendingIds.map((id) => (
          <div
            key={id}
            className="relative flex h-20 w-20 shrink-0 items-center justify-center rounded-xl border border-hairline bg-skeleton px-1 text-center"
          >
            <span className="text-xs leading-[1.4] font-medium text-ink-muted">
              {t('photos.compressing')}
            </span>
          </div>
        ))}

        {totalSlotsUsed < MAX_PHOTOS && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
            className="flex h-24 min-w-[96px] cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-hairline bg-canvas px-4 text-ink-muted transition-colors duration-150 ease-out hover:bg-skeleton focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ImagePlus size={20} strokeWidth={1.75} aria-hidden="true" />
            <span className="text-xs font-semibold">{t('photos.add')}</span>
          </button>
        )}
      </div>

      {error && (
        <p role="alert" className="text-xs leading-[1.6] font-medium text-danger">
          {error}
        </p>
      )}

      <p className="text-xs leading-[1.6] font-medium text-ink-muted">
        {t('photos.helper')}
      </p>
    </div>
  )
}
