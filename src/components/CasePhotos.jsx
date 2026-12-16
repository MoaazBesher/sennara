import { useLang } from '../i18n'

export default function CasePhotos({ photos, title }) {
  const { t } = useLang()
  const validPhotos = (Array.isArray(photos) ? photos : []).filter(
    (p) => typeof p?.data === 'string' && p.data.length > 0
  )

  if (validPhotos.length === 0) {
    return null
  }

  if (validPhotos.length === 1) {
    return (
      <div className="aspect-[4/3] w-full overflow-hidden rounded-2xl bg-skeleton">
        <img
          src={validPhotos[0].data}
          alt={t('photos.caseAlt', { title, index: 1 })}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover"
        />
      </div>
    )
  }

  return (
    <div className="grid grid-cols-2 gap-1">
      {validPhotos.slice(0, 2).map((photo, idx) => (
        <div
          key={idx}
          className="aspect-square overflow-hidden rounded-xl bg-skeleton"
        >
          <img
            src={photo.data}
            alt={t('photos.caseAlt', { title, index: idx + 1 })}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover"
          />
        </div>
      ))}
    </div>
  )
}
