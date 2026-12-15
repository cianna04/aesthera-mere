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

function previousSeen(key: string): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === "string") : [];
  } catch { return []; }
}

export default function ConnectedAdminHeaderTools({ appointmentsHref }: { appointmentsHref: string }) {
  const pathname = usePathname();
  const [requests, setRequests] = useState<WebsiteBookingRequest[]>([]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [seen, setSeen] = useState<string[]>([]);
  const seenAccount = useRef<string | null>(null);
  const seenRequests = useRef<string[]>([]);
  const pendingSeen = useRef(new Set<string>());
  const legacySync = useRef<string | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const loadSequence = useRef(0);

  const load = useCallback(async () => {
    const sequence = ++loadSequence.current;
    try {
      const [response, readResponse] = await Promise.all([
        fetch("/api/admin/booking-requests", { cache: "no-store" }),
        fetch("/api/admin/notification-reads", { cache: "no-store" }),
      ]);
      if (!response.ok || !readResponse.ok) throw new Error("Unable to load notifications");
      const [result, readResult] = await Promise.all([
        response.json() as Promise<{ requests?: WebsiteBookingRequest[] }>,
        readResponse.json() as Promise<{ userId?: string; seen?: string[]; storageReady?: boolean }>,
      ]);
      if (!Array.isArray(result.requests) || !readResult.userId || !Array.isArray(readResult.seen))
        throw new Error("Invalid notification data");
      if (sequence !== loadSequence.current) return;
      if (seenAccount.current !== readResult.userId) {
        seenAccount.current = readResult.userId;
        pendingSeen.current.clear();
      }
      const legacyKey = `aesthera-booking-notifications:${readResult.userId}`;
      const currentIds = new Set(result.requests.slice(0, 50).map((item) => item.id));
      const legacy = [...new Set(previousSeen(legacyKey).filter((id) => currentIds.has(id)))];
      seenRequests.current = [...new Set([...readResult.seen, ...legacy, ...pendingSeen.current])];
      setSeen(seenRequests.current);
      setRequests(result.requests);
      setState("ready");
      if (legacy.length && readResult.storageReady && legacySync.current !== legacyKey) {
        legacySync.current = legacyKey;
        void (async () => {
          try {
            for (let index = 0; index < legacy.length; index += 50) {
              const migrated = await fetch("/api/admin/notification-reads", {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ ids: legacy.slice(index, index + 50) }),
              });
              if (!migrated.ok) return;
            }
            localStorage.removeItem(legacyKey);
          } catch {
            // The next refresh retries the one-time transfer from this browser.
          } finally { legacySync.current = null; }
        })();
      }
    } catch {
      if (sequence !== loadSequence.current) return;
      setRequests([]);
      setState("error");
    }
  }, []);

  const markSeen = useCallback((id: string) => {
    if (seenRequests.current.includes(id)) return;
    pendingSeen.current.add(id);
    seenRequests.current = [...seenRequests.current, id];
    setSeen(seenRequests.current);
    void (async () => {
      try {
        const response = await fetch("/api/admin/notification-reads", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id }),
        });
        if (!response.ok) throw new Error("Unable to save notification");
      } catch {
        if (seenAccount.current) {
          const key = `aesthera-booking-notifications:${seenAccount.current}`;
          try { localStorage.setItem(key, JSON.stringify([...new Set([...previousSeen(key), id])])); }
          catch { /* Keep the read state for this open tab. */ }
        }
      } finally {
        pendingSeen.current.delete(id);
      }
    })();
  }, []);

  useEffect(() => { queueMicrotask(() => { void load(); }); }, [load, pathname]);
  useEffect(() => {
    const refresh = () => { void load(); };
    const refreshWhenVisible = () => { if (document.visibilityState === "visible") void load(); };
    const viewed = (event: Event) => {
      if (event instanceof CustomEvent && typeof event.detail === "string") markSeen(event.detail);
    };
    const interval = window.setInterval(refreshWhenVisible, 30_000);
    window.addEventListener(APPOINTMENTS_CHANGE_EVENT, refresh);
    window.addEventListener(BOOKING_REQUEST_VIEWED_EVENT, viewed);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener(APPOINTMENTS_CHANGE_EVENT, refresh);
      window.removeEventListener(BOOKING_REQUEST_VIEWED_EVENT, viewed);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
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

  const notifications = useMemo(() => [...requests].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 50), [requests]);
  const isUnread = (request: WebsiteBookingRequest) => request.status === "pending" && !seen.includes(request.id);
  const unread = notifications.filter(isUnread).length;
  const visible = filter === "unread" ? notifications.filter(isUnread) : notifications;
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
      className="absolute right-3 top-[calc(100%+8px)] z-50 w-[calc(100vw-1.5rem)] max-w-[25rem] overflow-hidden rounded-[22px] border border-[#334b39]/15 bg-[#fffdf8] shadow-[0_24px_60px_-24px_rgba(26,47,31,.38)] sm:right-8">
      <div className="flex items-center justify-between gap-2 px-5 pb-2 pt-4">
        <div className="min-w-0">
          <h2 id="booking-notifications-title" className="font-seasons text-[1.65rem] leading-tight text-[#304534]">Notifications</h2>
          <p className="mt-0.5 font-montserrat text-[11px] text-[#697569]">{unread ? `${unread} unread` : "You’re all caught up"}</p>
        </div>
        <AdminCloseButton onClick={close} label="Close notifications" />
      </div>
      <div role="group" aria-label="Notification filter" className="flex gap-1 border-b border-[#334b39]/10 px-4 pb-3">
        {(["all", "unread"] as const).map((option) => <button key={option} type="button" aria-pressed={filter === option}
          onClick={() => setFilter(option)} className={`min-h-9 rounded-full px-4 font-montserrat text-[11px] font-semibold capitalize transition-colors focus-visible:outline-2 focus-visible:outline-[#405745] ${filter === option ? "bg-[#344b38] text-white" : "text-[#536454] hover:bg-[#edf1e9]"}`}>{option}</button>)}
      </div>
      {state === "loading" && <AdminLoadingRows label="notifications" count={2} />}
      {state === "error" && <p role="status" className="px-5 py-6 font-montserrat text-sm">Notifications couldn’t load. Open the bell again to retry.</p>}
      {state === "ready" && !visible.length && <p className="px-5 py-8 text-center font-montserrat text-sm text-[#697569]">{filter === "unread" ? "No unread notifications." : "No notifications yet."}</p>}
      {state === "ready" && visible.length > 0 && <ul className="scrollbar-hidden max-h-[min(26rem,55dvh)] overflow-y-auto overscroll-contain p-2">
        {visible.map((request) => <li key={request.id} className="rounded-xl">
          <Link href={`${appointmentsHref}?request=${encodeURIComponent(request.id)}`} scroll={false}
            onClick={() => {
              markSeen(request.id);
              setNotificationsOpen(false);
              if (pathname === appointmentsHref) window.dispatchEvent(new CustomEvent(OPEN_BOOKING_REQUEST_EVENT, { detail: request.id }));
            }}
            className={`flex min-h-[4.5rem] min-w-0 items-center gap-3 rounded-xl px-3 py-3 font-montserrat transition-colors hover:bg-[#edf1e9] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#526b56] ${isUnread(request) ? "bg-[#eef2eb]" : "bg-white/70"}`}>
            <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-[#e5ede2] text-[#344b38]">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="size-[18px]">
                <rect x="4" y="6" width="16" height="14" rx="2" /><path d="M8 4v4m8-4v4M4 10h16m-9 5h4m-2-2v4" />
              </svg>
            </span>
            <span className="min-w-0 flex-1">
              <span className="block break-words text-[13px] leading-snug text-[#304534]"><strong className="font-semibold">{request.first_name} {request.last_name}</strong> {request.status === "pending" ? "requested an appointment" : request.status === "confirmed" ? "has a confirmed appointment" : request.status === "completed" ? "completed an appointment" : request.status === "no-show" ? "missed an appointment" : "had an appointment cancelled"}</span>
              <span className="mt-1 block break-words text-[11px] text-[#697569]">{requestedSchedule(request)}</span>
            </span>
            {isUnread(request) && <span aria-label="Unread" className="size-2 shrink-0 rounded-full bg-[#9a7747]" />}
          </Link>
        </li>)}
      </ul>}
    </section>}
  </div>;
}
