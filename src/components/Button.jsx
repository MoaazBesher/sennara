import Spinner from './Spinner'

const VARIANT_CLASSES = {
  primary:
    'h-11 px-4 rounded-xl bg-brand-700 text-white text-[15px] font-semibold hover:bg-brand-800 active:bg-brand-900 disabled:opacity-50',
  secondary:
    'h-11 px-4 rounded-xl bg-surface border border-line text-ink text-[15px] font-semibold hover:bg-sunken disabled:opacity-50',
  ghost:
    'h-11 px-3 rounded-xl text-brand-700 text-[15px] font-semibold hover:bg-brand-50 disabled:opacity-50',
  danger:
    'h-11 px-4 rounded-xl bg-danger text-white text-[15px] font-semibold hover:opacity-90 disabled:opacity-50',
}

export default function Button({
  children,
  variant = 'primary',
  loading = false,
  disabled = false,
  type = 'button',
  className = '',
  ...props
}) {
  const variantClass = VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex min-h-11 items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed transition-[background-color,opacity,transform] duration-150 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 ${variantClass} ${className}`}
      {...props}
    >
      {loading && <Spinner />}
      {children}
    </button>
  )
}
