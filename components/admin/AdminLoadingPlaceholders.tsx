export function AdminLoadingRows({ label, count = 3 }: { label: string; count?: number }) {
  return <div role="status" aria-label={`Loading ${label}`} aria-busy="true" className="animate-pulse motion-reduce:animate-none">
    <span className="sr-only">Loading {label}…</span>
    <div aria-hidden="true" className="divide-y divide-[#334b39]/10">
      {Array.from({ length: count }, (_, index) => <div key={index} className="flex min-h-16 items-center gap-3 px-4 py-3 sm:px-5">
        <div className="size-9 shrink-0 rounded-full bg-[#334b39]/10" />
        <div className="min-w-0 flex-1"><div className="h-3.5 w-36 max-w-full rounded bg-[#334b39]/10" /><div className="mt-2 h-2.5 w-48 max-w-full rounded bg-[#334b39]/8" /></div>
        <div className="hidden h-6 w-16 rounded-full bg-[#334b39]/10 sm:block" />
      </div>)}
    </div>
  </div>;
}

export function AdminLoadingCards({ label, count = 3 }: { label: string; count?: number }) {
  return <div role="status" aria-label={`Loading ${label}`} aria-busy="true" className={`grid animate-pulse gap-3 motion-reduce:animate-none sm:grid-cols-2 ${count === 4 ? "xl:grid-cols-4" : "xl:grid-cols-3"}`}>
    <span className="sr-only">Loading {label}…</span>
    {Array.from({ length: count }, (_, index) => <div key={index} aria-hidden="true" className="min-h-28 rounded-[22px] border border-[#334b39]/10 bg-white/75 p-5">
      <div className="h-7 w-12 rounded bg-[#334b39]/10" /><div className="mt-4 h-3 w-28 max-w-full rounded bg-[#334b39]/10" />
    </div>)}
  </div>;
}
