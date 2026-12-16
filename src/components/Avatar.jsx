const SIZE_CLASSES = {
  24: 'h-6 w-6 text-xs',
  32: 'h-8 w-8 text-sm',
  40: 'h-10 w-10 text-sm',
  56: 'h-14 w-14 text-lg',
  96: 'h-24 w-24 text-2xl',
}

export default function Avatar({ src, name = '', size = 32 }) {
  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES[32]
  const initial = name ? name.trim().charAt(0) : ''

  if (typeof src === 'string' && src.length > 0) {
    return (
      <div
        className={`shrink-0 overflow-hidden rounded-full border border-hairline bg-skeleton ${sizeClass}`}
      >
        <img
          src={src}
          alt={name}
          className="h-full w-full object-cover"
        />
      </div>
    )
  }

  return (
    <div
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full border border-hairline bg-skeleton font-bold text-ink-text ${sizeClass}`}
    >
      {initial}
    </div>
  )
}
