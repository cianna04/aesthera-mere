"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { HomeResult } from "@/lib/home-results";
import type { HomepageComparisonRef } from "@/lib/homepage-result-order";
import AdminModalPortal from "./AdminModalPortal";
import AdminCloseButton from "./AdminCloseButton";
import HomepageResultCard from "@/components/HomepageResultCard";
import styles from "./HomepageResultsArranger.module.css";

export type HomepageArrangementItem = HomepageComparisonRef & { id: string; title: string; view: string; layout?: "stacked"; combined?: boolean; homepageTitle?: string; homepageBefore?: string; homepageAfter?: string; isPublished?: boolean };
type Props = {
  items: HomepageArrangementItem[];
  onClose: () => void;
  onSave: (order: HomepageComparisonRef[], previousOrder: HomepageComparisonRef[]) => Promise<void>;
};
const reference = ({ groupId, photoIndex, before, after }: HomepageArrangementItem): HomepageComparisonRef => ({ groupId, photoIndex, before, after });
const displayTitle = (item: HomepageArrangementItem) => item.homepageTitle?.trim() || item.title;
const homeResult = (item: HomepageArrangementItem): HomeResult => item.combined && !item.homepageBefore
  ? { id: item.id, title: displayTitle(item), kind: "combined", combined: item.before }
  : { id: item.id, title: displayTitle(item), kind: "split", before: item.homepageBefore || item.before, after: item.homepageAfter || item.after, layout: item.layout };

