"use client";

import { createClient } from "@supabase/supabase-js";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { clinicWorkspaceHref } from "@/lib/admin-role-access";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import AdminSelect from "@/components/admin/AdminSelect";
import { AdminLoadingCards } from "@/components/admin/AdminLoadingPlaceholders";
import { ChevronLeftIcon, ChevronRightIcon } from "@/components/Icons";
import { type BookingStatus, type WebsiteBookingRequest } from "@/lib/admin-booking-requests";
import { calendarRequests, parseCalendarRange, requestedTime } from "@/lib/admin-calendar-requests";

type View = "day" | "week" | "month" | "year";
type LoadState = "loading" | "locked" | "ready" | "error";

const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const statusOptions: { value: BookingStatus | "all"; label: string }[] = [
  { value: "confirmed", label: "Confirmed requests" },
  { value: "pending", label: "Pending requests" },
  { value: "completed", label: "Completed requests" },
  { value: "cancelled", label: "Cancelled requests" },
  { value: "all", label: "All request statuses" },
];

function fromKey(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day, 12);
}

function dateKey(value: Date) {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}

function addDays(value: Date, amount: number) {
  const next = new Date(value);
  next.setDate(next.getDate() + amount);
  return next;
}

function weekStart(value: Date) {
  return addDays(value, -((value.getDay() + 6) % 7));
}

function visibleRange(cursor: Date, view: View) {
  if (view === "day") return { from: dateKey(cursor), to: dateKey(cursor) };
  if (view === "week") {
    const start = weekStart(cursor);
    return { from: dateKey(start), to: dateKey(addDays(start, 6)) };
  }
  if (view === "month") {
    const start = weekStart(new Date(cursor.getFullYear(), cursor.getMonth(), 1, 12));
    return { from: dateKey(start), to: dateKey(addDays(start, 41)) };
  }
  return { from: `${cursor.getFullYear()}-01-01`, to: `${cursor.getFullYear()}-12-31` };
}

function statusLabel(status: BookingStatus) {
  return `${status[0].toUpperCase()}${status.slice(1)} request`;
}

function RequestCard({ request, selected, onSelect }: { request: WebsiteBookingRequest; selected: boolean; onSelect: () => void }) {
  return (
    <button type="button" onClick={onSelect} aria-pressed={selected} className={`w-full rounded-xl p-3 text-left font-montserrat transition-colors ${selected ? "bg-[#344b38] text-white" : request.status === "pending" ? "bg-[#f1e7d6] text-[#594c38] hover:bg-[#eadcc5]" : request.status === "cancelled" ? "bg-[#eceae6] text-[#66655f] hover:bg-[#e2dfd9]" : "bg-[#e5ece2] text-[#344b38] hover:bg-[#dae5d7]"}`}>
      <span className="block text-[10px] font-semibold">{request.first_name} {request.last_name}</span>
      <span className="mt-1 block text-[9px]">Requested {requestedTime(request.preferred_time) ?? "time unavailable"}</span>
      <span className="mt-1 block truncate text-[8px] opacity-75">{statusLabel(request.status)}</span>
    </button>
  );
}

