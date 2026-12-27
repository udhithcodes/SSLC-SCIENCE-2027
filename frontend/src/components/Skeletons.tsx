export function TopProgressBar({ active }: { active: boolean }) {
  if (!active) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden bg-[#E7DCCB]/60">
      <div className="h-full w-1/3 rounded-r-full bg-[#9E7B4F] animate-progress-slide" />
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-5 sm:space-y-6 animate-fade-in">
      {/* Espresso Hero Skeleton */}
      <div className="rounded-2xl bg-[#302424] p-5 sm:p-7">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-3 flex-1 max-w-xl">
            <div className="h-3 w-48 rounded bg-[#433333]" />
            <div className="h-8 w-64 rounded-lg bg-[#433333]" />
            <div className="h-4 w-full rounded bg-[#433333]" />
          </div>
          <div className="flex gap-2.5">
            <div className="h-10 w-36 rounded-xl bg-[#9E7B4F]/40" />
            <div className="h-10 w-36 rounded-xl bg-[#FCF4EE]/20" />
          </div>
        </div>
      </div>

      {/* 5 Stat Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 sm:gap-4">
        {[1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className={`rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] p-4 ${
              i === 5 ? 'col-span-2 sm:col-span-1' : ''
            }`}
          >
            <div className="h-8 w-8 rounded-lg skeleton-shimmer" />
            <div className="mt-3 h-7 w-14 rounded skeleton-shimmer" />
            <div className="mt-2 h-3 w-24 rounded skeleton-shimmer" />
          </div>
        ))}
      </div>

      {/* 4 Subject Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 sm:gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="rounded-xl border border-[#E7DCCB] bg-[#FFFAF5] p-5 space-y-3">
            <div className="h-10 w-10 rounded-xl skeleton-shimmer" />
            <div className="h-5 w-28 rounded skeleton-shimmer" />
            <div className="h-3 w-20 rounded skeleton-shimmer" />
            <div className="h-2 w-full rounded-full skeleton-shimmer" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function ChapterSkeleton() {
  return (
    <div className="space-y-5 animate-fade-in">
      {/* Chapter Header */}
      <div className="rounded-2xl border border-[#E7DCCB] bg-[#FCF4EE] p-6 space-y-3">
        <div className="flex gap-2">
          <div className="h-5 w-20 rounded-md skeleton-shimmer" />
          <div className="h-5 w-16 rounded-md skeleton-shimmer" />
        </div>
        <div className="h-8 w-72 max-w-full rounded-lg skeleton-shimmer" />
        <div className="h-2 w-56 rounded-full skeleton-shimmer" />
      </div>

      {/* 4 Mark Tabs Bar */}
      <div className="rounded-xl border border-[#E7DCCB] bg-[#FCF4EE] p-4">
        <div className="grid grid-cols-2 gap-2 sm:flex">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-10 w-full sm:w-28 rounded-xl skeleton-shimmer" />
          ))}
        </div>
      </div>

      {/* Question Cards */}
      {[1, 2, 3].map((i) => (
        <div key={i} className="rounded-xl border border-[#E7DCCB] bg-[#FCF4EE] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex gap-2">
              <div className="h-6 w-12 rounded-md skeleton-shimmer" />
              <div className="h-6 w-16 rounded-md skeleton-shimmer" />
            </div>
            <div className="flex gap-1.5">
              <div className="h-7 w-24 rounded-lg skeleton-shimmer" />
              <div className="h-7 w-24 rounded-lg skeleton-shimmer" />
            </div>
          </div>
          <div className="space-y-2">
            <div className="h-4 w-full rounded skeleton-shimmer" />
            <div className="h-4 w-4/5 rounded skeleton-shimmer" />
          </div>
          <div className="h-20 w-full rounded-lg skeleton-shimmer" />
        </div>
      ))}
    </div>
  );
}

export function ExamSkeleton() {
  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center justify-between rounded-2xl border border-[#E7DCCB] bg-[#FCF4EE] px-5 py-4">
        <div className="space-y-2">
          <div className="h-3 w-36 rounded skeleton-shimmer" />
          <div className="h-6 w-56 rounded skeleton-shimmer" />
        </div>
        <div className="flex gap-2">
          <div className="h-9 w-20 rounded-xl skeleton-shimmer" />
          <div className="h-9 w-28 rounded-xl skeleton-shimmer" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 rounded-2xl border border-[#E7DCCB] bg-[#FCF4EE] p-6 space-y-4">
          <div className="h-6 w-40 rounded skeleton-shimmer" />
          <div className="h-5 w-full rounded skeleton-shimmer" />
          <div className="h-5 w-3/4 rounded skeleton-shimmer" />
          <div className="space-y-2.5 pt-2">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-12 w-full rounded-xl skeleton-shimmer" />
            ))}
          </div>
        </div>
        <div className="rounded-2xl border border-[#E7DCCB] bg-[#FCF4EE] p-5 space-y-3">
          <div className="h-5 w-32 rounded skeleton-shimmer" />
          <div className="grid grid-cols-5 gap-2">
            {Array.from({ length: 15 }).map((_, idx) => (
              <div key={idx} className="h-9 rounded-lg skeleton-shimmer" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function ListPageSkeleton() {
  return (
    <div className="space-y-5 animate-fade-in">
      <div className="rounded-2xl border border-[#E7DCCB] bg-[#FCF4EE] p-6 space-y-3">
        <div className="h-7 w-52 rounded-lg skeleton-shimmer" />
        <div className="h-4 w-80 max-w-full rounded skeleton-shimmer" />
      </div>
      {[1, 2, 3].map((i) => (
        <div key={i} className="rounded-xl border border-[#E7DCCB] bg-[#FCF4EE] p-5 space-y-3">
          <div className="h-5 w-44 rounded skeleton-shimmer" />
          <div className="h-4 w-full rounded skeleton-shimmer" />
          <div className="h-4 w-2/3 rounded skeleton-shimmer" />
        </div>
      ))}
    </div>
  );
}
