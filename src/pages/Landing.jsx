import { Link } from 'react-router-dom'
import Logo from '../components/Logo'
import { useLang } from '../i18n'

export default function Landing() {
  const { lang, setLang, t } = useLang()

  return (
    <div className="min-h-screen bg-canvas">
      <header className="sticky top-0 z-30 border-b border-hairline bg-surface">
        <div className="mx-auto flex h-14 w-full max-w-[680px] items-center justify-between px-4 md:h-16 md:px-6">
          <Link
            to="/"
            className="rounded-pill focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
          >
            <Logo />
          </Link>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}
              className="inline-flex min-h-11 cursor-pointer items-center rounded-pill px-3 text-sm font-semibold text-ink-muted hover:bg-hover-overlay hover:text-ink-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
            >
              {lang === 'ar' ? 'EN' : t('account.langAr')}
            </button>
            <Link
              to="/login"
              className="inline-flex min-h-11 items-center rounded-pill px-3 text-[15px] font-semibold text-ink-text hover:bg-hover-overlay focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
            >
              {t('landing.signIn')}
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[680px] px-4 py-6 md:px-6 md:py-8">
        <section className="flex flex-col gap-4 text-start">
          <h1 className="text-[30px] leading-[1.35] font-bold text-ink-text">
            {t('landing.heroTitle')}
          </h1>
          <p className="text-base leading-[1.75] text-ink-text">
            {t('landing.heroBody')}
          </p>

          <div className="flex flex-col gap-2 pt-2 sm:flex-row sm:gap-4">
            <Link
              to="/register"
              state={{ role: 'patient' }}
              className="inline-flex h-11 min-h-11 items-center justify-center rounded-pill bg-ink px-4 text-[15px] font-semibold text-canvas transition-[background-color] duration-150 ease-out hover:bg-cta-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
            >
              {t('landing.postCase')}
            </Link>
            <Link
              to="/register"
              state={{ role: 'student' }}
              className="inline-flex h-11 min-h-11 items-center justify-center rounded-pill border border-hairline bg-transparent px-4 text-[15px] font-semibold text-ink-text transition-[background-color] duration-150 ease-out hover:bg-hover-overlay focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
            >
              {t('landing.registerStudent')}
            </Link>
          </div>
        </section>

        <section className="mt-8 flex flex-col gap-4 border-t border-hairline pt-6 text-start">
          <h2 className="text-xl leading-[1.45] font-bold text-ink-text">
            {t('landing.howTitle')}
          </h2>
          <ol className="flex list-decimal flex-col gap-2 ps-6 text-base leading-[1.75] text-ink-text">
            <li>{t('landing.how1')}</li>
            <li>{t('landing.how2')}</li>
            <li>{t('landing.how3')}</li>
          </ol>
          <p className="text-sm leading-[1.7] text-ink-muted">
            {t('landing.privacyNote')}
          </p>
        </section>
      </main>
    </div>
  )
}