export default function WebsiteRequestsCalendar() {
  const appointmentsHref = clinicWorkspaceHref("/admin/appointments?source=requests", usePathname());
  const [cursor, setCursor] = useState(() => fromKey(today));
  const [view, setView] = useState<View>("week");
  const [status, setStatus] = useState<BookingStatus | "all">("confirmed");
  const [requests, setRequests] = useState<WebsiteBookingRequest[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [state, setState] = useState<LoadState>("loading");
  const [error, setError] = useState("");
  const [truncated, setTruncated] = useState(false);
  const requestNumber = useRef(0);
  const range = useMemo(() => visibleRange(cursor, view), [cursor, view]);

  const load = useCallback(async () => {
    const current = ++requestNumber.current;
    setState("loading");
    setError("");
    try {
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
      if (!url || !key) throw new Error("Supabase settings are missing.");
      const client = createClient(url, key);
      const { data: { session } } = await client.auth.getSession();
      if (current !== requestNumber.current) return;
      if (!session?.access_token) { setRequests([]); setSelectedId(null); setState("locked"); return; }
      const params = new URLSearchParams(range);
      const response = await fetch(`/api/admin/booking-requests?${params}`, {
        headers: { Authorization: `Bearer ${session.access_token}` }, cache: "no-store",
      });
      if (current !== requestNumber.current) return;
      if (response.status === 401) { setRequests([]); setSelectedId(null); setState("locked"); return; }
      if (!response.ok) throw new Error("Could not load website requests.");
      const result = await response.json() as { requests?: WebsiteBookingRequest[]; truncated?: boolean };
      if (!Array.isArray(result.requests)) throw new Error("Invalid booking response.");
      if (current !== requestNumber.current) return;
      setRequests(result.requests);
      setTruncated(result.truncated === true);
      setState("ready");
    } catch (cause) {
      if (current !== requestNumber.current) return;
      setState("error");
      setError(cause instanceof Error && cause.message === "Supabase settings are missing."
        ? cause.message : "Could not load website requests. Please try again.");
    }
  }, [range]);

  useEffect(() => {
    let cancelled = false;
    const numberRef = requestNumber;
    queueMicrotask(() => { if (!cancelled) void load(); });
    return () => { cancelled = true; numberRef.current++; };
  }, [load]);

  const visible = useMemo(() => calendarRequests(requests, status), [requests, status]);
  const selected = visible.find((item) => item.id === selectedId) ?? visible[0] ?? null;
  const omitted = requests.length - requests.filter((item) => parseCalendarRange(item.preferred_date, item.preferred_date)).length;

  function move(direction: number) {
    setCursor((current) => {
      const next = new Date(current);
      if (view === "day") next.setDate(next.getDate() + direction);
      if (view === "week") next.setDate(next.getDate() + direction * 7);
      if (view === "month") { next.setDate(1); next.setMonth(next.getMonth() + direction); }
      if (view === "year") { next.setDate(1); next.setFullYear(next.getFullYear() + direction); }
      return next;
    });
  }

  const start = weekStart(cursor);
  const days = view === "day" ? [cursor] : Array.from({ length: 7 }, (_, index) => addDays(start, index));
  const heading = view === "day" ? cursor.toLocaleDateString("en-PH", { dateStyle: "full" })
    : view === "week" ? `${start.toLocaleDateString("en-PH", { month: "long", day: "numeric" })}–${days[6].toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" })}`
      : view === "month" ? cursor.toLocaleDateString("en-PH", { month: "long", year: "numeric" }) : String(cursor.getFullYear());

  return (
    <main className="px-5 pb-16 pt-7 sm:px-8 lg:px-10 lg:pt-10">
      <div className="mx-auto max-w-[1460px]">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-montserrat text-[10px] font-semibold uppercase tracking-[0.2em] text-[#7a8079]">Clinic operations</p>
            <h1 className="font-seasons mt-3 text-[clamp(2.4rem,4vw,3.7rem)] leading-none text-[#2e4433]">Calendar</h1>
            <p className="mt-2 font-montserrat text-[11px] text-[#667068]">Website requests at preferred dates and times. No slot or doctor assignment is confirmed here.</p>
          </div>
        </header>

        <section className="mt-8 overflow-visible rounded-[28px] border border-[#334b39]/8 bg-white/80 shadow-[0_18px_50px_-40px_rgba(35,54,40,0.5)]">
          <div className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" aria-label="Previous" onClick={() => move(-1)} className="grid h-10 w-10 place-items-center rounded-full bg-[#f0f2ec] text-[#405745]"><ChevronLeftIcon className="h-4 w-4" /></button>
              <button type="button" onClick={() => setCursor(fromKey(today))} className="min-h-10 rounded-full bg-[#f0f2ec] px-4 font-montserrat text-[9px] font-bold uppercase text-[#405745]">Today</button>
              <button type="button" aria-label="Next" onClick={() => move(1)} className="grid h-10 w-10 place-items-center rounded-full bg-[#f0f2ec] text-[#405745]"><ChevronRightIcon className="h-4 w-4" /></button>
              <p className="ml-1 font-seasons text-xl text-[#334b38] sm:ml-3 sm:text-2xl">{heading}</p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex rounded-full bg-[#f0f2ec] p-1" role="group" aria-label="Calendar view">
                {(["day", "week", "month", "year"] as const).map((option) => <button key={option} type="button" aria-pressed={view === option} onClick={() => setView(option)} className={`min-h-9 rounded-full px-3 font-montserrat text-[8px] font-bold uppercase ${view === option ? "bg-white text-[#36513c] shadow-sm" : "text-[#858c85]"}`}>{option}</button>)}
              </div>
              <div className="w-48"><AdminSelect label="Request status" value={status} onChange={setStatus} options={statusOptions} /></div>
            </div>
          </div>

          {state === "loading" && <div className="border-t border-[#334b39]/8 bg-[#fbfaf7] p-4"><AdminLoadingCards label="website requests" /></div>}
          {state === "locked" && <div className="border-t border-[#334b39]/8 p-8"><h2 className="font-seasons text-2xl text-[#334b38]">Secure admin access is needed</h2><p className="mt-2 font-montserrat text-xs leading-6 text-[#667068]">Sign in with an authorized Admin or Super Admin account to view website requests.</p></div>}
          {state === "error" && <p role="alert" className="border-t border-[#334b39]/8 p-8 font-montserrat text-xs text-[#8d4a40]">{error} <button type="button" onClick={() => void load()} className="ml-1 min-h-11 rounded px-2 font-semibold underline">Try again</button></p>}
          {state === "ready" && <>
            {truncated && <p role="alert" className="mx-5 mb-4 rounded-xl bg-[#f3eadb] p-4 font-montserrat text-[10px] text-[#765c37]">More than 1,000 requests match this period. Use a shorter calendar view to see the remaining requests.</p>}
            {omitted > 0 && <p role="alert" className="mx-5 mb-4 rounded-xl bg-[#f3eadb] p-4 font-montserrat text-[10px] text-[#765c37]">Some requests have invalid dates and cannot be placed on the calendar.</p>}
            <div className="grid border-t border-[#334b39]/8 xl:grid-cols-[minmax(0,1fr)_320px]">
              <div className="min-w-0 overflow-x-auto bg-[#fbfaf7] xl:rounded-bl-[28px]">
                {(view === "day" || view === "week") && <div className={`grid gap-2 p-4 ${view === "week" ? "min-w-[760px] grid-cols-7" : "grid-cols-1"}`}>
                  {days.map((day) => <div key={dateKey(day)} className="min-h-52 rounded-2xl bg-white p-3">
                    <p className="font-montserrat text-[9px] font-semibold uppercase text-[#7a8079]">{day.toLocaleDateString("en-PH", { weekday: "short", month: "short", day: "numeric" })}</p>
                    <div className="mt-3 space-y-2">{visible.filter((item) => item.preferred_date === dateKey(day)).map((item) => <RequestCard key={item.id} request={item} selected={selected?.id === item.id} onSelect={() => setSelectedId(item.id)} />)}</div>
                  </div>)}
                </div>}
                {view === "month" && <div className="grid min-w-[760px] grid-cols-7 gap-1.5 p-4">
                  {Array.from({ length: 42 }, (_, index) => {
                    const day = addDays(fromKey(range.from), index);
                    const matches = visible.filter((item) => item.preferred_date === dateKey(day));
                    return <div key={dateKey(day)} className={`min-h-28 rounded-xl p-2 ${day.getMonth() === cursor.getMonth() ? "bg-white" : "bg-[#f0efe9]/60"}`}>
                      <button type="button" onClick={() => { setCursor(day); setView("day"); }} className="font-seasons text-lg text-[#334b38]">{day.getDate()}</button>
                      <div className="mt-1 space-y-1">{matches.slice(0, 2).map((item) => <RequestCard key={item.id} request={item} selected={selected?.id === item.id} onSelect={() => setSelectedId(item.id)} />)}{matches.length > 2 && <p className="font-montserrat text-[8px] text-[#667068]">+{matches.length - 2} more</p>}</div>
                    </div>;
                  })}
                </div>}
                {view === "year" && <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
                  {Array.from({ length: 12 }, (_, month) => {
                    const count = visible.filter((item) => Number(item.preferred_date.slice(5, 7)) === month + 1).length;
                    return <button key={month} type="button" onClick={() => { setCursor(new Date(cursor.getFullYear(), month, 1, 12)); setView("month"); }} className="min-h-28 rounded-[20px] bg-white p-5 text-left hover:bg-[#f0f2ec]"><span className="block font-seasons text-2xl text-[#334b38]">{new Date(cursor.getFullYear(), month, 1).toLocaleDateString("en-PH", { month: "long" })}</span><span className="mt-2 block font-montserrat text-[10px] text-[#667068]">{count} {status === "all" ? "requests" : `${status} requests`}</span></button>;
                  })}
                </div>}
                {visible.length === 0 && <p className="px-6 pb-6 font-montserrat text-xs text-[#667068]">No {status === "all" ? "website requests" : `${status} requests`} in this period.</p>}
              </div>
              <aside className="bg-[#f4f1e9] p-5 sm:p-6 xl:rounded-br-[28px]">
                <p className="font-montserrat text-[8px] font-bold uppercase tracking-[0.14em] text-[#8b918b]">Selected request</p>
                {selected ? <div className="mt-5 space-y-4">
                  <div className="rounded-[22px] bg-[#344b38] p-5 text-white"><p className="font-seasons text-2xl">{selected.first_name} {selected.last_name}</p><p className="mt-2 font-montserrat text-[9px] text-white/70">{statusLabel(selected.status)}</p><p className="mt-5 font-seasons text-xl">Requested {requestedTime(selected.preferred_time) ?? "time unavailable"}</p><p className="mt-1 font-montserrat text-[9px] text-white/70">{selected.preferred_date}</p></div>
                  <dl className="space-y-2 font-montserrat text-[10px] text-[#405047]"><div><dt className="text-[#7a8079]">Request ID</dt><dd className="break-all">{selected.id}</dd></div><div><dt className="text-[#7a8079]">Service</dt><dd>{selected.treatment || (selected.appointment_type === "consultation" ? "Consultation" : "Not specified")}</dd></div><div><dt className="text-[#7a8079]">Preferred doctor</dt><dd>{selected.preferred_doctor || "Not specified"}</dd></div><div><dt className="text-[#7a8079]">Status</dt><dd>{statusLabel(selected.status)}</dd></div></dl>
                  <Link href={appointmentsHref} className="flex min-h-11 items-center justify-center rounded-full bg-white/80 px-4 font-montserrat text-[9px] font-semibold text-[#3f5844]">Manage in Website requests</Link>
                </div> : <p className="mt-5 font-montserrat text-[10px] text-[#8a9089]">Select a request from the calendar.</p>}
              </aside>
            </div>
          </>}
        </section>
      </div>
    </main>
  );
}
