import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRightIcon } from "@/components/Icons";
import type { ContentEntry } from "@/types/content";

export type AboutPageContentProps = {
  entries: ContentEntry[];
  phoneHref: string;
  renderText?: (id: string, key: "title" | "body", children?: ReactNode) => ReactNode;
  onEditAsset?: (id: string) => void;
};

function AboutAction({ href, label, onEdit, className, children, ...props }: {
  href: string; label: string; onEdit?: () => void; className: string; children: ReactNode; "data-magnetic"?: boolean;
}) {
  return onEdit
    ? <button type="button" className={className} onClick={onEdit} aria-label={`Edit ${label} button`}>{children}</button>
    : <Link href={href} className={className} {...props}>{children}</Link>;
}

/** Shared by the public page and the visual editor so their designs stay in sync. */
export default function AboutPageContent({ entries, phoneHref, renderText, onEditAsset }: AboutPageContentProps) {
  const getEntry = (id: string) => {
    const entry = entries.find((item) => item.id === id && item.status === "published");
    if (!entry) throw new Error(`Published website content is missing: ${id}`);
    return entry;
  };
  const story = getEntry("about-story");
  const content = (id: string) => getEntry(id);
  const facilityImages = [1, 2, 3].map((number) => {
    const entry = content(`about-image-${number}`);
    return { src: entry.body, alt: entry.title };
  });
  const values = [1, 2, 3, 4, 5].map((number) => {
    const entry = content(`about-value-${number}`);
    return { number: String(number).padStart(2, "0"), title: entry.title, description: entry.body };
  });
  const destination = (id: string) => {
    const body = content(id).body;
    return id === "about-verification" && body === "clinic-phone" ? phoneHref : body;
  };
  const storyParagraphs = story.body.split(/\n\s*\n/).filter(Boolean);
  const text = (id: string, key: "title" | "body", children?: ReactNode) => renderText ? renderText(id, key, children) : children ?? getEntry(id)[key];
  return (
    <>
      <div className="overflow-hidden bg-[#FFFCF3] text-[#4C5534]">
        <section className="relative border-b border-[#80755F]/15">
          <div className="mx-auto grid max-w-[1280px] items-end gap-10 px-6 pb-12 pt-14 md:px-10 md:pb-16 md:pt-20 lg:grid-cols-[1.1fr_0.9fr]">
            <div>
              <h1 className="max-w-[760px] font-seasons text-[clamp(3.8rem,8vw,7.2rem)] leading-[0.94] tracking-[-0.045em]">
                {text("about-hero", "title")}
                <span className="block pb-[0.08em] italic text-[#7A8560]">{text("about-hero", "body")}</span>
              </h1>
            </div>
            <div data-motion="text" data-motion-delay="140" className="border-l border-[#B59A67]/60 pb-1 pl-6 md:pl-8">
              <p className="font-montserrat max-w-[480px] text-sm leading-7 text-[#6F7568] md:text-[15px] md:leading-8">
                {text("about-intro", "body")}
              </p>
            </div>
          </div>
        </section>

        <section className="bg-[#4C5534] px-6 py-16 text-[#FFFCF3] md:px-10 md:py-24" aria-labelledby="story-title">
          <div className="mx-auto grid max-w-[1280px] gap-12 lg:grid-cols-[0.78fr_1.22fr] lg:gap-20">
            <div>
              <p className="font-montserrat text-[10px] font-semibold uppercase tracking-[0.22em] text-[#FFFCF3]/65">
                {text("about-story-label", "body")}
              </p>
              <h2 id="story-title" className="mt-4 font-seasons text-[clamp(3rem,6vw,5.3rem)] leading-[0.94]">
                {text("about-story", "title")}
              </h2>
            </div>
            <div className="grid gap-8 md:grid-cols-2 md:gap-10">
              <div className="space-y-5 font-montserrat text-[14px] leading-8 text-[#FFFCF3]/75">
                {text("about-story", "body", <>{storyParagraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}</>)}
              </div>
              <div data-motion="card" data-motion-delay="120" className="rounded-[24px] border border-[#80755F]/15 bg-[#F4F1E8] p-7 text-[#4C5534]">
                <p className="font-montserrat text-[10px] font-semibold uppercase tracking-[0.18em] text-[#80755F]">
                  {text("about-founded", "title")}
                </p>
                <p className="mt-2 font-seasons text-4xl">{text("about-founded", "body")}</p>
                <div data-motion="rule" data-motion-delay="220" className="my-5 h-px bg-[#80755F]/15" />
                <p className="font-montserrat text-[10px] font-semibold uppercase tracking-[0.18em] text-[#80755F]">
                  {text("about-company", "title")}
                </p>
                <p className="mt-2 font-montserrat text-sm font-semibold leading-6">
                  {text("about-company", "body")}
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="bg-[#EDEFE6] px-6 py-16 md:px-10 md:py-24" aria-labelledby="philosophy-title">
          <div className="mx-auto max-w-[1280px]">
            <div className="grid gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:items-start">
              <div>
                <p className="font-montserrat text-[10px] font-semibold uppercase tracking-[0.22em] text-[#80755F]">
                  {text("about-philosophy-label", "body")}
                </p>
                <h2 id="philosophy-title" className="mt-4 max-w-[560px] font-seasons text-[clamp(3rem,5.5vw,5.2rem)] leading-[0.95]">
                  {text("about-philosophy", "title")}
                  <span className="block italic text-[#7A8560]">{text("about-philosophy", "body")}</span>
                </h2>
              </div>
              <blockquote data-motion="text" data-motion-delay="120" className="border-l border-[#B59A67] pl-7 font-seasons text-[26px] leading-[1.25] text-[#4C5534] md:pl-10 md:text-[34px]">
                {text("about-quote", "body")}
              </blockquote>
            </div>

            <div className="mt-14 grid gap-px overflow-hidden rounded-[24px] border border-[#4C5534]/10 bg-[#4C5534]/10 md:grid-cols-2 xl:grid-cols-5">
              {values.map((value, index) => (
                <article key={value.number} data-motion="card" data-motion-delay={String(index * 80)} className="min-h-[220px] bg-[#FFFCF3] p-7">
                  <p className="font-montserrat text-[10px] font-semibold tracking-[0.2em] text-[#B59A67]">
                    {value.number}
                  </p>
                  <h3 className="mt-6 font-seasons text-[25px] leading-tight">
                    {text(`about-value-${index + 1}`, "title")}
                  </h3>
                  <p className="mt-4 font-montserrat text-[12px] leading-6 text-[#777568]">
                    {text(`about-value-${index + 1}`, "body")}
                  </p>
                </article>
              ))}
            </div>

            <div className="mt-12 grid gap-8 border-t border-[#4C5534]/15 pt-10 md:grid-cols-2">
              <div>
                <p className="font-montserrat text-[10px] font-semibold uppercase tracking-[0.18em] text-[#80755F]">
                  {text("about-mission", "title")}
                </p>
                <p className="mt-3 font-seasons text-[25px] leading-[1.35] md:text-[29px]">
                  {text("about-mission", "body")}
                </p>
              </div>
              <div>
                <p className="font-montserrat text-[10px] font-semibold uppercase tracking-[0.18em] text-[#80755F]">
                  {text("about-vision", "title")}
                </p>
                <p className="mt-3 font-seasons text-[25px] leading-[1.35] md:text-[29px]">
                  {text("about-vision", "body")}
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="px-6 py-16 md:px-10 md:py-24" aria-labelledby="facility-title">
          <div className="mx-auto max-w-[1280px]">
            <div className="mb-9 flex items-end justify-between gap-6">
              <div>
                <p className="font-montserrat text-[10px] font-semibold uppercase tracking-[0.22em] text-[#B59A67]">
                  {text("about-facility", "title")}
                </p>
                <h2 id="facility-title" className="mt-4 font-seasons text-[clamp(3rem,5vw,5rem)] leading-none">
                  {text("about-facility", "body")}
                </h2>
              </div>
              <AboutAction href={destination("about-visit")} label={getEntry("about-visit").title} onEdit={onEditAsset ? () => onEditAsset("about-visit") : undefined}
                data-magnetic
                className="group hidden min-h-11 items-center gap-2 rounded-full border border-[#4C5534]/30 px-5 font-montserrat text-[11px] font-semibold transition-colors hover:bg-[#4C5534] hover:text-white sm:inline-flex"
              >
                {getEntry("about-visit").title} <ChevronRightIcon className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
              </AboutAction>
            </div>
            <div className="grid gap-4 md:grid-cols-12 md:grid-rows-2">
              {facilityImages.map((image, index) => (
                <figure
                  key={index}
                  data-motion="image"
                  data-motion-delay={String(index * 110)}
                  className={`group relative overflow-hidden rounded-[20px] bg-[#E6E1D5] ${
                    index === 0
                      ? "aspect-[4/3] md:col-span-7 md:row-span-2 md:aspect-auto"
                      : "aspect-[16/10] md:col-span-5"
                  }`}
                >
                  <Image
                    src={image.src}
                    alt={image.alt}
                    fill
                    sizes={index === 0 ? "(max-width: 768px) 100vw, 58vw" : "(max-width: 768px) 100vw, 42vw"}
                    className="object-cover transition-transform duration-[1100ms] ease-[cubic-bezier(0.19,0.9,0.24,1)] group-hover:scale-[1.04]"
                  />
                  {onEditAsset && <button type="button" onClick={() => onEditAsset(`about-image-${index + 1}`)} aria-label={`Edit clinic photo ${index + 1}`} className="absolute inset-0 flex items-end justify-center bg-black/0 p-5 transition-colors hover:bg-black/15 focus-visible:outline-4 focus-visible:outline-offset-[-4px] focus-visible:outline-[#B59A67]">
                    <span className="rounded-full bg-[#FFFCF3] px-4 py-2 font-montserrat text-xs font-semibold text-[#4C5534] shadow">Edit photo</span>
                  </button>}
                </figure>
              ))}
            </div>
          </div>
        </section>

        <section className="px-6 py-16 md:px-10 md:py-24" aria-labelledby="credentials-title">
          <div className="mx-auto max-w-[1280px]">
            <div className="grid gap-8 md:grid-cols-2">
              <article className="rounded-[24px] border border-[#80755F]/15 p-7 md:p-9">
                <p className="font-montserrat text-[10px] font-semibold uppercase tracking-[0.18em] text-[#B59A67]">
                  {text("about-credentials-label", "body")}
                </p>
                <h2 id="credentials-title" className="mt-3 font-seasons text-[34px] leading-tight md:text-[42px]">
                  {text("about-credentials", "title")}
                </h2>
                <p className="mt-5 font-montserrat text-[13px] leading-7 text-[#777568]">
                  {text("about-credentials", "body")}
                </p>
                <AboutAction href={destination("about-verification")} label={getEntry("about-verification").title} onEdit={onEditAsset ? () => onEditAsset("about-verification") : undefined} className="mt-6 inline-flex min-h-11 items-center gap-2 font-montserrat text-[12px] font-semibold underline underline-offset-4">
                  {getEntry("about-verification").title} <ChevronRightIcon className="h-4 w-4" />
                </AboutAction>
              </article>
              <article className="rounded-[24px] border border-[#80755F]/15 p-7 md:p-9">
                <p className="font-montserrat text-[10px] font-semibold uppercase tracking-[0.18em] text-[#B59A67]">
                  {text("about-partners-label", "body")}
                </p>
                <h2 className="mt-3 font-seasons text-[34px] leading-tight md:text-[42px]">
                  {text("about-partners", "title")}
                </h2>
                <p className="mt-5 font-montserrat text-[13px] leading-7 text-[#777568]">
                  {text("about-partners", "body")}
                </p>
                <AboutAction href={destination("about-coverage")} label={getEntry("about-coverage").title} onEdit={onEditAsset ? () => onEditAsset("about-coverage") : undefined} className="mt-6 inline-flex min-h-11 items-center gap-2 font-montserrat text-[12px] font-semibold underline underline-offset-4">
                  {getEntry("about-coverage").title} <ChevronRightIcon className="h-4 w-4" />
                </AboutAction>
              </article>
            </div>
          </div>
        </section>

      </div>
    </>
  );
}
