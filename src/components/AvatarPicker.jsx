import { useRef, useState } from 'react'
import { useLang } from '../i18n'
import { compressAvatar } from '../lib/avatar'
import { toArabicError } from '../lib/errors'
import Avatar from './Avatar'
import Button from './Button'

export default function AvatarPicker({
  value = null,
  name = '',
  onChange,
  onCompressingChange,
  disabled = false,
}) {
  const { t } = useLang()
  const inputRef = useRef(null)
  const [compressing, setCompressing] = useState(false)
  const [error, setError] = useState('')

  function setBusy(busy) {
    setCompressing(busy)
    if (onCompressingChange) {
      onCompressingChange(busy)
    }
  }

  async function handleFileChange(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    setError('')
    setBusy(true)
    try {
      const { dataUrl } = await compressAvatar(file)
      onChange(dataUrl)
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error('Avatar compression failed:', err)
      }
      setError(toArabicError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-2 text-start">
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        disabled={disabled || compressing}
        onChange={handleFileChange}
        className="hidden"
      />

      <div className="flex flex-wrap items-center gap-4">
        <Avatar src={value} name={name} size={96} />

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            loading={compressing}
            disabled={disabled || compressing}
            onClick={() => inputRef.current?.click()}
          >
            {compressing ? t('avatar.compressing') : t('avatar.change')}
          </Button>

          {value && (
            <Button
              type="button"
              variant="ghost"
              disabled={disabled || compressing}
              onClick={() => {
                setError('')
                onChange(null)
              }}
            >
              {t('avatar.remove')}
            </Button>
          )}
        </div>
      </div>

      {error && (
        <p role="alert" className="text-xs leading-[1.6] font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  )
}
