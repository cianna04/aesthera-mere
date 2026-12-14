export default function AdminLoading({ title }: { title?: string } = {}) {
  return (
    <main
      className="px-5 pb-16 pt-7 sm:px-8 lg:px-10 lg:pt-10"
      aria-label={`Loading ${title ?? "admin page"}`}
      aria-busy="true"
    >
      <div className="mx-auto max-w-[1460px] motion-reduce:animate-none animate-pulse">
        <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <div className="space-y-3">
            <div className="h-3 w-28 rounded bg-[#334b39]/10" />
            {title ? <h1 className="font-seasons text-[clamp(2.4rem,4vw,3.7rem)] leading-none text-[#2e4433]">{title}</h1>
              : <div className="h-10 w-64 max-w-full rounded bg-[#334b39]/10 sm:w-80" />}
          </div>
          <div className="h-11 w-36 rounded-full bg-[#334b39]/10" />
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="h-28 rounded-[22px] border border-[#334b39]/10 bg-white/65" />
          ))}
        </div>

        <div className="mt-5 overflow-hidden rounded-[24px] border border-[#334b39]/10 bg-white/75">
          <div className="border-b border-[#334b39]/8 px-5 py-5 sm:px-6">
            <div className="h-5 w-48 rounded bg-[#334b39]/10" />
            <div className="mt-2 h-3 w-32 rounded bg-[#334b39]/10" />
          </div>
          <div className="divide-y divide-[#334b39]/7">
            {Array.from({ length: 6 }, (_, index) => (
              <div key={index} className="flex min-h-[68px] items-center gap-4 px-5 sm:px-6">
                <div className="h-9 w-9 shrink-0 rounded-full bg-[#334b39]/10" />
                <div className="min-w-0 flex-1">
                  <div className="h-3 w-40 max-w-full rounded bg-[#334b39]/10" />
                  <div className="mt-2 h-2.5 w-24 rounded bg-[#334b39]/10" />
                </div>
                <div className="hidden h-7 w-20 rounded-full bg-[#334b39]/10 sm:block" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