export default function HomepageResultsArranger({ items, onClose, onSave }: Props) {
  const [original] = useState(items);
  const [draft, setDraft] = useState(items);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const active = useRef<string | null>(null);
  const gesture = useRef<{ pointerId: number; x: number; y: number; started: boolean } | null>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const dragPreview = useRef<HTMLDivElement>(null);
  const previousPositions = useRef(new Map<string, { left: number; top: number }>());
  const animations = useRef<Animation[]>([]);
  const grid = useRef<HTMLDivElement>(null);
  const scrollArea = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLElement>(null);
  const dirty = draft.some((item, index) => item.id !== original[index]?.id);

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    dialog.current?.querySelector<HTMLButtonElement>('button[aria-label="Close dialog"]')?.focus();
    return () => { previousFocus?.focus(); animations.current.forEach((animation) => animation.cancel()); };
  }, []);

  useLayoutEffect(() => {
    animations.current.forEach((animation) => animation.cancel());
    animations.current = [];
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      for (const card of Array.from(grid.current?.querySelectorAll<HTMLElement>("[data-homepage-card]") ?? [])) {
        const before = previousPositions.current.get(card.dataset.homepageCard!);
        if (!before) continue;
        const after = card.getBoundingClientRect();
        const x = before.left - after.left, y = before.top - after.top;
        if (Math.abs(x) + Math.abs(y) < 1) continue;
        animations.current.push(card.animate([
          { transform: `translate(${x}px, ${y}px)` }, { transform: "translate(0, 0)" },
        ], { duration: 200, easing: "cubic-bezier(0.22, 0.7, 0.28, 1)" }));
      }
    }
    previousPositions.current.clear();
  }, [draft]);

  const move = useCallback((id: string, target: number) => {
    previousPositions.current = new Map(Array.from(grid.current?.querySelectorAll<HTMLElement>("[data-homepage-card]") ?? [])
      .map((card) => [card.dataset.homepageCard!, card.getBoundingClientRect()]));
    setDraft((current) => {
      const from = current.findIndex((item) => item.id === id);
      if (from < 0 || target < 0 || target >= current.length || from === target) return current;
      const next = [...current];
      const [item] = next.splice(from, 1);
      next.splice(target, 0, item);
      return next;
    });
  }, []);

  const targetAtPointer = useCallback(() => {
    const element = document.elementFromPoint(pointer.current.x, pointer.current.y);
    const target = element?.closest<HTMLElement>("[data-homepage-card]");
    if (target && grid.current?.contains(target)) return target.dataset.homepageCard ?? null;
    if (!element || !grid.current?.contains(element)) return null;
    const nearest = Array.from(grid.current.querySelectorAll<HTMLElement>("[data-homepage-card]"))
      .map((card) => { const bounds = card.getBoundingClientRect(); return { id: card.dataset.homepageCard!, distance: Math.hypot(pointer.current.x - bounds.left - bounds.width / 2, pointer.current.y - bounds.top - bounds.height / 2) }; })
      .sort((a, b) => a.distance - b.distance)[0];
    return nearest?.id ?? null;
  }, []);

  const paintDrag = useCallback(() => {
    if (dragPreview.current) dragPreview.current.style.transform = `translate3d(${pointer.current.x}px, ${pointer.current.y}px, 0) translate(-50%, -50%)`;
    setDropTarget(targetAtPointer());
  }, [targetAtPointer]);

  const positionPreview = useCallback((element: HTMLDivElement | null) => {
    dragPreview.current = element;
    if (element) element.style.transform = `translate3d(${pointer.current.x}px, ${pointer.current.y}px, 0) translate(-50%, -50%)`;
  }, []);

  useEffect(() => {
    if (!dragging) return;
    let frame = 0;
    let previousTime = 0;
    const tick = (time: number) => {
      const elapsed = previousTime ? Math.min((time - previousTime) / 16.67, 2) : 1;
      previousTime = time;
      const panel = scrollArea.current;
      if (panel) {
        const bounds = panel.getBoundingClientRect();
        const y = pointer.current.y;
        if (y < bounds.top + 58) panel.scrollTop -= Math.min((bounds.top + 58 - y) / 58, 1) * 12 * elapsed;
        else if (y > bounds.bottom - 58) panel.scrollTop += Math.min((y - bounds.bottom + 58) / 58, 1) * 12 * elapsed;
        paintDrag();
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [dragging, paintDrag]);

  function startDrag(event: PointerEvent<HTMLButtonElement>, item: HomepageArrangementItem) {
    if (saving || event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.focus();
    active.current = item.id;
    gesture.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, started: false };
    pointer.current = { x: event.clientX, y: event.clientY };
    setError("");
    grid.current?.setPointerCapture(event.pointerId);
  }

  function cancelDrag() {
    gesture.current = null;
    active.current = null;
    setDragging(null);
    setDropTarget(null);
  }

  function finishDrag(event: PointerEvent<HTMLDivElement>) {
    if (!active.current || gesture.current?.pointerId !== event.pointerId) return;
    pointer.current = { x: event.clientX, y: event.clientY };
    const target = targetAtPointer();
    const index = draft.findIndex((item) => item.id === target);
    const item = draft.find((item) => item.id === active.current);
    if (gesture.current.started && index >= 0 && target !== active.current) {
      move(active.current, index);
      setAnnouncement(`${item ? displayTitle(item) : "Comparison"} moved to position ${index + 1}.`);
    }
    cancelDrag();
  }

  function moveWithKeyboard(event: KeyboardEvent<HTMLButtonElement>, item: HomepageArrangementItem, index: number) {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key) || saving) return;
    event.preventDefault();
    const target = event.key === "Home" ? 0 : event.key === "End" ? draft.length - 1 :
      index + (["ArrowLeft", "ArrowUp"].includes(event.key) ? -1 : 1);
    if (target < 0 || target >= draft.length || target === index) return;
    move(item.id, target);
    setError("");
    setAnnouncement(`${displayTitle(item)} moved to position ${target + 1}.`);
    requestAnimationFrame(() => {
      const card = Array.from(grid.current?.children ?? []).find((child) => (child as HTMLElement).dataset.homepageCard === item.id);
      card?.querySelector<HTMLButtonElement>("button")?.focus();
    });
  }

  function dialogKey(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape" && !saving) { event.stopPropagation(); onClose(); }
    if (event.key !== "Tab") return;
    const focusable = Array.from(dialog.current?.querySelectorAll<HTMLElement>('a[href], button:not(:disabled)') ?? []);
    const first = focusable[0], last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  }

  async function save() {
    if (!dirty || saving) return;
    setSaving(true); setError("");
    try { await onSave(draft.map(reference), original.map(reference)); }
    catch (error) { setError(error instanceof Error ? error.message : "Unable to save homepage order."); }
    finally { setSaving(false); }
  }

  const draggedItem = draft.find((item) => item.id === dragging);

  return <AdminModalPortal>
    <div className={styles.backdrop} onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose(); }}>
      <section ref={dialog} role="dialog" aria-modal="true" aria-labelledby="arrange-homepage-title" className={`${styles.dialog} font-montserrat`} onKeyDown={dialogKey}>
        <header className={styles.header}>
          <div><p className={styles.eyebrow}>AESTHERA MÈRE · RESULTS</p><h2 id="arrange-homepage-title" className={`${styles.title} font-seasons`}>Arrange homepage results</h2></div>
          <div className={styles.headerActions}><a href="/#results" target="_blank" rel="noopener noreferrer" className={styles.view}>View homepage ↗</a><AdminCloseButton disabled={saving} onClick={onClose} /></div>
        </header>
        <div ref={scrollArea} className={styles.scrollArea}>
          <div className={styles.sectionTitle}><p className={styles.eyebrow}>HOMEPAGE PREVIEW</p><h3 className="font-seasons">The Beauty of Real Results</h3><p id="homepage-drag-help" className={styles.caption}>Drag any card to change where it appears. You can also focus a card and use the arrow keys.</p>{draft.some((item) => item.isPublished === false) && <p className={styles.caption}>Selected drafts are included here. Publish them in Results to display them on the public homepage.</p>}</div>
          <div ref={grid} className={styles.cards} aria-label="Homepage comparison order" onPointerMove={(event) => {
            if (!active.current || gesture.current?.pointerId !== event.pointerId) return;
            pointer.current = { x: event.clientX, y: event.clientY };
            if (!gesture.current.started) {
              if (Math.hypot(event.clientX - gesture.current.x, event.clientY - gesture.current.y) < 8) return;
              gesture.current.started = true;
              setDragging(active.current);
            }
            paintDrag();
          }} onPointerUp={finishDrag} onPointerCancel={cancelDrag} onLostPointerCapture={() => { if (gesture.current) cancelDrag(); }}>
            {draft.map((item, index) => {
              const isTarget = dragging !== null && dropTarget === item.id && dragging !== item.id;
              return <article key={item.id} data-homepage-card={item.id} className={`${styles.card} ${dragging === item.id ? styles.dragging : ""} ${isTarget ? styles.dropTarget : ""}`}>
                <button type="button" disabled={saving || draft.length < 2} className={styles.cardDragSurface}
                  aria-label={`Move ${displayTitle(item)}: ${item.view}`} aria-describedby="homepage-drag-help" onPointerDown={(event) => startDrag(event, item)} onKeyDown={(event) => moveWithKeyboard(event, item, index)}>
                  <span className="sr-only">Drag to reorder</span>
                </button>
                <HomepageResultCard result={homeResult(item)} unoptimized /><p className={styles.area}>{item.view}</p>
                {item.isPublished === false && <p className={styles.draftBadge}>Draft · publish to display</p>}
                {isTarget && <span className={styles.dropHint}>Drop here</span>}
              </article>;
            })}
          </div>
        </div>
        <footer className={styles.footer}>
          <div><p role="status" aria-live="polite" className={styles.status}>{saving ? "Saving order…" : dirty ? "Unsaved changes" : "Current homepage order"}<span className="sr-only"> {announcement}</span></p>{error && <p role="alert" className={styles.error}>{error}</p>}</div>
          <div className={styles.footerActions}><button type="button" disabled={saving} onClick={onClose} className={styles.cancel}>Cancel</button><button type="button" disabled={saving || !dirty || dragging !== null} onClick={() => void save()} className={styles.save}>{saving ? "Saving…" : "Save order"}</button></div>
        </footer>
      </section>
    </div>
    {draggedItem && <div ref={positionPreview} data-homepage-drag-preview aria-hidden="true" className={`${styles.dragPreview} font-montserrat`}>
      <HomepageResultCard result={homeResult(draggedItem)} unoptimized />
    </div>}
  </AdminModalPortal>;
}
