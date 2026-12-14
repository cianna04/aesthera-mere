"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import type { HomepageHeroSettings } from "@/types/homepage-hero";

type Kind = keyof HomepageHeroSettings;
type Draft = { kind: Kind; index: number; src: string };
type SlidePosition = { kind: Kind; index: number };
type DragGesture = SlidePosition & { pointerId: number; startX: number; startY: number; targetIndex: number | null; started: boolean };

function reordered(settings: HomepageHeroSettings, kind: Kind, index: number, targetIndex: number): HomepageHeroSettings {
  const slides = [...settings[kind]];
  const [slide] = slides.splice(index, 1);
  slides.splice(targetIndex, 0, slide);
  return { ...settings, [kind]: slides };
}

export default function HomepageWorkspace({ initialSettings }: { initialSettings: HomepageHeroSettings }) {
  const router = useRouter();
  const [settings, setSettings] = useState(initialSettings);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [dragging, setDragging] = useState<(SlidePosition & { targetIndex: number | null; x: number; y: number }) | null>(null);
  const [pickedUp, setPickedUp] = useState<SlidePosition | null>(null);
  const dragGesture = useRef<DragGesture | null>(null);
  const suppressClick = useRef(false);
  const addInputs = useRef<Record<Kind, HTMLInputElement | null>>({ desktop: null, mobile: null });

  function chooseImage(kind: Kind, index: number, file: File | undefined) {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 2 * 1024 * 1024) {
      setNotice("Choose a JPG, PNG, or WebP image under 2 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setDraft({ kind, index, src: reader.result });
        setNotice("");
      }
    };
    reader.onerror = () => setNotice("The image could not be read. Please try another file.");
    reader.readAsDataURL(file);
  }

  async function change(input: { action: "replace" | "reorder" | "add" | "remove"; kind: Kind; index: number; image?: string; targetIndex?: number }) {
    const previous = settings;
    if (input.action === "reorder" && input.targetIndex !== undefined) {
      setSettings(reordered(previous, input.kind, input.index, input.targetIndex));
    }
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch("/api/admin/homepage-hero", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to save homepage images.");
      setSettings(result.settings as HomepageHeroSettings);
      setDraft(null);
      setNotice(input.action === "reorder" ? "Slide order saved." : "Pictures saved. The public homepage now uses them.");
      router.refresh();
    } catch (error) {
      if (input.action === "reorder") setSettings(previous);
      setNotice(error instanceof Error ? error.message : "Unable to save homepage images.");
    } finally {
      setBusy(false);
    }
  }

  function startDrag(event: PointerEvent<HTMLButtonElement>, kind: Kind, index: number) {
    if (busy || draft || settings[kind].length < 2 || (event.pointerType === "mouse" && event.button !== 0)) return;
    dragGesture.current = { kind, index, pointerId: event.pointerId, startX: event.clientX,
      startY: event.clientY, targetIndex: index, started: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveDrag(event: PointerEvent<HTMLButtonElement>) {
    const gesture = dragGesture.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    if (!gesture.started && Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY) < 8) return;
    gesture.started = true;
    const targetIndex = dropTarget(gesture.kind, event.clientX, event.clientY);
    gesture.targetIndex = targetIndex;
    setDragging({ kind: gesture.kind, index: gesture.index, targetIndex, x: event.clientX, y: event.clientY });
  }

  function finishDrag(event: PointerEvent<HTMLButtonElement>) {
    const gesture = dragGesture.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    dragGesture.current = null;
    setDragging(null);
    if (!gesture.started) return;
    suppressClick.current = true;
    window.setTimeout(() => { suppressClick.current = false; }, 0);
    setPickedUp(null);
    const targetIndex = dropTarget(gesture.kind, event.clientX, event.clientY);
    if (targetIndex !== null && targetIndex !== gesture.index) {
      void change({ action: "reorder", kind: gesture.kind, index: gesture.index, targetIndex });
    }
  }

  function clickSlide(kind: Kind, index: number) {
    if (suppressClick.current) { suppressClick.current = false; return; }
    if (busy || draft) return;
    if (pickedUp?.kind === kind && pickedUp.index !== index) {
      setPickedUp(null);
      void change({ action: "reorder", kind, index: pickedUp.index, targetIndex: index });
    } else setPickedUp(pickedUp?.kind === kind && pickedUp.index === index ? null : { kind, index });
  }

  function cancelDrag(event: PointerEvent<HTMLButtonElement>) {
    if (dragGesture.current?.pointerId !== event.pointerId) return;
    dragGesture.current = null;
    setDragging(null);
  }

  function dropTarget(kind: Kind, x: number, y: number): number | null {
    const element = document.elementFromPoint(x, y);
    const card = element?.closest<HTMLElement>("[data-hero-slide-kind]");
    if (card?.dataset.heroSlideKind === kind) return Number(card.dataset.heroSlideIndex);
    const grid = element?.closest<HTMLElement>("[data-hero-slide-grid]");
    if (grid?.dataset.heroSlideGrid !== kind) return null;
    const cards = [...grid.querySelectorAll<HTMLElement>("[data-hero-slide-index]")];
    const nearest = cards.reduce<{ index: number; distance: number } | null>((best, item) => {
      const bounds = item.getBoundingClientRect();
      const distance = Math.hypot(x - (bounds.left + bounds.width / 2), y - (bounds.top + bounds.height / 2));
      return !best || distance < best.distance ? { index: Number(item.dataset.heroSlideIndex), distance } : best;
    }, null);
    return nearest?.index ?? null;
  }

  function group(kind: Kind, title: string, description: string) {
    return <section className="rounded-[24px] border border-[#334b39]/10 bg-white/80 p-5 sm:p-7">
      <h2 className="font-seasons text-2xl text-[#2e4433]">{title}</h2>
      <p className="mt-1 max-w-2xl font-montserrat text-[10px] leading-5 text-[#667068]">{description}</p>
      <div data-hero-slide-grid={kind} className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {settings[kind].map((slide, index) => {
          const pending = draft?.kind === kind && draft.index === index;
          const isSource = dragging?.kind === kind && dragging.index === index;
          const isTarget = dragging?.kind === kind && dragging.targetIndex === index && dragging.index !== index;
          const isPicked = pickedUp?.kind === kind && pickedUp.index === index;
          return <article key={`${kind}-${index}`} data-hero-slide-kind={kind} data-hero-slide-index={index} className={`overflow-hidden rounded-[20px] border bg-[#f7f6f1] transition-[border-color,box-shadow,opacity,transform] duration-200 motion-reduce:transition-none ${isTarget || isPicked ? "border-[#405745] ring-2 ring-[#405745]/35" : "border-[#334b39]/12"} ${isSource ? "scale-[0.98] opacity-60" : ""}`}>
            <button type="button" disabled={busy || !!draft || settings[kind].length < 2} aria-label={`${kind} slide ${index + 1}. Drag to reorder, or select this slide then another to move it.`} aria-pressed={isPicked} onPointerDown={(event) => startDrag(event, kind, index)} onPointerMove={moveDrag} onPointerUp={finishDrag} onPointerCancel={cancelDrag} onClick={() => clickSlide(kind, index)} onKeyDown={(event) => {
              if ((event.key === "ArrowLeft" || event.key === "ArrowUp") && index > 0) { event.preventDefault(); setPickedUp(null); void change({ action: "reorder", kind, index, targetIndex: index - 1 }); }
              if ((event.key === "ArrowRight" || event.key === "ArrowDown") && index < settings[kind].length - 1) { event.preventDefault(); setPickedUp(null); void change({ action: "reorder", kind, index, targetIndex: index + 1 }); }
            }} className={`relative block w-full touch-none overflow-hidden bg-[#dce5d8] text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#405745] disabled:cursor-default enabled:cursor-grab enabled:active:cursor-grabbing ${kind === "mobile" ? "aspect-[4/5]" : "aspect-video"}`}>
              <Image src={pending ? draft.src : slide.src} alt={`Preview of ${kind} hero slide ${index + 1}`} fill sizes="(max-width: 768px) 90vw, 32vw" className="pointer-events-none object-cover" style={{ objectPosition: slide.position }} draggable={false} unoptimized />
              <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-[#29382b]/85 px-3 py-1.5 font-montserrat text-[9px] font-semibold text-white">Slide {index + 1}</span>
              {isTarget && <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#29382b]/35 font-montserrat text-sm font-semibold text-white">Drop here</span>}
            </button>
            <div className="space-y-3 p-4">
              <label className="block font-montserrat text-[10px] font-semibold text-[#405745]">
                Replace image
                <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} aria-label={`Replace ${kind} slide ${index + 1}`} onChange={(event) => { chooseImage(kind, index, event.target.files?.[0]); event.currentTarget.value = ""; }} className="mt-2 block w-full text-[10px] text-[#667068] file:mr-3 file:rounded-full file:border-0 file:bg-[#405745] file:px-3 file:py-2 file:text-[9px] file:font-semibold file:text-white" />
              </label>
              {pending && <div className="flex flex-wrap gap-2">
                <button type="button" disabled={busy} onClick={() => void change({ action: "replace", kind, index, image: draft.src })} className="min-h-10 rounded-full bg-[#405745] px-4 font-montserrat text-[9px] font-semibold text-white disabled:opacity-40">{busy ? "Saving…" : "Save image"}</button>
                <button type="button" disabled={busy} onClick={() => setDraft(null)} className="min-h-10 rounded-full border border-[#405745]/20 px-4 font-montserrat text-[9px] font-semibold text-[#405745] disabled:opacity-40">Cancel</button>
              </div>}
              <div className="flex justify-end gap-2 border-t border-[#334b39]/10 pt-3">
                <button type="button" disabled={busy || !!draft || settings[kind].length === 1} onClick={() => { if (window.confirm(`Remove ${kind} slide ${index + 1}?`)) void change({ action: "remove", kind, index }); }} className="ml-auto min-h-9 rounded-full border border-[#a3564b]/25 px-3 font-montserrat text-[9px] font-semibold text-[#a3564b] disabled:opacity-35">Remove</button>
              </div>
            </div>
          </article>;
        })}
      </div>
      {settings[kind].length < 30 && <div className="mt-5 flex flex-wrap items-center gap-3">
        <input ref={(element) => { addInputs.current[kind] = element; }} type="file" accept="image/jpeg,image/png,image/webp" disabled={busy || !!draft} aria-label={`Choose new ${kind} image`} onChange={(event) => { chooseImage(kind, settings[kind].length, event.target.files?.[0]); event.currentTarget.value = ""; }} className="sr-only" />
        <button type="button" disabled={busy || !!draft} onClick={() => addInputs.current[kind]?.click()} className="min-h-11 rounded-full border border-[#405745]/25 bg-[#f7f6f1] px-5 font-montserrat text-[10px] font-semibold text-[#405745] disabled:opacity-40">+ Add image</button>
        {draft?.kind === kind && draft.index === settings[kind].length && <>
          <Image src={draft.src} alt={`Preview of new ${kind} image`} width={56} height={56} className="h-14 w-14 rounded-lg object-cover" unoptimized />
          <button type="button" disabled={busy} onClick={() => void change({ action: "add", kind, index: settings[kind].length, image: draft.src })} className="min-h-10 rounded-full bg-[#405745] px-4 font-montserrat text-[9px] font-semibold text-white disabled:opacity-40">{busy ? "Saving…" : "Save image"}</button>
          <button type="button" disabled={busy} onClick={() => setDraft(null)} className="min-h-10 rounded-full border border-[#405745]/20 px-4 font-montserrat text-[9px] font-semibold text-[#405745] disabled:opacity-40">Cancel</button>
        </>}
      </div>}
    </section>;
  }

  return <main className="min-h-screen bg-[#FFFCF3] px-5 pb-16 pt-7 sm:px-8 lg:px-10 lg:pt-10">
    {dragging && createPortal(<div aria-hidden="true" className="pointer-events-none fixed z-[100] w-40 -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-2xl border-2 border-[#405745] bg-[#f7f6f1] shadow-2xl sm:w-48" style={{ left: dragging.x, top: dragging.y }}>
      <Image src={settings[dragging.kind][dragging.index].src} alt="" width={192} height={120} className="aspect-video w-full object-cover" unoptimized />
    </div>, document.body)}
    <div className="mx-auto max-w-[1280px]">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-montserrat text-[10px] font-semibold uppercase tracking-[0.2em] text-[#7a8079]">Website management</p>
          <h1 className="font-seasons mt-3 text-[clamp(2.4rem,4vw,3.7rem)] leading-none text-[#2e4433]">Homepage</h1>
        </div>
        <Link href="/" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-full border border-[#334b39]/20 px-5 font-montserrat text-[9px] font-bold uppercase text-[#405745]">View homepage</Link>
      </header>
      {notice && <p role="status" className="mt-6 rounded-xl bg-[#e8eee6] px-4 py-3 font-montserrat text-[10px] text-[#405745]">{notice}</p>}
      <div className="mt-8 space-y-6">
        {group("desktop", "Desktop slideshow", "Shown on tablets and larger screens. Drag images to change their order.")}
        {group("mobile", "Mobile slideshow", "Shown on phones. Drag images to change their order.")}
      </div>
    </div>
  </main>;
}
