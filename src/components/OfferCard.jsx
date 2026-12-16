import { Link } from 'react-router-dom'
import { useLang } from '../i18n'
import { formatDistance } from '../lib/geo'
import Avatar from './Avatar'
import Button from './Button'
import StarRating from './StarRating'

const MAX_CHIPS = 3

function ChipGroup({ items }) {
  if (!Array.isArray(items) || items.length === 0) return null
  const visible = items.slice(0, MAX_CHIPS)
  const extra = items.length - visible.length

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {visible.map((label) => (
        <span
          key={label}
          className="rounded-pill border border-hairline dark:border-hairline-strong px-2 py-0.5 text-xs text-ink-text"
        >
          {label}
        </span>
      ))}
      {extra > 0 && (
        <span className="rounded-pill border border-hairline dark:border-hairline-strong px-2 py-0.5 text-xs text-ink-text">
          +{extra}
        </span>
      )}
    </div>
  )
}

export default function OfferCard({
  offer,
  distanceKm = null,
  compact = false,
  onRequest,
}) {
  const { lang, t } = useLang()
  const student = offer?.student || {}
  const name = student.name || t('offerCard.defaultStudent')
  const avatar = student.avatar || null
  const faculty = offer?.faculty || student.faculty || ''
  const year = offer?.year ?? student.year ?? ''
  const ratingAvg = Number(student.ratingAvg || 0)
  const ratingCount = Number(student.ratingCount || 0)

  const areaLabels = Array.isArray(offer?.serviceAreas) ? offer.serviceAreas : []
  const typeLabels = Array.isArray(offer?.caseTypes)
    ? offer.caseTypes.map((v) => t(`caseType.${v}`))
    : []
  const distanceLabel = formatDistance(distanceKm, lang)

  return (
    <article
      className={`flex flex-col text-start ${
        compact
          ? 'gap-2 border-b border-hairline-subtle py-3 last:border-b-0'
          : 'gap-3 border-b border-hairline px-4 py-3 transition-colors duration-150 ease-out hover:bg-hover-overlay'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <Avatar src={avatar} name={name} size={40} />
          <div className="min-w-0">
            <Link
              to={`/u/${offer.studentId}`}
              className="block truncate text-[15px] font-bold text-ink-text hover:text-link hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              {name}
            </Link>
            <p className="truncate text-[13px] font-medium text-ink-muted">
              {faculty} · {t('common.year', { year })}
            </p>
          </div>
        </div>

        <div className="shrink-0">
          {ratingCount > 0 ? (
            <StarRating value={ratingAvg} count={ratingCount} readOnly />
          ) : (
            <span className="text-xs leading-[1.6] font-medium text-ink-muted">
              {t('common.new')}
            </span>
          )}
        </div>
      </div>

      {!compact && (
        <div className="flex flex-col gap-1.5">
          <ChipGroup items={areaLabels} />
          <ChipGroup items={typeLabels} />
        </div>
      )}

      {offer?.headline && (
        <p
          className={`line-clamp-2 text-[15px] ${
            lang === 'ar' ? 'leading-6' : 'leading-5'
          } text-ink-text`}
        >
          {offer.headline}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        {distanceLabel ? (
          <span className="text-xs leading-[1.6] font-medium text-ink-muted">
            {distanceLabel}
          </span>
        ) : (
          <span />
        )}

        {onRequest && (
          <Button
            variant="primary"
            onClick={() => onRequest(offer)}
            className="h-9 min-h-9 px-3 text-xs"
          >
            {t('offerCard.requestBtn')}
          </Button>
        )}
      </div>
    </article>
  )
}
