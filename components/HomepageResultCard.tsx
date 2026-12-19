import Image from "next/image";
import type { HomeResult } from "@/lib/home-results";
import photoGrade from "./ResultsPhotoGrade.module.css";

export default function HomepageResultCard({ result, unoptimized = false }: { result: HomeResult; unoptimized?: boolean }) {
  return <>
    <div className="overflow-hidden rounded-2xl border border-[#80755F]/50 p-[5px]">
      <div className="relative aspect-[15/8] overflow-hidden rounded-xl bg-white">
        {result.kind === "combined" ? <Image src={result.combined} alt={`${result.title} before and after results`} fill quality={90} unoptimized={unoptimized}
          sizes="(max-width: 639px) 100vw, (max-width: 1023px) 50vw, 33vw" className={`object-contain ${photoGrade.photo}`} /> :
          <div className="grid h-full grid-cols-2">
            <div className="relative overflow-hidden border-r border-[#80755F]/25"><Image src={result.before} alt={`Before ${result.title}`} fill quality={90} unoptimized={unoptimized}
              sizes="(max-width: 639px) 100vw, (max-width: 1023px) 50vw, 33vw" className={`object-cover ${photoGrade.photo}`} /></div>
            <div className="relative overflow-hidden"><Image src={result.after} alt={`After ${result.title}`} fill quality={90} unoptimized={unoptimized}
              sizes="(max-width: 639px) 100vw, (max-width: 1023px) 50vw, 33vw" className={`object-cover ${photoGrade.photo}`} /></div>
          </div>}
      </div>
    </div>
    <div className="mt-3 grid grid-cols-2 text-center font-montserrat text-[10px] tracking-[0.15em] text-[#80755F]"><span>BEFORE</span><span>AFTER</span></div>
    <h3 className="mt-4 text-center font-seasons text-[22px] text-[#4C5534]">{result.title}</h3>
  </>;
}
