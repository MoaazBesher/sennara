import { useLang } from '../i18n'

export default function Logo() {
  const { t } = useLang()
  return (
    <span className="text-xl font-bold text-ink">{t('app.name')}</span>
  )
}
