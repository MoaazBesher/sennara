import { useEffect, useMemo, useState } from 'react'
import { Users } from 'lucide-react'
import AppShell from '../components/AppShell'
import Button from '../components/Button'
import CaseCardSkeleton from '../components/CaseCardSkeleton'
import FormError from '../components/FormError'
import OfferCard from '../components/OfferCard'
import RequestFromOfferSheet from '../components/RequestFromOfferSheet'
import { useAuth } from '../context/AuthContext'
import { useLang } from '../i18n'
import { toArabicError } from '../lib/errors'
import { cityEntry, formatDistance, isNear, pointOf } from '../lib/geo'
import {
  listActiveOffers,
  sortOffersByProximityAndRating,
} from '../lib/offers'

function dedupeOffersById(list) {
  const seen = new Set()
  const unique = []
  for (const item of list) {
    const id = String(item?.id || '')
    if (!id || seen.has(id)) continue
    seen.add(id)
    unique.push(item)
  }
  return unique
}

export default function Offers() {
  const { profile, role } = useAuth()
  const { lang, t } = useLang()

  const [offers, setOffers] = useState([])
  const [cursor, setCursor] = useState(null)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState('')
  const [selectedOffer, setSelectedOffer] = useState(null)

  useEffect(() => {
    let cancelled = false

    async function loadInitial() {
      setLoading(true)
      setError('')
      try {
        const res = await listActiveOffers(null)
        if (!cancelled) {
          setOffers(dedupeOffersById(res.items))
          setCursor(res.lastDoc)
          setHasMore(res.hasMore)
        }
      } catch (err) {
        if (!cancelled) {
          setError(toArabicError(err))
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    loadInitial()
    return () => {
      cancelled = true
    }
  }, [])

  async function handleLoadMore() {
    if (!cursor || loadingMore) return
    setLoadingMore(true)
    setError('')
    try {
      const res = await listActiveOffers(cursor)
      setOffers((prev) => dedupeOffersById([...prev, ...res.items]))
      setCursor(res.lastDoc)
      setHasMore(res.hasMore)
    } catch (err) {
      setError(toArabicError(err))
    } finally {
      setLoadingMore(false)
    }
  }

  const viewerPoint = useMemo(() => {
    const pinned = pointOf(profile)
    if (pinned) return pinned
    const city = cityEntry(profile?.city)
    return city ? { lat: city.lat, lng: city.lng } : null
  }, [profile])

  const sortedRows = useMemo(
    () => sortOffersByProximityAndRating(offers, viewerPoint),
    [offers, viewerPoint]
  )

  const hasNearbyOffer = useMemo(() => {
    if (!viewerPoint) return true
    return sortedRows.some((row) => isNear(row.distanceKm))
  }, [sortedRows, viewerPoint])

  const nearestRow = sortedRows.length > 0 ? sortedRows[0] : null
  const nearestDistance = formatDistance(nearestRow?.distanceKm, lang)
  const showOnlyNearest =
    Boolean(viewerPoint) &&
    sortedRows.length > 0 &&
    !hasNearbyOffer &&
    nearestRow?.distanceKm !== null

  const onRequestHandler =
    role === 'patient' ? (offer) => setSelectedOffer(offer) : undefined

  return (
    <AppShell>
      <div className="flex flex-col">
        <header className="sticky top-[53px] md:top-0 z-20 flex h-[53px] items-center border-b border-hairline bg-canvas/95 px-4 backdrop-blur-sm">
          <h1 className="truncate text-[20px] leading-6 font-bold text-ink-text">
            {t('offers.title')}
          </h1>
        </header>

        <FormError message={error} />

        {loading ? (
          <div className="flex flex-col">
            <CaseCardSkeleton />
            <CaseCardSkeleton />
            <CaseCardSkeleton />
          </div>
        ) : sortedRows.length === 0 ? (
          <div className="mx-auto flex max-w-sm flex-col items-center gap-3 px-4 py-12 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-skeleton text-ink-text">
              <Users size={24} strokeWidth={1.75} aria-hidden="true" />
            </div>
            <p className="text-[15px] font-semibold text-ink-text">
              {t('offers.empty')}
            </p>
            <Button variant="secondary" disabled>
              {t('offers.sortNearest')}
            </Button>
          </div>
        ) : showOnlyNearest ? (
          <div className="flex flex-col">
            <p className="border-b border-hairline px-4 py-3 text-[15px] leading-6 text-ink-muted text-start">
              {t('offers.nearestOnly', {
                name: nearestRow.offer.student?.name || t('offerCard.defaultStudent'),
                distance: nearestDistance,
              })}
            </p>
            <OfferCard
              offer={nearestRow.offer}
              distanceKm={nearestRow.distanceKm}
              onRequest={onRequestHandler}
            />
          </div>
        ) : (
          <div className="flex flex-col">
            {sortedRows.map((row) => (
              <OfferCard
                key={row.offer.id}
                offer={row.offer}
                distanceKm={row.distanceKm}
                onRequest={onRequestHandler}
              />
            ))}

            {hasMore && (
              <div className="px-4 py-4">
                <Button
                  variant="secondary"
                  loading={loadingMore}
                  onClick={handleLoadMore}
                  className="w-full"
                >
                  {t('common.showMore')}
                </Button>
              </div>
            )}
          </div>
        )}
      </div>

      <RequestFromOfferSheet
        open={Boolean(selectedOffer)}
        offer={selectedOffer}
        onClose={() => setSelectedOffer(null)}
      />
    </AppShell>
  )
}
