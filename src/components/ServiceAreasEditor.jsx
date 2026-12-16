import { useState } from 'react'
import { X } from 'lucide-react'
import { useLang } from '../i18n'
import { CITIES } from '../lib/constants'
import { normalizePlace } from '../lib/format'
import Button from './Button'

export default function ServiceAreasEditor({
  value = [],
  onChange,
  disabled = false,
  error = '',
  label,
}) {
  const { t } = useLang()
  const resolvedLabel = label ?? t('areas.label')
  const [customArea, setCustomArea] = useState('')
  const [localError, setLocalError] = useState('')

  function hasArea(areas, target) {
    const norm = normalizePlace(target)
    return areas.some((item) => normalizePlace(item) === norm)
  }

  function handleToggleCity(cityValue) {
    setLocalError('')
    if (hasArea(value, cityValue)) {
      const norm = normalizePlace(cityValue)
      onChange(value.filter((item) => normalizePlace(item) !== norm))
      return
    }
    if (value.length >= 10) {
      setLocalError(t('areas.errorMax'))
      return
    }
    onChange([...value, cityValue])
  }

  function handleAddCustom() {
    setLocalError('')
    const trimmed = customArea.trim()
    if (trimmed.length < 2 || trimmed.length > 40) {
      setLocalError(t('areas.errorLength'))
      return
    }
    if (hasArea(value, trimmed)) {
      setCustomArea('')
      return
    }
    if (value.length >= 10) {
      setLocalError(t('areas.errorMax'))
      return
    }
    onChange([...value, trimmed])
    setCustomArea('')
  }

  function handleRemove(areaToRemove) {
    setLocalError('')
    const norm = normalizePlace(areaToRemove)
    onChange(value.filter((item) => normalizePlace(item) !== norm))
  }

  const displayError = error || localError

  return (
    <div className="flex flex-col gap-2 text-start">
      <span className="text-sm leading-[1.7] font-semibold text-ink-text">
        {resolvedLabel}
      </span>

      <div className="flex flex-wrap gap-2">
        {CITIES.map((city) => {
          const selected = hasArea(value, city.value)
          return (
            <button
              key={city.value}
              type="button"
              disabled={disabled}
              aria-pressed={selected}
              onClick={() => handleToggleCity(city.value)}
              className={`min-h-11 cursor-pointer rounded-pill border px-3 text-xs font-semibold transition-[background-color,border-color,color] duration-150 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 disabled:opacity-50 ${
                selected
                  ? 'border-ink bg-ink text-canvas'
                  : 'border-hairline bg-surface text-ink-text hover:bg-hover-overlay'
              }`}
            >
              {t(`city.${city.value}`)}
            </button>
          )
        })}
      </div>

      <div className="flex items-start gap-2">
        <input
          type="text"
          value={customArea}
          disabled={disabled}
          maxLength={40}
          placeholder={t('areas.placeholder')}
          aria-label={t('areas.placeholder')}
          onChange={(e) => setCustomArea(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              handleAddCustom()
            }
          }}
          className="h-11 w-full rounded-xl border border-hairline bg-surface px-3 text-base text-ink-text text-start placeholder:text-ink-subtle transition-[border-color,box-shadow] duration-150 ease-out motion-reduce:transition-none focus:border-hairline-strong focus:ring-2 focus:ring-focus/20 focus:outline-none disabled:bg-skeleton disabled:text-ink-muted"
        />
        <Button
          type="button"
          variant="secondary"
          disabled={disabled}
          onClick={handleAddCustom}
          className="shrink-0"
        >
          {t('common.add')}
        </Button>
      </div>

      {value.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-1">
          {value.map((area) => (
            <span
              key={area}
              className="inline-flex h-8 items-center gap-1.5 rounded-pill border border-hairline dark:border-hairline-strong px-3 text-xs font-semibold text-ink-text"
            >
              <span>{area}</span>
              <button
                type="button"
                disabled={disabled}
                onClick={() => handleRemove(area)}
                aria-label={t('common.removeArea', { area })}
                className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-full text-ink-text hover:bg-hover-overlay focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-50"
              >
                <X size={14} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </span>
          ))}
        </div>
      )}

      {displayError ? (
        <p role="alert" className="text-xs leading-[1.6] font-medium text-danger">
          {displayError}
        </p>
      ) : (
        <p className="text-xs leading-[1.6] font-medium text-ink-muted">
          {t('areas.helper')}
        </p>
      )}
    </div>
  )
}
