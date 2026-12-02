/**
 * Skeleton Loaders editoriales en la paleta marfil/arena de El Buen Sabor.
 */

export function MenuGridSkeleton({ count = 6 }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="overflow-hidden rounded-2xl border border-[#E8E1D7] bg-white shadow-2xs"
        >
          <div className="h-44 animate-pulse bg-gradient-to-r from-[#F3EDE3] via-[#FAF7F2] to-[#F3EDE3] sm:h-48" />
          <div className="space-y-3 p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="h-5 w-2/3 animate-pulse rounded-lg bg-[#EFE8DD]" />
              <div className="h-5 w-16 animate-pulse rounded-lg bg-[#F6ECDA]" />
            </div>
            <div className="space-y-1.5">
              <div className="h-3 w-full animate-pulse rounded bg-[#F3EDE3]" />
              <div className="h-3 w-4/5 animate-pulse rounded bg-[#F3EDE3]" />
            </div>
            <div className="flex items-center justify-between border-t border-[#F3EDE3] pt-3">
              <div className="h-3.5 w-20 animate-pulse rounded bg-[#F3EDE3]" />
              <div className="h-8 w-24 animate-pulse rounded-full bg-[#EFE8DD]" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div className="space-y-2">
          <div className="h-3 w-32 animate-pulse rounded bg-[#EFE8DD]" />
          <div className="h-7 w-60 animate-pulse rounded-lg bg-[#EFE8DD]" />
        </div>
        <div className="h-9 w-56 animate-pulse rounded-full bg-[#EFE8DD]" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div
            key={i}
            className="space-y-3 rounded-2xl border border-[#E8E1D7] bg-white p-5 shadow-2xs"
          >
            <div className="h-3 w-24 animate-pulse rounded bg-[#F3EDE3]" />
            <div className="h-7 w-28 animate-pulse rounded-lg bg-[#EFE8DD]" />
            <div className="h-3 w-32 animate-pulse rounded bg-[#F3EDE3]" />
          </div>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-4 rounded-2xl border border-[#E8E1D7] bg-white p-5">
          <div className="h-5 w-48 animate-pulse rounded bg-[#EFE8DD]" />
          {[1, 2, 3].map((k) => (
            <div key={k} className="space-y-2">
              <div className="flex justify-between">
                <div className="h-3.5 w-36 animate-pulse rounded bg-[#F3EDE3]" />
                <div className="h-3.5 w-20 animate-pulse rounded bg-[#F3EDE3]" />
              </div>
              <div className="h-2.5 w-full animate-pulse rounded-full bg-[#F3EDE3]" />
            </div>
          ))}
          <div className="mt-4 flex h-28 items-end gap-2.5 pt-4">
            {[40, 75, 55, 90, 65, 80, 50].map((h, i) => (
              <div
                key={i}
                style={{ height: `${h}%` }}
                className="flex-1 animate-pulse rounded-lg bg-[#F3EDE3]"
              />
            ))}
          </div>
        </div>

        <div className="space-y-3 rounded-2xl border border-[#E8E1D7] bg-white p-5">
          <div className="h-5 w-56 animate-pulse rounded bg-[#EFE8DD]" />
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex items-center justify-between py-2.5">
              <div className="flex items-center gap-3">
                <div className="h-7 w-7 animate-pulse rounded-full bg-[#F6ECDA]" />
                <div className="space-y-1.5">
                  <div className="h-3.5 w-40 animate-pulse rounded bg-[#EFE8DD]" />
                  <div className="h-2.5 w-24 animate-pulse rounded bg-[#F3EDE3]" />
                </div>
              </div>
              <div className="h-4 w-16 animate-pulse rounded bg-[#EFE8DD]" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function KdsSkeleton() {
  return (
    <div className="grid gap-5 lg:grid-cols-3">
      {Array.from({ length: 3 }).map((_, col) => (
        <div
          key={col}
          className="space-y-3 rounded-2xl border border-[#E8E1D7] bg-white/70 p-4"
        >
          <div className="flex items-center justify-between">
            <div className="h-5 w-36 animate-pulse rounded bg-[#EFE8DD]" />
            <div className="h-6 w-8 animate-pulse rounded-full bg-[#F6ECDA]" />
          </div>
          {[1, 2].map((card) => (
            <div
              key={card}
              className="space-y-3 rounded-2xl border border-[#E8E1D7] bg-white p-4"
            >
              <div className="flex justify-between">
                <div className="h-4 w-24 animate-pulse rounded bg-[#EFE8DD]" />
                <div className="h-4 w-14 animate-pulse rounded-full bg-[#F3EDE3]" />
              </div>
              <div className="space-y-1.5">
                <div className="h-3.5 w-4/5 animate-pulse rounded bg-[#F3EDE3]" />
                <div className="h-3.5 w-3/5 animate-pulse rounded bg-[#F3EDE3]" />
              </div>
              <div className="h-9 w-full animate-pulse rounded-xl bg-[#EFE8DD]" />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

export function TableRowsSkeleton({ rows = 5 }) {
  return (
    <div className="space-y-2.5 rounded-2xl border border-[#E8E1D7] bg-white p-4">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="flex items-center justify-between gap-4 border-b border-[#F3EDE3] py-2.5 last:border-b-0"
        >
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 animate-pulse rounded-xl bg-[#F3EDE3]" />
            <div className="space-y-1.5">
              <div className="h-3.5 w-40 animate-pulse rounded bg-[#EFE8DD]" />
              <div className="h-2.5 w-28 animate-pulse rounded bg-[#F3EDE3]" />
            </div>
          </div>
          <div className="h-6 w-20 animate-pulse rounded-full bg-[#F3EDE3]" />
        </div>
      ))}
    </div>
  );
}

export function TicketSkeleton() {
  return (
    <div className="mx-auto max-w-sm space-y-4 rounded-2xl border border-[#E8E1D7] bg-white p-5">
      <div className="flex flex-col items-center space-y-2 border-b border-dashed border-stone-200 pb-4">
        <div className="h-10 w-10 animate-pulse rounded-xl bg-[#EFE8DD]" />
        <div className="h-5 w-40 animate-pulse rounded bg-[#EFE8DD]" />
        <div className="h-3 w-28 animate-pulse rounded bg-[#F3EDE3]" />
        <div className="h-6 w-36 animate-pulse rounded-lg bg-[#F6ECDA]" />
      </div>
      <div className="space-y-2 border-b border-dashed border-stone-200 pb-3">
        {[1, 2, 3].map((k) => (
          <div key={k} className="flex justify-between">
            <div className="h-3 w-20 animate-pulse rounded bg-[#F3EDE3]" />
            <div className="h-3 w-28 animate-pulse rounded bg-[#EFE8DD]" />
          </div>
        ))}
      </div>
      <div className="space-y-2">
        {[1, 2].map((k) => (
          <div key={k} className="flex justify-between">
            <div className="h-3.5 w-44 animate-pulse rounded bg-[#F3EDE3]" />
            <div className="h-3.5 w-14 animate-pulse rounded bg-[#EFE8DD]" />
          </div>
        ))}
      </div>
    </div>
  );
}
