import { useState } from 'react'
import { Star } from 'lucide-react'
import { useLang } from '../i18n'

const STARS = [1, 2, 3, 4, 5]

export default function StarRating({
  value = 0,
  onChange,
  readOnly = false,
  count,
  disabled = false,
}) {
  const { t } = useLang()
  const [hovered, setHovered] = useState(0)

  if (readOnly) {
    const filledLimit = Math.round(Number(value || 0))
    return (
      <div className="inline-flex items-center gap-2">
        <div className="inline-flex items-center gap-1" aria-label={t('starRating.valueOf5', { value })}>
          {STARS.map((star) => {
            const filled = star <= filledLimit
            return (
              <Star
                key={star}
                size={16}
                strokeWidth={1.75}
                aria-hidden="true"
                className={
                  filled
                    ? 'fill-ink-text text-ink-text'
                    : 'text-hairline'
                }
              />
            )
          })}
        </div>
        {typeof count === 'number' && count > 0 && (
          <span className="text-xs leading-[1.6] font-medium text-ink-muted">
            {t('starRating.count', { avg: Number(value).toFixed(1), count })}
          </span>
        )}
      </div>
    )
  }

  const activeValue = hovered || value

  function handleKeyDown(e, star) {
    if (disabled) return
    let next = null
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      next = Math.min(5, star + 1)
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      next = Math.max(1, star - 1)
    }
    if (next !== null) {
      e.preventDefault()
      onChange?.(next)
    }
  }

  return (
    <div
      role="radiogroup"
      aria-label={t('starRating.groupLabel')}
      className="inline-flex items-center gap-1"
      onMouseLeave={() => setHovered(0)}
    >
      {STARS.map((star) => {
        const filled = star <= activeValue
        const checked = value === star
        return (
          <button
            key={star}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={t('starRating.valueOf5', { value: star })}
            disabled={disabled}
            onMouseEnter={() => !disabled && setHovered(star)}
            onClick={() => !disabled && onChange?.(star)}
            onKeyDown={(e) => handleKeyDown(e, star)}
            className="flex h-11 w-11 min-h-11 cursor-pointer items-center justify-center rounded-pill transition-transform duration-150 ease-out motion-reduce:transition-none hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Star
              size={24}
              strokeWidth={1.75}
              aria-hidden="true"
              className={
                filled
                  ? 'fill-ink-text text-ink-text'
                  : 'text-hairline'
              }
            />
          </button>
        )
      })}
    </div>
  )
}
