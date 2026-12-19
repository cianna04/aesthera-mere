"use client";

import { useState, useEffect, useCallback, useRef, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import BookingTrigger from "@/components/BookingTrigger";
import { CalendarIcon, ChevronRightIcon } from "@/components/Icons";
import { inferPromotionPriceMode, promotionPriceSummary } from "@/lib/promotion-form";
import type { PromoCard } from "@/types/promo";
import type { MenuCategory } from "./holidayMenu";
import TreatmentPackages from "./TreatmentPackages";

// ---------------------------------------------------------------------------
// Category filter config
// ---------------------------------------------------------------------------
const CATEGORIES = [
  { id: "all", label: "All Promos & Deals" },
  { id: "facials", label: "Facials & Skin" },
  { id: "laser", label: "Laser Treatments" },
  { id: "injectables", label: "Injectables" },
  { id: "contour", label: "Lifting & Contouring" },
  { id: "wellness", label: "Wellness" },
];

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------
interface PromosListProps {
  promos: PromoCard[];
  packages: MenuCategory[];
}

const pesoFormatter = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

function formatPrice(value: number): string {
  return pesoFormatter.format(value);
}

function getPromoPriceLabel(card: PromoCard): string | undefined {
  if (card.promoPriceLabel) return card.promoPriceLabel;
  if (typeof card.promoPrice === "number") return formatPrice(card.promoPrice);
  return undefined;
}

function getRegularPriceLabel(card: PromoCard): string | undefined {
  if (card.regularPriceLabel) return card.regularPriceLabel;
  if (typeof card.regularPrice === "number") return formatPrice(card.regularPrice);
  return undefined;
}

function CampaignBadge({ label }: { label: string }) {
  if (label !== "BEReady Holiday Deal") return label;

  return (
    <>
      <span className="font-extrabold tracking-[0.14em]">BER</span>
      <span className="font-semibold">eady Holiday Deal</span>
    </>
  );
}



// ---------------------------------------------------------------------------
// Promo Detail Modal
// ---------------------------------------------------------------------------
export function PromoModal({
  card,
  onClose,
  embedded = false,
}: {
  card: PromoCard;
  onClose: () => void;
  embedded?: boolean;
}) {
  const panelRef = useRef<HTMLElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const inclusionsRef = useRef<HTMLElement>(null);
  const [showDetailsHint, setShowDetailsHint] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [closing, setClosing] = useState(false);
  const [failedImage, setFailedImage] = useState<string | null>(null);
  const portalRoot = useSyncExternalStore<HTMLElement | null>(
    () => () => {},
    () => document.body,
    () => null
  );

  const requestClose = useCallback(() => {
    if (closeTimer.current) return;
    setClosing(true);
    closeTimer.current = setTimeout(onClose, window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 180);
  }, [onClose]);

  useEffect(() => {
    const content = contentRef.current;
    const inclusions = inclusionsRef.current;
    if (!content || !inclusions) return;

    function updateHint() {
      const viewport = content!.getBoundingClientRect();
      const heading = inclusions!.getBoundingClientRect();
      setShowDetailsHint(heading.top >= viewport.bottom - 36);
    }

    const observer = new ResizeObserver(updateHint);
    observer.observe(content);
    observer.observe(inclusions);
    content.addEventListener("scroll", updateHint, { passive: true });
    updateHint();
    return () => {
      observer.disconnect();
      content.removeEventListener("scroll", updateHint);
    };
  }, [card.id, portalRoot]);

  function viewMoreDetails() {
    const content = contentRef.current;
    const inclusions = inclusionsRef.current;
    if (!content || !inclusions) return;
    content.scrollTo({
      top: content.scrollTop + inclusions.getBoundingClientRect().top - content.getBoundingClientRect().top - 12,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
    inclusions.focus({ preventScroll: true });
  }

  useEffect(() => {
    if (embedded || !portalRoot) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    panelRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
    document.body.style.overflow = "hidden";
    function handleKey(event: KeyboardEvent) {
      // Booking owns keyboard input while its dialog is above this one.
      const dialogs = document.querySelectorAll('[role="dialog"]');
      if (dialogs[dialogs.length - 1] !== panelRef.current) return;
      if (event.key === "Escape") {
        event.preventDefault();
        requestClose();
      }
      if (event.key !== "Tab") return;
      const items = Array.from(panelRef.current?.querySelectorAll<HTMLElement>(
        'button, a[href], summary, input, select, textarea, [tabindex="0"]'
      ) ?? []).filter(item => item.getClientRects().length && !item.hasAttribute("disabled"));
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }
    document.addEventListener("keydown", handleKey);
    return () => {
      if (closeTimer.current) clearTimeout(closeTimer.current);
      closeTimer.current = null;
      document.removeEventListener("keydown", handleKey);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [requestClose, portalRoot, embedded]);

  const promoLabel = getPromoPriceLabel(card);
  const regularLabel = getRegularPriceLabel(card);
  const fixedPrices = promotionPriceSummary(card).savings > 0 && typeof card.promoPrice === "number" &&
    typeof card.regularPrice === "number" &&
    Number.isFinite(card.promoPrice) && Number.isFinite(card.regularPrice) &&
    card.promoPrice >= 0 && card.regularPrice > card.promoPrice &&
    !/from|starting|up to|[–—]|\d\s*-\s*\d/i.test(`${promoLabel ?? ""} ${regularLabel ?? ""}`);
  const startingPrice = /^(from|starting (?:from|at))\s+/i.test(promoLabel ?? "");
  const priceText = promoLabel?.replace(/^(from|starting (?:from|at))\s+/i, "") ?? "Price upon inquiry";
  const declaredSavings = card.savings?.match(/^save\s+₱([\d,]+(?:\.\d+)?)\b/i);
  const savingsAmount = fixedPrices
    ? card.regularPrice! - card.promoPrice!
    : declaredSavings ? Number(declaredSavings[1].replaceAll(",", "")) : null;
  const discount = fixedPrices
    ? `${Math.round((1 - card.promoPrice! / card.regularPrice!) * 100)}% OFF`
    : card.discountLabel;
  const complimentary = card.complimentaryServices?.length ? card.complimentaryServices : card.inclusions
    .filter(item => /\b(free|complimentary)\b/i.test(item))
    .map(name => ({ name: name.replace(/^\+\s*/, ""), regularValue: undefined }));
  const inclusions = card.inclusions.filter(item => !/\b(free|complimentary)\b/i.test(item));
  const bonusIsFree = /\b(free|complimentary)\b/i.test(card.bonusText ?? "");
  const validity = card.validity ?? (card.validUntil ? `Until ${card.validUntil}` : undefined);

  if (!embedded && !portalRoot) return null;

  const content = (
    <div
      className={embedded ? "w-full" : `promo-campaign-overlay fixed inset-0 z-50 grid place-items-center bg-[#4C5534]/60 p-3 backdrop-blur-sm sm:p-5 ${closing ? "promo-campaign-closing" : ""}`}
      onClick={embedded ? undefined : requestClose}
    >
      <section
        ref={panelRef}
        role={embedded ? undefined : "dialog"}
        aria-modal={embedded ? undefined : true}
        aria-labelledby={embedded ? "promo-preview-detail-title" : "promo-detail-title"}
        className={embedded ? "promo-campaign-panel relative flex w-full overflow-hidden rounded-2xl border border-[#B39552]/30 bg-[#F6F3ED] text-[#4C5534]" : "promo-campaign-panel relative flex h-[min(680px,90dvh)] w-full max-w-[920px] overflow-hidden rounded-[24px] border border-[#B39552]/30 bg-[#F6F3ED] text-[#4C5534] shadow-2xl"}
        onClick={event => event.stopPropagation()}
      >
        {!embedded && <button type="button" aria-label="Close promo details" onClick={requestClose}
          className="absolute right-3 top-3 z-10 grid size-11 place-items-center rounded-full border border-[#B39552]/35 bg-[#F6F3ED] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4F6442]">
          <svg viewBox="0 0 24 24" fill="none" className="size-4" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
        </button>}

        <div className={embedded ? "flex min-h-0 w-full flex-col" : "flex min-h-0 w-full flex-col md:grid md:grid-cols-[45%_55%]"}>
          <div className={embedded ? "relative h-48 shrink-0 overflow-hidden bg-[#4F6442]/10" : "relative h-36 shrink-0 overflow-hidden bg-[#4F6442]/10 sm:h-44 md:h-full"}>
            {card.image && failedImage !== card.image ? (
              <Image src={card.image} alt={card.title} fill sizes="(max-width: 767px) 95vw, 415px"
                className="object-cover" unoptimized={embedded || card.image.startsWith("data:")} onError={() => setFailedImage(card.image)} />
            ) : (
              <div className="flex h-full items-center justify-center px-8 text-center font-seasons text-3xl">{card.title}</div>
            )}
          </div>

          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <div ref={contentRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-10 pt-5 sm:px-7">
              <header className="md:pr-10">
                {card.badge && <p className="font-montserrat text-[9px] font-semibold uppercase tracking-[0.16em] text-[#4F6442]"><CampaignBadge label={card.badge} /></p>}
                <p className="mt-3 font-montserrat text-[9px] uppercase tracking-[0.14em]">{card.categoryLabel}</p>
                <h2 id={embedded ? "promo-preview-detail-title" : "promo-detail-title"} className="mt-1 font-seasons text-[clamp(1.9rem,4vw,2.7rem)] leading-none">{card.title}</h2>
                {card.subtitle && <p className="mt-2 font-montserrat text-xs leading-5">{card.subtitle}</p>}
              </header>
              {card.description && <p className="mt-3 whitespace-pre-line font-montserrat text-xs leading-6">{card.description}</p>}
              {!!card.recommendedFor?.length && <section className="mt-3 font-montserrat text-xs leading-6"><h3 className="font-semibold">Recommended for</h3><ul className="list-disc pl-4">{card.recommendedFor.map((item, index) => <li key={index}>{item}</li>)}</ul></section>}
              {card.bonusText && !bonusIsFree && <p className="mt-3 font-montserrat text-xs leading-6">{card.bonusText}</p>}

              <section aria-label="Promotion pricing" className="promo-campaign-pricing mt-4 rounded-2xl bg-[#4C5534] px-4 py-3 text-white">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-montserrat text-[9px] font-medium uppercase tracking-[0.12em]">{inferPromotionPriceMode(card) === "starting" ? "Starting from" : inferPromotionPriceMode(card) === "range" ? "Price range" : "Promotional price"}</p>
                  {discount && <span className="ml-auto shrink-0 rounded-full bg-[#F6F3ED] px-2.5 py-1 font-montserrat text-[9px] font-semibold text-[#4C5534]">{discount}</span>}
                </div>
                {regularLabel && (
                  <p className="mt-1.5 flex flex-wrap items-baseline gap-1.5">
                    <span className="font-montserrat text-[10px] text-white/80">Regular price</span>
                    <s className="font-montserrat text-sm font-medium text-white/80 decoration-1">{regularLabel}</s>
                  </p>
                )}
                <p className="mt-1 font-serif text-[clamp(2.2rem,5vw,3.6rem)] leading-tight [overflow-wrap:anywhere]">{priceText}</p>
                {savingsAmount !== null && savingsAmount > 0 && (
                  <div className="mt-2 border-t border-[#B39552]/70 pt-2">
                    <p className="flex items-start gap-2 text-[#F6F3ED]">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" className="mt-1 size-4 shrink-0 text-[#B39552]" aria-hidden="true">
                        <path d="M3 4h7l10 10-7 7L3 11V4Z" strokeLinejoin="round" />
                        <circle cx="7.5" cy="8.5" r="1" />
                      </svg>
                      <span className="font-serif text-[clamp(1.15rem,2.3vw,1.4rem)] leading-snug">Save {formatPrice(savingsAmount)} on this offer</span>
                    </p>
                    {!startingPrice && /per bottle/i.test(promoLabel ?? "") && <p className="mt-1 font-montserrat text-[9px] leading-4 text-white/75">Savings per bottle.</p>}
                  </div>
                )}
              </section>

              {(complimentary.length > 0 || bonusIsFree) && (
                <section className="mt-4 rounded-xl border border-[#B39552] bg-white p-4">
                  <h3 className="flex items-center gap-2 font-seasons text-xl">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" className="size-4" aria-hidden="true"><path d="M4 10h16v10H4zM3 6h18v4H3zM12 6v14" /><path d="M12 6H8.5A2.5 2.5 0 1 1 11 3.5L12 6Zm0 0h3.5A2.5 2.5 0 1 0 13 3.5L12 6Z" /></svg>
                    Complimentary Perks
                  </h3>
                  <ul className="mt-2 space-y-2">
                    {(complimentary.length ? complimentary : [{name: card.bonusText!, regularValue: undefined}]).map((item, index) => (
                      <li key={index} className="flex items-start justify-between gap-3 font-montserrat text-[11px] leading-5">
                        <span>{item.name}{item.regularValue && <s className="ml-2 opacity-70">{item.regularValue}</s>}</span>
                        <strong className="shrink-0 text-[#4F6442]">FREE</strong>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {(inclusions.length > 0 || card.sessions) && (
                <section ref={inclusionsRef} tabIndex={-1} aria-label="What's included" className="mt-4 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#4F6442]">
                  <h3 className="font-seasons text-xl">What&apos;s Included</h3>
                  <ul className="mt-2 space-y-2 font-montserrat text-[11px] leading-5">
                    {inclusions.map((item, index) => <li key={index} className="flex gap-2"><span aria-hidden="true">✓</span><span>{item}</span></li>)}
                    {card.sessions && <li className="flex gap-2"><span aria-hidden="true">✓</span><span>{card.sessions}</span></li>}
                  </ul>
                </section>
              )}

              {validity && <p className="mt-4 flex items-start gap-2 border-t border-[#B39552]/40 pt-3 font-montserrat text-[10px] leading-5"><CalendarIcon className="mt-0.5 size-4 shrink-0" />{validity}</p>}
              {!!card.terms?.length && (
                <details className="promo-campaign-terms mt-3 font-montserrat text-[11px] leading-5">
                  <summary className="cursor-pointer rounded-sm py-2 font-semibold focus-visible:outline-2 focus-visible:outline-[#4F6442]">Terms and conditions</summary>
                  <ol className="list-decimal space-y-2 pb-2 pl-4">{card.terms.map((term, index) => <li key={index}>{term}</li>)}</ol>
                </details>
              )}
            </div>
            <footer className="relative shrink-0 border-t border-[#B39552]/30 bg-[#F6F3ED] px-5 py-4 sm:px-7">
              {!embedded && showDetailsHint && (
                <button type="button" onClick={viewMoreDetails}
                  className="absolute inset-x-0 bottom-full flex min-h-9 flex-col items-center justify-center gap-0.5 bg-[#F6F3ED] font-montserrat text-[9px] font-medium text-[#4F6442] hover:text-[#4C5534] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#4F6442]">
                  <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-full h-12 bg-gradient-to-b from-[#F6F3ED]/0 via-[#F6F3ED]/80 to-[#F6F3ED]" />
                  View more details
                  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.2" className="promo-details-chevron size-3" aria-hidden="true">
                    <path d="m5 5 3 3 3-3M5 9l3 3 3-3" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              )}
              {embedded ? <button type="button" disabled className="min-h-12 w-full rounded-full bg-[#4C5534] px-5 font-montserrat text-xs font-semibold text-white">Avail This Promo</button> : <BookingTrigger initialTreatment={card.title}
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#4C5534] px-5 font-montserrat text-xs font-semibold text-white transition duration-200 hover:-translate-y-0.5 hover:bg-[#4F6442] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4F6442] motion-reduce:transform-none motion-reduce:transition-none">
                Avail This Promo <ChevronRightIcon className="size-4" />
              </BookingTrigger>}
            </footer>
          </div>
        </div>
      </section>
    </div>
  );
  return embedded ? content : createPortal(content, portalRoot!);
}

// ---------------------------------------------------------------------------
// Promo card — prominent discount and pricing, no hover-dependent content
// ---------------------------------------------------------------------------
export function PromoCardItem({
  card,
  index,
  onClick,
}: {
  card: PromoCard;
  index: number;
  onClick: () => void;
}) {
  const calculated = promotionPriceSummary(card);
  const discountLabel = calculated.savings ? `${calculated.discount}% OFF` : card.discountLabel;

  return (
    <button
      type="button"
      data-motion="card"
      data-motion-delay={String((index % 3) * 90)}
      onClick={onClick}
      aria-label={`View ${card.title} details`}
      className="group flex w-full flex-col overflow-hidden rounded-[20px] border border-[#80755F]/20 bg-white text-left shadow-[0_8px_24px_-20px_rgba(30,58,42,0.28)] transition-[transform,box-shadow,border-color] duration-300 ease-[cubic-bezier(0.22,0.7,0.28,1)] hover:-translate-y-0.5 hover:border-[#B39552]/40 hover:shadow-[0_20px_44px_-20px_rgba(30,58,42,0.25)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4C5534] focus-visible:ring-offset-2 motion-reduce:hover:translate-y-0"
    >
      <div className="relative aspect-[4/5] w-full overflow-hidden bg-[#E7E1D7]">
        {card.image ? <Image
          src={card.image}
          alt={card.title}
          fill
          unoptimized={card.image.startsWith("data:")}
          quality={85}
          sizes="(max-width: 767px) 100vw, (max-width: 1023px) 50vw, 33vw"
          className="object-cover object-center transition-transform duration-500 ease-[cubic-bezier(0.19,0.9,0.24,1)] group-hover:scale-[1.035] motion-reduce:group-hover:scale-100"
        /> : <div className="flex h-full items-center justify-center p-8 font-seasons text-2xl text-[#80755F]">Your promotion image</div>}
        <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
        {card.badge && <span className="absolute left-4 top-4 rounded-full bg-[#4C5534] px-3 py-1.5 font-montserrat text-[10px] tracking-[0.06em] text-white">
          <CampaignBadge label={card.badge} />
        </span>}
        {discountLabel && (
          <span className="absolute right-4 top-4 rounded-full bg-[#F4E9D7] px-3 py-1.5 font-montserrat text-[10px] font-bold tracking-[0.06em] text-[#4C5534]">
            {discountLabel}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-5">
        <p className="font-montserrat text-[10px] font-semibold uppercase tracking-[0.14em] text-[#80755F]">
          {card.categoryLabel}
        </p>
        <h3 className="font-seasons mt-1.5 text-xl leading-snug text-[#4C5534]">
          {card.title}
        </h3>

        <div className="mt-auto pt-5">
          <p className="font-montserrat text-[9px] font-semibold uppercase tracking-[0.16em] text-[#80755F]">
            Promo price
          </p>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="font-seasons text-3xl leading-none text-[#4C5534]">
              {getPromoPriceLabel(card) ?? "Price upon inquiry"}
            </span>
            {getRegularPriceLabel(card) && (
              <span className="font-montserrat text-xs text-[#80755F] line-through">
                {getRegularPriceLabel(card)}
              </span>
            )}
          </div>
          {(calculated.savings > 0 || card.savings) && (
            <p className="mt-2 font-montserrat text-[11px] font-semibold text-[#4f6442]">
              {calculated.savings > 0 ? `Save ${formatPrice(calculated.savings)}` : card.savings}
            </p>
          )}
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-[#80755F]/15 pt-3">
          <span className="font-montserrat text-[11px] font-semibold text-[#4f6442]">
            View full details
          </span>
          <ChevronRightIcon className="h-4 w-4 text-[#4f6442] transition-transform duration-300 ease-[cubic-bezier(0.19,0.9,0.24,1)] group-hover:translate-x-1" />
        </div>
      </div>
    </button>
  );
}

// ---------------------------------------------------------------------------
// Main exported client component
// ---------------------------------------------------------------------------
export default function PromosList({ promos, packages }: PromosListProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [activeCategory, setActiveCategory] = useState<string>("all");
  const [showAllPromos, setShowAllPromos] = useState(false);
  const selectedPromo = promos.find((promo) => promo.id === searchParams.get("offer")) ?? null;

  const openModal = useCallback((promo: PromoCard) => {
    router.replace(`/promos?offer=${encodeURIComponent(promo.id)}`, { scroll: false });
  }, [router]);

  const closeModal = useCallback(() => {
    if (searchParams.has("offer")) {
      router.replace("/promos", { scroll: false });
    }
  }, [router, searchParams]);

  const filteredPromos =
    activeCategory === "all"
      ? promos
      : promos.filter((p) => p.category === activeCategory);
  const visiblePromos = showAllPromos ? filteredPromos : filteredPromos.slice(0, 6);
  const hasMorePromos = filteredPromos.length > 6;

  return (
    <>
      {/* ── Category Filter & Cards ────────────────────────────────── */}
      <section className="mx-auto max-w-[1280px] px-6 py-12 md:px-10 md:py-16">
        {/* Filter Buttons */}
        <div className="mb-10">
          <p className="font-montserrat text-[10px] font-semibold uppercase tracking-[0.2em] text-[#80755F]">
            Filter by category
          </p>
          <div className="mt-4 flex flex-wrap gap-2.5">
            {CATEGORIES.map((cat) => {
              const isActive = activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setActiveCategory(cat.id);
                    setShowAllPromos(false);
                  }}
                  className={`inline-flex min-h-11 items-center rounded-full border px-5 font-montserrat text-xs font-semibold transition-all ${
                    isActive
                      ? "border-[#4C5534] bg-[#4C5534] text-white shadow-sm"
                      : "border-[#80755F]/30 bg-transparent text-[#4C5534] hover:border-[#4C5534]"
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Section Header */}
        <div className="mb-8 flex items-end justify-between gap-5 border-b border-[#80755F]/15 pb-5">
          <div>
            <p className="font-montserrat text-[10px] font-semibold uppercase tracking-[0.18em] text-[#80755F]">
              {CATEGORIES.find((c) => c.id === activeCategory)?.label}
            </p>
            <h2 className="font-seasons mt-2 text-[clamp(2rem,3.5vw,3rem)] leading-tight text-[#4C5534]">
              Active Offers ({filteredPromos.length})
            </h2>
          </div>
          <p className="font-montserrat text-xs text-[#80755F]">
            Tap a card to see full details
          </p>
        </div>

        {/* Cards Grid */}
        {filteredPromos.length > 0 ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {visiblePromos.map((card, index) => (
              <PromoCardItem
                key={card.id}
                card={card}
                index={index}
                onClick={() => openModal(card)}
              />
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <p className="font-seasons text-2xl text-[#4C5534]">
              No active promos in this category
            </p>
            <p className="mt-2 font-montserrat text-sm text-[#80755F]">
              Check back soon or browse all deals.
            </p>
            <button
              type="button"
              onClick={() => setActiveCategory("all")}
              className="mt-6 rounded-full bg-[#4C5534] px-6 py-3 font-montserrat text-xs font-semibold text-white hover:bg-[#35452F]"
            >
              View All Promos
            </button>
          </div>
        )}

        {hasMorePromos && (
          <div className="mt-10 flex justify-center">
            <button
              type="button"
              data-magnetic
              onClick={() => setShowAllPromos((current) => !current)}
              aria-expanded={showAllPromos}
              className="group inline-flex min-h-12 items-center justify-center gap-3 rounded-full border border-[#4C5534]/35 bg-transparent px-7 font-montserrat text-xs font-semibold text-[#4C5534] transition-colors hover:bg-[#4C5534] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#4C5534]"
            >
              {showAllPromos ? "Show Less" : `Show More (${filteredPromos.length - visiblePromos.length})`}
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                fill="none"
                aria-hidden="true"
                className={`transition-transform duration-300 ${showAllPromos ? "rotate-180" : "group-hover:translate-y-0.5"}`}
              >
                <path d="M3 6l5 5 5-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>
        )}
      </section>

      <TreatmentPackages menu={packages} />

      {/* ── Detail Modal ───────────────────────────────────────────── */}
      {selectedPromo && (
        <PromoModal card={selectedPromo} onClose={closeModal} />
      )}
    </>
  );
}
