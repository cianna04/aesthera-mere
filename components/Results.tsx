
"use client";

import { useCallback, useState, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { ChevronLeftIcon, ChevronRightIcon } from "@/components/Icons";
import type { HomeResult } from "@/lib/public-content";
import photoGrade from "./ResultsPhotoGrade.module.css";

export default function Results({ results }: { results: HomeResult[] }) {
  const resultCount = results.length;
  const [position, setPosition] = useState(0);
  const [visible, setVisible] = useState(3);
  const [transitionEnabled, setTransitionEnabled] = useState(true);

  useEffect(() => {
    const update = () => {
      const nextVisible = window.innerWidth < 640 ? 1 : window.innerWidth < 1024 ? 2 : 3;
      setVisible(nextVisible);
      setTransitionEnabled(false);
      setPosition(0);
      window.requestAnimationFrame(() => setTransitionEnabled(true));
    };

    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  useEffect(() => {
    if (
      resultCount < 2 ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const interval = window.setInterval(() => {
      setPosition((current) =>
        current < resultCount ? current + 1 : current,
      );
    }, 5000);

    return () => window.clearInterval(interval);
  }, [resultCount]);

  const previous = useCallback(() => {
    if (position > 0) {
      setPosition((current) => current - 1);
      return;
    }

    setTransitionEnabled(false);
    setPosition(resultCount);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        setTransitionEnabled(true);
        setPosition(resultCount - 1);
      });
    });
  }, [position, resultCount]);

  const next = useCallback(
    () =>
      setPosition((current) =>
        current < resultCount ? current + 1 : current,
      ),
    [resultCount],
  );
  const carouselResults = [...results, ...results.slice(0, visible)];
  const currentResult = resultCount ? position % resultCount : 0;

  const finishSlide = () => {
    if (position !== resultCount) return;
    setTransitionEnabled(false);
    window.requestAnimationFrame(() => {
      setPosition(0);
      window.requestAnimationFrame(() => setTransitionEnabled(true));
    });
  };

  if (!resultCount) return null;

  return (
    <section
      id="results"
      className="bg-[#FFFCF3] px-5 py-10 md:px-10 lg:py-12"
    >
      <div className="mx-auto max-w-[1280px]">
        {/* Heading */}
        <div className="mb-11 text-center">
          <h2
            data-motion="title"
            data-motion-delay="0"
            className="text-[clamp(34px,5vw,56px)] leading-tight text-[#4C5534]"
            style={{ fontFamily: "The Seasons, Georgia, serif" }}
          >
            The Beauty of Real Results
          </h2>

          <p data-motion="text" data-motion-delay="100" className="mt-3 font-montserrat text-sm text-[#80755F]">
            Explore selected before-and-after results.
          </p>
        </div>

        {/* Carousel cards */}
        <div className="overflow-hidden">
          <div
            className="flex gap-5"
            onTransitionEnd={(event) => {
              if (event.target === event.currentTarget) finishSlide();
            }}
            style={{
              transform: `translate3d(calc(${position} * -1 * ((100% + 1.25rem) / ${visible})), 0, 0)`,
              transition: transitionEnabled
                ? "transform 680ms cubic-bezier(0.22, 0.7, 0.28, 1)"
                : "none",
            }}
          >
          {carouselResults.map((result, offset) => (
            <article
              key={`${result.id}-${offset}`}
              data-motion="card"
              data-motion-delay={String(120 + Math.min(offset, visible - 1) * 110)}
              className="min-w-0 shrink-0"
              style={{
                flexBasis: `calc((100% - ${(visible - 1) * 1.25}rem) / ${visible})`,
              }}
            >
              <div data-motion="image" className="overflow-hidden rounded-2xl border border-[#80755F]/50 p-[5px]">
                <div className="relative aspect-[15/8] overflow-hidden rounded-xl bg-white">
                  {result.kind === "combined" ? (
                    <Image
                      src={result.combined}
                      alt={`${result.title} before and after results`}
                      fill
                      quality={90}
                      sizes="(max-width: 639px) 100vw, (max-width: 1023px) 50vw, 33vw"
                      className={`object-contain ${photoGrade.photo}`}
                    />
                  ) : (
                    <div className="grid h-full grid-cols-2">
                      <div className="relative overflow-hidden border-r border-[#80755F]/25">
                        <Image src={result.before} alt={`Before ${result.title}`} fill quality={90} sizes="(max-width: 639px) 50vw, (max-width: 1023px) 25vw, 17vw" className={`object-cover ${photoGrade.photo}`} />
                      </div>
                      <div className="relative overflow-hidden">
                        <Image src={result.after} alt={`After ${result.title}`} fill quality={90} sizes="(max-width: 639px) 50vw, (max-width: 1023px) 25vw, 17vw" className={`object-cover ${photoGrade.photo}`} />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Labels */}
              <div className="mt-3 grid grid-cols-2 text-center">
                <span className="font-montserrat text-[10px] tracking-[0.15em] text-[#80755F]">
                  BEFORE
                </span>
                <span className="font-montserrat text-[10px] tracking-[0.15em] text-[#80755F]">
                  AFTER
                </span>
              </div>

              {/* Treatment name */}
              <h3
                className="mt-4 text-center text-[22px] text-[#4C5534]"
                style={{ fontFamily: "The Seasons, Georgia, serif" }}
              >
                {result.title}
              </h3>
            </article>
          ))}
          </div>
        </div>

        {/* Navigation */}
        {results.length > 1 && (
          <div className="mt-9 flex items-center justify-center gap-7">
            <button
              type="button"
              data-magnetic
              onClick={previous}
              aria-label="Previous results"
              className="flex h-11 w-11 items-center justify-center rounded-full border border-[#80755F]/60 text-[#4C5534] transition-colors duration-300 hover:border-[#4C5534] hover:bg-[#4C5534] hover:text-white"
            >
              <ChevronLeftIcon className="h-5 w-5" />
            </button>

            <span className="font-montserrat text-xs tracking-[0.15em] text-[#80755F]">
              {String(currentResult + 1).padStart(2, "0")} /{" "}
              {String(results.length).padStart(2, "0")}
            </span>

            <button
              type="button"
              data-magnetic
              onClick={next}
              aria-label="Next results"
              className="flex h-11 w-11 items-center justify-center rounded-full border border-[#80755F]/60 text-[#4C5534] transition-colors duration-300 hover:border-[#4C5534] hover:bg-[#4C5534] hover:text-white"
            >
              <ChevronRightIcon className="h-5 w-5" />
            </button>
          </div>
        )}

        {/* Footer */}
        <div className="mt-7 text-center">
          <Link
            href="/results"
            data-magnetic
            className="inline-flex items-center gap-3 border-b border-[#4C5534] pb-2 font-montserrat text-xs font-medium uppercase tracking-[0.12em] text-[#4C5534] transition hover:gap-5"
          >
            Explore More Results <ChevronRightIcon className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
