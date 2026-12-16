import { ExternalLink } from 'lucide-react'
import { useLang } from '../i18n'

export default function ContactPanel({ casePrivate }) {
  const { t } = useLang()
  const isAvailable = Boolean(casePrivate && casePrivate.revealed)
  const phoneDigits = String(casePrivate?.phone || '').replace(/\D/g, '')
  const waUrl = `https://wa.me/${phoneDigits}?text=${encodeURIComponent(t('contact.waPrefill'))}`

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-hairline bg-surface p-4 text-start md:p-6">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex h-6 items-center rounded-pill border border-hairline dark:border-hairline-strong px-3 text-xs font-semibold text-ink-text">
          {t('contact.acceptedBadge')}
        </span>
      </div>

      {!isAvailable ? (
        <p className="text-sm leading-[1.7] text-ink-muted">
          {t('contact.unavailable')}
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2 text-sm leading-[1.7]">
            <div className="flex items-center justify-between gap-2 border-b border-hairline-subtle pb-2">
              <span className="text-ink-muted">{t('contact.patientName')}</span>
              <span className="font-semibold text-ink-text">{casePrivate.name}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-ink-muted">{t('contact.phone')}</span>
              <span dir="ltr" className="inline-block font-semibold text-ink-text">
                {casePrivate.phone}
              </span>
            </div>
          </div>

          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 min-h-11 w-full items-center justify-center gap-1.5 rounded-pill bg-ink px-4 text-[15px] font-semibold text-canvas transition-[background-color] duration-150 ease-out hover:bg-cta-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 sm:w-auto"
          >
            <ExternalLink size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>{t('contact.whatsapp')}</span>
          </a>
        </div>
      )}
    </section>
  )
}
