"use client";

import { Children, isValidElement, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";

type Choice = { value: string; label: string; disabled: boolean };
type SelectChange = { target: { value: string } };

export default function AdminDropdown({ children, value, defaultValue, onChange, disabled = false, required = false,
  name, id, className = "", ...rest }: {
  children: ReactNode;
  value?: string | number;
  defaultValue?: string | number;
  onChange?: (event: SelectChange) => void;
  disabled?: boolean;
  required?: boolean;
  name?: string;
  id?: string;
  className?: string;
  "aria-label"?: string;
}) {
  const choices = Children.toArray(children).filter(isValidElement<{ value?: string; disabled?: boolean; children?: ReactNode }>)
    .map((child): Choice => ({
      value: String(child.props.value ?? child.props.children ?? ""),
      label: String(child.props.children ?? ""),
      disabled: Boolean(child.props.disabled),
    }));
  const [internalValue, setInternalValue] = useState(String(defaultValue ?? choices[0]?.value ?? ""));
  const selectedValue = value === undefined ? internalValue : String(value);
  const selected = choices.find((choice) => choice.value === selectedValue);
  const [open, setOpen] = useState(false);
  const [focusIndex, setFocusIndex] = useState(0);
  const [position, setPosition] = useState({ left: 0, top: 0, width: 180, maxHeight: 280 });
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const menuId = useId();
  const layoutClass = className.split(/\s+/).filter((part) => /^(w-|min-w-|max-w-|mt-|mb-|col-|row-|self-|grow|shrink)/.test(part)).join(" ");

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const bounds = trigger.current?.getBoundingClientRect();
      if (!bounds) return;
      const width = Math.min(Math.max(bounds.width, 180), window.innerWidth - 16);
      const below = window.innerHeight - bounds.bottom - 8;
      const above = bounds.top - 8;
      const upward = below < 220 && above > below;
      const maxHeight = Math.min(280, Math.max(96, upward ? above : below));
      setPosition({ left: Math.max(8, Math.min(bounds.left, window.innerWidth - width - 8)),
        top: upward ? Math.max(8, bounds.top - maxHeight - 6) : bounds.bottom + 6, width, maxHeight });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => { window.removeEventListener("resize", place); window.removeEventListener("scroll", place, true); };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!trigger.current?.contains(event.target as Node) && !menu.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  useEffect(() => {
    if (open) optionRefs.current[focusIndex]?.focus();
  }, [open, focusIndex]);

  function choose(choice: Choice) {
    if (choice.disabled) return;
    setInternalValue(choice.value);
    onChange?.({ target: { value: choice.value } });
    setOpen(false);
    trigger.current?.focus();
  }

  function openAt(index: number) {
    setFocusIndex(index);
    setOpen(true);
  }

  function handleKeys(event: KeyboardEvent, index: number) {
    if (event.key === "Escape") { event.preventDefault(); setOpen(false); trigger.current?.focus(); return; }
    if (event.key === "Tab") { setOpen(false); return; }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const direction = event.key === "ArrowUp" ? -1 : 1;
    const next = event.key === "Home" ? 0 : event.key === "End" ? choices.length - 1
      : (index + direction + choices.length) % choices.length;
    for (let step = 0; step < choices.length; step++) {
      const candidate = (next + step * direction + choices.length * 2) % choices.length;
      if (!choices[candidate].disabled) { openAt(candidate); return; }
    }
  }

  return <span className={`block min-w-0 ${layoutClass}`}>
    {name && <input type="hidden" name={name} value={selectedValue} disabled={disabled} />}
    <button ref={trigger} id={id} type="button" disabled={disabled} aria-label={rest["aria-label"]}
      aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? menuId : undefined}
      onClick={() => open ? setOpen(false) : openAt(Math.max(0, choices.findIndex((choice) => choice.value === selectedValue)))}
      onKeyDown={(event) => handleKeys(event, Math.max(0, choices.findIndex((choice) => choice.value === selectedValue)))}
      className="flex min-h-11 w-full min-w-0 items-center justify-between gap-3 rounded-xl border border-[#405745]/20 bg-[#fffcf6] px-3.5 py-2 text-left font-montserrat text-xs font-medium text-[#304534] shadow-[0_2px_8px_-7px_rgba(35,54,40,.55)] transition-colors hover:border-[#405745]/45 hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#405745] disabled:cursor-not-allowed disabled:opacity-50">
      <span className="min-w-0 truncate">{selected?.label ?? "Select an option"}</span>
      <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" className={`size-4 shrink-0 text-[#405745] transition-transform ${open ? "rotate-180" : ""}`}><path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </button>
    {open && createPortal(<div ref={menu} id={menuId} role="listbox" aria-label={rest["aria-label"] ?? "Choose an option"} aria-required={required}
      className="scrollbar-hidden fixed z-[100] overflow-y-auto overscroll-contain rounded-2xl border border-[#405745]/15 bg-[#fffdf8] p-1.5 shadow-[0_22px_48px_-18px_rgba(26,47,31,.38)]"
      style={position}>
      {choices.map((choice, index) => <button key={`${choice.value}-${index}`} ref={(node) => { optionRefs.current[index] = node; }}
        type="button" role="option" aria-selected={choice.value === selectedValue} disabled={choice.disabled}
        onClick={() => choose(choice)} onKeyDown={(event) => handleKeys(event, index)}
        className={`flex min-h-10 w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left font-montserrat text-xs transition-colors focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#405745] disabled:cursor-not-allowed disabled:opacity-40 ${choice.value === selectedValue ? "bg-[#e7ede4] font-semibold text-[#304534]" : "text-[#526154] hover:bg-[#f0f3eb]"}`}>
        <span className="min-w-0 break-words">{choice.label}</span>
        {choice.value === selectedValue && <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-[#405745]" />}
      </button>)}
    </div>, document.body)}
  </span>;
}
