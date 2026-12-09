import { useId } from 'react'
import { ChevronDown } from 'lucide-react'

export default function SelectField({
  label,
  error,
  helper,
  disabled = false,
  dir,
  id,
  children,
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
          className="text-sm leading-[1.7] font-semibold text-ink text-start"
        >
          {label}
        </label>
      )}
      <div className="relative">
        <select
          id={fieldId}
          dir={dir}
          disabled={disabled}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={hasMessage ? messageId : undefined}
          className={`h-11 w-full appearance-none rounded-xl border bg-surface ps-3 pe-8 text-base text-ink text-start transition-[border-color,box-shadow] duration-150 ease-out motion-reduce:transition-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20 focus:outline-none disabled:bg-sunken disabled:text-faint disabled:cursor-not-allowed ${
            error ? 'border-danger' : 'border-line'
          }`}
          {...props}
        >
          {children}
        </select>
        <ChevronDown
          size={20}
          strokeWidth={1.75}
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 end-3 -translate-y-1/2 text-muted"
        />
      </div>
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
          className="text-xs leading-[1.6] font-medium text-muted text-start"
        >
          {helper}
        </p>
      ) : null}
    </div>
  )
}
