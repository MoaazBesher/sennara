export default function AiProgress({ running = false }) {
  return (
    <div
      aria-hidden="true"
      className={`h-[2px] w-full overflow-hidden rounded-full ${
        running ? 'bg-brand-100' : 'bg-transparent'
      }`}
    >
      {running && (
        <div className="ai-progress-bar h-full w-full origin-left rtl:origin-right bg-brand-500" />
      )}
    </div>
  )
}
