export default function FormError({ message }) {
  if (!message) {
    return null
  }

  return (
    <div
      role="alert"
      className="rounded-xl bg-danger-soft px-3 py-2 text-sm leading-[1.7] font-medium text-danger text-start"
    >
      {message}
    </div>
  )
}
