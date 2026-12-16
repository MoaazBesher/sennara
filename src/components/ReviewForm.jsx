import { useId, useState } from 'react'
import { useLang } from '../i18n'
import { toArabicError } from '../lib/errors'
import { submitCaseReview } from '../lib/reviews'
import Avatar from './Avatar'
import Button from './Button'
import FormError from './FormError'
import StarRating from './StarRating'

export default function ReviewForm({
  caseId,
  patientId,
  patientName,
  studentId,
  studentName,
  studentAvatar,
  onSuccess,
}) {
  const { t } = useLang()
  const commentId = useId()
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e) {
    e.preventDefault()
    if (rating < 1 || submitting) return

    setError('')
    setSubmitting(true)
    try {
      const res = await submitCaseReview({
        caseId,
        patientId,
        patientName,
        studentId,
        rating,
        comment,
      })
      onSuccess(res.review)
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error('Failed to submit review:', err)
      }
      setError(toArabicError(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-hairline bg-surface p-4 text-start md:p-6">
      <h2 className="text-xl leading-[1.45] font-bold text-ink-text">
        {t('reviewForm.title')}
      </h2>

      <div className="flex items-center gap-2">
        <Avatar src={studentAvatar} name={studentName} size={40} />
        <span className="text-base font-semibold text-ink-text">{studentName}</span>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <span className="text-sm leading-[1.7] font-semibold text-ink-text">
            {t('reviewForm.ratingLabel')}
          </span>
          <StarRating
            value={rating}
            onChange={setRating}
            disabled={submitting}
          />
        </div>

        <div className="flex flex-col gap-1">
          <label
            htmlFor={commentId}
            className="text-sm leading-[1.7] font-semibold text-ink-text"
          >
            {t('reviewForm.commentLabel')}
          </label>
          <textarea
            id={commentId}
            maxLength={400}
            disabled={submitting}
            placeholder={t('reviewForm.commentPlaceholder')}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            className="min-h-[120px] w-full resize-none rounded-xl border border-hairline bg-surface px-3 py-3 text-base leading-[1.7] text-ink-text text-start placeholder:text-ink-subtle transition-[border-color,box-shadow] duration-150 ease-out motion-reduce:transition-none focus:border-hairline-strong focus:ring-2 focus:ring-focus/20 focus:outline-none disabled:bg-skeleton disabled:text-ink-muted"
          />
          <p className="text-xs leading-[1.6] font-medium text-ink-muted text-end">
            {comment.length}/400
          </p>
        </div>

        <FormError message={error} />

        <div>
          <Button
            type="submit"
            loading={submitting}
            disabled={rating < 1}
            className="w-full sm:w-auto"
          >
            {t('reviewForm.submit')}
          </Button>
        </div>
      </form>
    </section>
  )
}
