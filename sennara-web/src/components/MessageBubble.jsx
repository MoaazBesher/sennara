function formatTime24(timestamp) {
  if (!timestamp) {
    return ''
  }
  const date =
    typeof timestamp.toDate === 'function'
      ? timestamp.toDate()
      : new Date(timestamp)
  if (Number.isNaN(date.getTime())) {
    return ''
  }
  const h = date.getHours()
  const m = date.getMinutes()
  return `${h}:${String(m).padStart(2, '0')}`
}

export default function MessageBubble({ message, isMine }) {
  const timeText = formatTime24(message.createdAt)

  return (
    <div className={`flex flex-col ${isMine ? 'items-start' : 'items-end'}`}>
      <div
        className={`max-w-[80%] rounded-2xl px-3 py-2 text-start ${
          isMine
            ? 'ms-auto bg-brand-700 text-white'
            : 'me-auto border border-line bg-surface text-ink'
        }`}
      >
        <p className="text-base leading-[1.75] whitespace-pre-wrap break-words">
          {message.text}
        </p>
        {timeText && (
          <p
            className={`mt-1 text-[11px] leading-[1.2] ${
              isMine ? 'text-white/70' : 'text-muted'
            }`}
          >
            {timeText}
          </p>
        )}
      </div>
    </div>
  )
}
