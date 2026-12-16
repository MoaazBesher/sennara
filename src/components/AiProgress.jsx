export default function AiProgress({ running = false }) {
  return (
    <div
      aria-hidden="true"
      className={`h-[2px] w-full overflow-hidden rounded-full ${
        running ? 'bg-skeleton' : 'bg-transparent'
      }`}
    >
      {running && (
        <div className="ai-progress-bar h-full w-full origin-left rtl:origin-right bg-ink-text" />
      )}
    </div>
  )
}
