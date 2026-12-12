import type { ReactNode } from "react";

export default function AuthFrame({ title, children }: { title: string; children: ReactNode }) {
  return <main className="relative isolate grid min-h-dvh overflow-hidden bg-[#e9e7dc] text-[#304534] lg:grid-cols-[minmax(0,1fr)_minmax(480px,0.9fr)]">
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(circle_at_80%_16%,#fffdf0_0%,transparent_35%),radial-gradient(circle_at_12%_85%,#d1d6c8_0%,transparent_38%)]" />
    <section className="relative hidden min-h-dvh overflow-hidden bg-[#253a2c] px-14 py-12 text-[#f8f5eb] lg:flex lg:flex-col lg:justify-between xl:px-20">
      <div aria-hidden="true" className="pointer-events-none absolute -right-48 top-[13%] h-[600px] w-[600px] rounded-full border border-[#d6c9a8]/20 shadow-[0_0_0_68px_rgba(214,201,168,0.045),0_0_0_136px_rgba(214,201,168,0.035),0_0_0_204px_rgba(214,201,168,0.025)]" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-44 -left-32 h-[440px] w-[440px] rounded-full bg-[radial-gradient(circle,#b5a98140,transparent_70%)]" />
      <div className="relative flex items-center gap-4"><span className="grid h-12 w-12 place-items-center rounded-full border border-[#e0d0aa]/50 font-seasons text-2xl text-[#e0d0aa]">A</span><div><span className="block font-seasons text-2xl leading-none">Aesthera Mère</span><span className="mt-1 block font-montserrat text-[9px] font-semibold uppercase tracking-[0.25em] text-[#d6c9a8]">Private workspace</span></div></div>
      <div className="relative max-w-xl pb-16"><div className="mb-8 h-px w-24 bg-[#d6c9a8]" /><p className="font-montserrat text-[10px] font-semibold uppercase tracking-[0.3em] text-[#d6c9a8]">Welcome back</p><h2 className="mt-5 font-seasons text-[clamp(3.6rem,5vw,6.5rem)] leading-[0.94] tracking-[-0.04em]">A more thoughtful way to work.</h2><p className="mt-7 max-w-sm font-montserrat text-sm leading-7 text-[#e2e5d9]/75">Your Aesthera Mère workspace, ready when you are.</p></div>
      <p className="relative font-montserrat text-[10px] tracking-[0.2em] text-[#e2e5d9]/50">AESTHERA MÈRE · ADMIN STUDIO</p>
    </section>
    <section className="relative flex min-h-dvh flex-col items-center justify-center px-5 py-12 sm:px-10 lg:px-14">
      <div className="mb-9 flex items-center gap-3 lg:hidden"><span className="grid h-11 w-11 place-items-center rounded-full bg-[#253a2c] font-seasons text-xl text-[#e0d0aa]">A</span><span className="font-seasons text-2xl">Aesthera Mère</span></div>
      <div className="w-full max-w-[480px] rounded-[30px] border border-white/90 bg-[#fffcf7]/85 p-7 shadow-[0_24px_80px_-35px_rgba(35,55,42,0.32)] backdrop-blur-xl sm:p-10">
        <div className="mb-8"><span className="inline-flex rounded-full border border-[#344b38]/15 bg-[#e9ede5] px-3 py-1.5 font-montserrat text-[9px] font-bold uppercase tracking-[0.18em] text-[#344b38]">Secure access</span><h1 className="mt-5 font-seasons text-[clamp(2.5rem,4vw,3.4rem)] leading-none">{title}</h1><p className="mt-3 font-montserrat text-xs leading-6 text-[#718074]">Enter your password to continue to your workspace.</p></div>
        {children}
      </div>
      <p className="mt-7 text-center font-montserrat text-[10px] text-[#67776b]">Aesthera Mère · Private staff access</p>
    </section>
  </main>;
}
