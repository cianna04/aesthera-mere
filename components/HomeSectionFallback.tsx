type Variant = "hero" | "cards" | "split";

export default function HomeSectionFallback({ label, variant = "cards", className = "" }: {
  label: string; variant?: Variant; className?: string;
}) {
  const dark = variant === "hero";
  return <section role="status" aria-label={`Loading ${label}`} aria-busy="true"
    className={`${className} px-6 py-14 md:px-10 ${dark ? "bg-[#4C5534]" : "bg-[#FFFCF3]"}`}>
    <div aria-hidden="true" className={`mx-auto max-w-[1280px] animate-pulse motion-reduce:animate-none ${dark ? "grid items-center gap-10 lg:grid-cols-2" : ""}`}>
      <div className={dark ? "flex min-h-[500px] flex-col justify-center" : ""}>
        <div className={`h-2.5 w-28 rounded-full ${dark ? "bg-white/25" : "bg-[#80755F]/15"}`} />
        <div className={`mt-7 h-12 w-full max-w-[520px] rounded-xl ${dark ? "bg-white/20" : "bg-[#4C5534]/10"}`} />
        <div className={`mt-4 h-4 w-full max-w-[420px] rounded-full ${dark ? "bg-white/15" : "bg-[#80755F]/10"}`} />
        {variant === "hero" && <div className="mt-9 h-11 w-36 rounded-full bg-white/20" />}
      </div>
      {variant === "cards" ? <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((item) => <div key={item} className="overflow-hidden rounded-[22px] border border-[#80755F]/10 bg-white">
          <div className="aspect-[4/3] bg-[#80755F]/10" /><div className="space-y-3 p-4"><div className="h-4 w-2/3 rounded bg-[#4C5534]/10" /><div className="h-3 w-1/2 rounded bg-[#80755F]/10" /></div>
        </div>)}
      </div> : <div className={`${dark ? "h-[440px] bg-white/10" : "mt-10 h-[300px] bg-[#80755F]/10"} rounded-[26px]`} />}
    </div>
  </section>;
}
