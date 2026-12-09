import { ExternalLink } from 'lucide-react'

const WA_PREFILL_TEXT = 'مرحبًا، أنا طالب أسنان واتقبلت حالتي على سنارة.'

export default function ContactPanel({ casePrivate }) {
  const isAvailable = Boolean(casePrivate && casePrivate.revealed)
  const phoneDigits = String(casePrivate?.phone || '').replace(/\D/g, '')
  const waUrl = `https://wa.me/${phoneDigits}?text=${encodeURIComponent(WA_PREFILL_TEXT)}`

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-4 text-start shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex h-6 items-center rounded-full bg-success-bg px-3 text-xs font-semibold text-success">
          المريض قبلك.
        </span>
      </div>

      {!isAvailable ? (
        <p className="text-sm leading-[1.7] text-muted">
          بيانات التواصل لسه مش متاحة.
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2 text-sm leading-[1.7]">
            <div className="flex items-center justify-between gap-2 border-b border-line pb-2">
              <span className="text-muted">اسم المريض</span>
              <span className="font-semibold text-ink">{casePrivate.name}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted">رقم الموبايل</span>
              <span dir="ltr" className="inline-block font-semibold text-ink">
                {casePrivate.phone}
              </span>
            </div>
          </div>

          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 min-h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-brand-700 px-4 text-[15px] font-semibold text-white transition-[background-color] duration-150 ease-out hover:bg-brand-800 active:bg-brand-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 sm:w-auto"
          >
            <ExternalLink size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>كلّم المريض على واتساب</span>
          </a>
        </div>
      )}
    </section>
  )
}
