import { useId } from 'react'

export default function TextField({
  label,
  error,
  helper,
  disabled = false,
  dir,
  id,
  ...props
}) {
  const generatedId = useId()
  const fieldId = id || generatedId
  const messageId = `${fieldId}-message`
  const hasMessage = Boolean(error || helper)

  return (
    <div className="flex flex-col gap-1">
      {label && (
        <label
          htmlFor={fieldId}
          className="text-sm leading-[1.7] font-semibold text-ink-text text-start"
        >
          {label}
        </label>
      )}
      <input
        id={fieldId}
        dir={dir}
        disabled={disabled}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={hasMessage ? messageId : undefined}
        className={`h-11 w-full rounded-xl border bg-surface px-3 text-base text-ink-text text-start placeholder:text-ink-subtle transition-[border-color,box-shadow] duration-150 ease-out motion-reduce:transition-none focus:border-hairline-strong focus:ring-2 focus:ring-focus/20 focus:outline-none disabled:bg-skeleton disabled:text-ink-muted disabled:cursor-not-allowed ${
          error ? 'border-danger' : 'border-hairline'
        }`}
        {...props}
      />
      {error ? (
        <p
          id={messageId}
          role="alert"
          className="text-xs leading-[1.6] font-medium text-danger text-start"
        >
          {error}
        </p>
      ) : helper ? (
        <p
          id={messageId}
          className="text-xs leading-[1.6] font-medium text-ink-muted text-start"
        >
          {helper}
        </p>
      ) : null}
    </div>
  )
}
