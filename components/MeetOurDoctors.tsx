
"use client";

import Image from "next/image";
import Link from "next/link";
import { ChevronRightIcon } from "@/components/Icons";
import type { HomeDoctor } from "@/data/doctor-page";

export default function MeetOurDoctors({ doctors }: { doctors: HomeDoctor[] }) {
  return (
    <section
      id="our-doctors"
      className="relative -mt-[2px] bg-[#FFFCF3] py-10 md:py-12"
    >
      <div className="mx-auto max-w-[1280px] px-6 md:px-10">

        {/* Section heading */}
        <div className="mb-9 text-center">
          <div data-motion="text" className="mb-4 flex items-center justify-center gap-4">
            <span data-motion="rule" className="h-px w-8 bg-[#80755F]/50" />

            <span className="font-montserrat text-[10px] font-medium uppercase tracking-[0.22em] text-[#80755F]">
              The Experts Behind Aesthera Mère
            </span>

            <span data-motion="rule" className="h-px w-8 bg-[#80755F]/50" />
          </div>

          <h2
            data-motion="title"
            data-motion-delay="80"
            className="text-[38px] leading-tight text-[#4C5534] md:text-[52px]"
            style={{
              fontFamily: "'The Seasons', Georgia, serif",
            }}
          >
            Meet Our Doctors
          </h2>

          <p data-motion="text" data-motion-delay="160" className="mx-auto mt-3 max-w-[480px] font-montserrat text-[13px] leading-relaxed text-[#80755F]">
            Expertise, care, and a personalized approach to beauty.
          </p>
        </div>

        {/* Doctor cards */}
        <div className="flex flex-wrap justify-center gap-5 lg:gap-6">
          {doctors.map((doctor) => (
            <article
              key={doctor.id}
              data-motion="card"
              data-motion-delay={String(120 + doctors.indexOf(doctor) * 110)}
              className="doctor-card group flex w-full flex-col overflow-hidden rounded-[20px] border border-[#4C5534]/10 bg-[#4C5534] shadow-[0_8px_28px_rgba(76,85,52,0.09)] transition-shadow duration-500 hover:shadow-[0_18px_40px_rgba(76,85,52,0.17)] md:w-[calc((100%-2.5rem)/3)] lg:w-[calc((100%-3rem)/3)]"
            >
              {/* Doctor image */}
              <div data-motion="image" className="relative aspect-[4/3.8] overflow-hidden bg-[#FFFCF3]">
                {doctor.image ? (
                  <Image
                    src={doctor.image}
                    alt={`Portrait of ${doctor.name}`}
                    fill
                    quality={90}
                    sizes="(max-width: 767px) 100vw, 33vw"
                    className={doctor.id === "dr-ian"
                      ? "object-cover object-[50%_40%]"
                      : "object-cover object-top"}
                  />
                ) : (
                  <div role="img" aria-label={`Portrait of ${doctor.name} coming soon`} className="flex h-full items-center justify-center bg-gradient-to-br from-[#FFFCF3] to-[#80755F]/20 font-seasons text-6xl text-[#4C5534]/35">DI</div>
                )}
              </div>

              {/* Doctor information */}
              <div className="flex flex-1 flex-col items-center px-5 pb-6 pt-5 text-center lg:px-6">

                {/* Name */}
                <h3
                  className="text-[27px] leading-tight text-[#FFFCF3] lg:text-[30px]"
                  style={{
                    fontFamily: "'Bodoni FLF', Georgia, serif",
                  }}
                >
                  {doctor.name}
                </h3>

                {/* Specialty */}
                {doctor.specialty && <p className="mt-2 font-montserrat text-[11px] font-medium uppercase tracking-[0.12em] text-[#FFFCF3]/85">{doctor.specialty}</p>}

                {/* Divider */}
                <span className="my-4 h-px w-10 bg-[#FFFCF3]/40" />

                {/* Expertise */}
                {doctor.credentials && (
                  <p className="max-w-[300px] font-montserrat text-[12px] leading-[1.8] text-[#FFFCF3]/90">
                    {doctor.credentials}
                  </p>
                )}

                {/* View Profile */}
                <div className="mt-auto w-full pt-6">
                  <Link
                    href={`/doctors#${doctor.id}`}
                    scroll={false}
                    data-magnetic
                    onClick={(event) => {
                      if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
                        window.sessionStorage.setItem("aesthera-doctor-profile-scroll", doctor.id);
                      }
                    }}
                    className="group/btn flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-[#FFFCF3] px-4 py-3 font-montserrat text-[12px] font-medium text-[#4C5534] transition-all duration-300 hover:bg-white hover:shadow-[0_4px_14px_rgba(0,0,0,0.10)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFFCF3]"
                  >
                    View Profile

                    <ChevronRightIcon className="h-4 w-4 transition-transform duration-300 ease-[cubic-bezier(0.19,0.9,0.24,1)] group-hover/btn:translate-x-1" />
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>

        {/* View all doctors */}
        <div className="mt-9 text-center">
          <Link
            href="/doctors"
            data-magnetic
            className="inline-flex min-h-11 items-center gap-3 border-b border-[#4C5534] pb-1 font-montserrat text-[12px] font-medium tracking-[0.08em] text-[#4C5534] transition-all duration-300 hover:gap-5"
          >
            View All Doctors
            <ChevronRightIcon className="h-4 w-4" />
          </Link>
        </div>

      </div>
    </section>
  );
}
