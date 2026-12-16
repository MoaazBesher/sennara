import Spinner from './Spinner'

const VARIANT_CLASSES = {
  primary:
    'h-11 px-4 rounded-pill bg-ink text-canvas text-[15px] font-semibold hover:bg-cta-hover disabled:opacity-50',
  secondary:
    'h-11 px-4 rounded-pill bg-transparent border border-hairline text-ink-text text-[15px] font-semibold hover:bg-hover-overlay disabled:opacity-50',
  ghost:
    'h-11 px-3 rounded-pill text-ink-text text-[15px] font-semibold hover:bg-hover-overlay disabled:opacity-50',
  danger:
    'h-11 px-4 rounded-pill bg-danger text-white text-[15px] font-semibold hover:opacity-90 disabled:opacity-50',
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
      className={`inline-flex min-h-11 items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed transition-[background-color,opacity,transform] duration-150 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 ${variantClass} ${className}`}
      {...props}
    >
      {loading && <Spinner />}
      {children}
    </button>
  )
}
