"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { WebsiteBookingRequest } from "@/lib/admin-booking-requests";
import { BOOKING_REQUEST_VIEWED_EVENT, OPEN_BOOKING_REQUEST_EVENT, requestedTime } from "@/lib/admin-calendar-requests";
import { APPOINTMENTS_CHANGE_EVENT } from "@/lib/appointment-data";
import AdminCloseButton from "@/components/admin/AdminCloseButton";
import { AdminLoadingRows } from "@/components/admin/AdminLoadingPlaceholders";

function requestedSchedule(request: WebsiteBookingRequest) {
  const date = new Date(`${request.preferred_date}T12:00:00+08:00`);
  const dateLabel = Number.isNaN(date.getTime()) ? request.preferred_date
    : date.toLocaleDateString("en-PH", { month: "short", day: "numeric", timeZone: "Asia/Manila" });
  return [dateLabel, requestedTime(request.preferred_time)].filter(Boolean).join(" · ");
}

function readSeen(storageKey: string) {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
    return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === "string") : [];
  } catch { return []; }
}

export default function ConnectedAdminHeaderTools({ appointmentsHref }: { appointmentsHref: string }) {
  const pathname = usePathname();
  const [requests, setRequests] = useState<WebsiteBookingRequest[]>([]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [seen, setSeen] = useState<string[]>([]);
  const seenAccount = useRef<string | null>(null);
  const seenRequests = useRef<string[]>([]);
  const earlyViews = useRef(new Set<string>());
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const loadSequence = useRef(0);

  const load = useCallback(async () => {
    const sequence = ++loadSequence.current;
    try {
      const session = await fetch("/api/staff/session", { cache: "no-store" });
      const profile = await session.json() as { authenticated?: boolean; userId?: string };
      if (!session.ok || !profile.authenticated || !profile.userId) throw new Error("Admin session required");
      if (sequence !== loadSequence.current) return;
      const scope = `aesthera-booking-notifications:${profile.userId}`;
      if (seenAccount.current !== scope) {
        seenAccount.current = scope;
        seenRequests.current = [...new Set([...readSeen(scope), ...earlyViews.current])].slice(-1000);
        if (earlyViews.current.size) {
          try { localStorage.setItem(scope, JSON.stringify(seenRequests.current)); } catch { /* Keep in this tab. */ }
          earlyViews.current.clear();
        }
        setSeen(seenRequests.current);
      }
      const response = await fetch("/api/admin/booking-requests", { cache: "no-store" });
      if (!response.ok) throw new Error("Unable to load bookings");
      const result = await response.json() as { requests?: WebsiteBookingRequest[] };
      if (!Array.isArray(result.requests)) throw new Error("Invalid booking data");
      if (sequence !== loadSequence.current) return;
      setRequests(result.requests);
      setState("ready");
    } catch {
      if (sequence !== loadSequence.current) return;
      setRequests([]);
      setState("error");
    }
  }, []);

  const markSeen = useCallback((id: string) => {
    if (seenRequests.current.includes(id)) return;
    const key = seenAccount.current;
    if (!key) { earlyViews.current.add(id); return; }
    const next = [...new Set([...readSeen(key), ...seenRequests.current, id])].slice(-1000);
    seenRequests.current = next;
    setSeen(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* Keep the badge updated in this tab. */ }
  }, []);

  useEffect(() => { queueMicrotask(() => { void load(); }); }, [load, pathname]);
  useEffect(() => {
    const refresh = () => { void load(); };
    const viewed = (event: Event) => {
      if (event instanceof CustomEvent && typeof event.detail === "string") markSeen(event.detail);
    };
    const sync = (event: StorageEvent) => {
      if (seenAccount.current && event.key === seenAccount.current) {
        seenRequests.current = readSeen(seenAccount.current);
        setSeen(seenRequests.current);
      }
    };
    window.addEventListener(APPOINTMENTS_CHANGE_EVENT, refresh);
    window.addEventListener(BOOKING_REQUEST_VIEWED_EVENT, viewed);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(APPOINTMENTS_CHANGE_EVENT, refresh);
      window.removeEventListener(BOOKING_REQUEST_VIEWED_EVENT, viewed);
      window.removeEventListener("storage", sync);
    };
  }, [load, markSeen]);
  useEffect(() => {
    if (!notificationsOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setNotificationsOpen(false);
      trigger.current?.focus();
    };
    const onPointer = (event: PointerEvent) => {
      if (event.target instanceof Node && !panel.current?.contains(event.target) && !trigger.current?.contains(event.target)) {
        setNotificationsOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointer);
    };
  }, [notificationsOpen]);

  const pending = useMemo(() => requests.filter((request) => request.status === "pending"), [requests]);
  const unread = pending.filter((request) => !seen.includes(request.id)).length;
  const close = () => { setNotificationsOpen(false); trigger.current?.focus(); };

  return <div className="flex items-center gap-2 sm:gap-3">
    <button ref={trigger} type="button" onClick={() => {
      setNotificationsOpen((open) => !open);
      if (!notificationsOpen) void load();
    }} aria-label={`Notifications: ${unread} unread`} aria-expanded={notificationsOpen}
      aria-controls={notificationsOpen ? "booking-notifications" : undefined}
      className="relative grid size-11 shrink-0 place-items-center rounded-full border border-[#2f4434]/10 bg-white/75 text-[#45584a] focus-visible:ring-2 focus-visible:ring-[#526b56]">
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="size-[18px]">
        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0" />
      </svg>
      {unread > 0 && <span className="absolute right-1 top-0.5 rounded-full bg-[#8a643e] px-1.5 py-0.5 font-montserrat text-[9px] font-semibold text-white">{unread > 9 ? "9+" : unread}</span>}
    </button>
    {notificationsOpen && <section ref={panel} id="booking-notifications" aria-labelledby="booking-notifications-title"
      className="absolute right-3 top-[calc(100%+8px)] z-50 w-[calc(100vw-1.5rem)] max-w-[23rem] overflow-hidden rounded-2xl border border-[#334b39]/15 bg-[#fbfaf6] shadow-xl sm:right-8">
      <div className="flex items-center justify-between gap-2 border-b border-[#334b39]/10 px-4 py-2">
        <div className="min-w-0">
          <h2 id="booking-notifications-title" className="font-seasons text-2xl leading-tight">Notifications</h2>
        </div>
        <AdminCloseButton onClick={close} label="Close notifications" />
      </div>
      {state === "loading" && <AdminLoadingRows label="notifications" count={2} />}
      {state === "error" && <p role="status" className="px-4 py-5 font-montserrat text-sm">Notifications couldn’t load. Open the bell again to retry.</p>}
      {state === "ready" && !pending.length && <p className="px-4 py-5 font-montserrat text-sm text-[#566357]">No pending booking requests.</p>}
      {state === "ready" && pending.length > 0 && <ul className="scrollbar-hidden max-h-[min(22rem,55dvh)] overflow-y-auto overscroll-contain">
        {pending.map((request) => <li key={request.id} className="border-b border-[#334b39]/10 last:border-0">
          <Link href={`${appointmentsHref}?request=${encodeURIComponent(request.id)}`} scroll={false}
            onClick={() => {
              markSeen(request.id);
              setNotificationsOpen(false);
              if (pathname === appointmentsHref) window.dispatchEvent(new CustomEvent(OPEN_BOOKING_REQUEST_EVENT, { detail: request.id }));
            }}
            className="flex min-h-16 min-w-0 items-center gap-3 px-4 py-3 font-montserrat hover:bg-[#ecf0e8] focus-visible:bg-[#ecf0e8] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#526b56]">
            <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-[#e6ede2] text-[#344b38]">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="size-[18px]">
                <rect x="4" y="6" width="16" height="14" rx="2" /><path d="M8 4v4m8-4v4M4 10h16m-9 5h4m-2-2v4" />
              </svg>
            </span>
            <span className="min-w-0 flex-1">
              <span className="block break-words text-sm leading-snug"><strong>{request.first_name} {request.last_name}</strong> requested an appointment</span>
              <span className="mt-1 block break-words text-xs text-[#566357]">{requestedSchedule(request)}</span>
            </span>
            {!seen.includes(request.id) && <span aria-label="Unread" className="size-2 shrink-0 rounded-full bg-[#9a7747]" />}
          </Link>
        </li>)}
      </ul>}
    </section>}
  </div>;
}
