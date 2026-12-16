import { timeAgo } from '../lib/format'
import { resolveReviewByline } from '../lib/reviews'
import Button from './Button'
import StarRating from './StarRating'

export default function ReviewList({
  reviews = [],
  hasMore = false,
  loadingMore = false,
  onLoadMore,
}) {
  if (reviews.length === 0) {
    return null
  }

  return (
    <div className="flex flex-col gap-4">
      {reviews.map((review) => (
        <article
          key={review.id}
          className="flex flex-col gap-2 rounded-2xl border border-hairline bg-surface p-4 text-start"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-ink-text">
              {resolveReviewByline(review)}
            </span>
            <span className="text-xs leading-[1.6] font-medium text-ink-muted">
              {timeAgo(review.createdAt)}
            </span>
          </div>

          <StarRating value={review.rating} readOnly />

          {review.comment && (
            <p className="line-clamp-4 text-sm leading-[1.7] text-ink-text">
              {review.comment}
            </p>
          )}
        </article>
      ))}

      {hasMore && (
        <div className="flex justify-center pt-2">
          <Button
            variant="secondary"
            loading={loadingMore}
            onClick={onLoadMore}
          >
            تحميل المزيد
          </Button>
        </div>
      )}
    </div>
  )
}
