export default function CaseCardSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="h-10 w-10 shrink-0 rounded-full bg-sunken animate-pulse" />
          <div className="flex flex-col gap-1">
            <div className="h-4 w-24 rounded-xl bg-sunken animate-pulse" />
            <div className="h-3 w-36 rounded-xl bg-sunken animate-pulse" />
          </div>
        </div>
        <div className="h-6 w-16 rounded-full bg-sunken animate-pulse" />
      </div>

      <div className="h-6 w-3/4 rounded-xl bg-sunken animate-pulse" />
      <div className="h-4 w-full rounded-xl bg-sunken animate-pulse" />
      <div className="h-4 w-5/6 rounded-xl bg-sunken animate-pulse" />

      <div className="flex items-center justify-between pt-2">
        <div className="h-6 w-16 rounded-full bg-sunken animate-pulse" />
        <div className="h-9 w-16 rounded-xl bg-sunken animate-pulse" />
      </div>
    </div>
  )
}
