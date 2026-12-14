"use client";

import AdminDropdown from "@/components/admin/AdminDropdown";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeftIcon, ChevronRightIcon } from "@/components/Icons";
import { AdminLoadingCards } from "@/components/admin/AdminLoadingPlaceholders";
import type { WebsiteBookingRequest } from "@/lib/admin-booking-requests";
import { requestedTime } from "@/lib/admin-calendar-requests";
import { adminRequestHeaders } from "@/lib/admin-client-access";
import { clinicWorkspaceHref } from "@/lib/admin-role-access";
import { APPOINTMENTS_CHANGE_EVENT } from "@/lib/appointment-data";
import { scheduledDateManila, type AppointmentStatus, type ScheduledAppointment } from "@/lib/admin-scheduling";

type View = "day" | "week" | "month" | "year";
type LoadState = "loading" | "locked" | "ready" | "error";
const today = scheduledDateManila(new Date().toISOString());
const fromKey = (key: string) => { const [year, month, day] = key.split("-").map(Number); return new Date(year, month - 1, day, 12); };
const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const addDays = (date: Date, days: number) => { const result = new Date(date); result.setDate(result.getDate() + days); return result; };
const weekStart = (date: Date) => addDays(date, -((date.getDay() + 6) % 7));
const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-PH", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit" });

function visibleRange(cursor: Date, view: View) {
  if (view === "day") return { from: dateKey(cursor), to: dateKey(cursor) };
  if (view === "week") { const start = weekStart(cursor); return { from: dateKey(start), to: dateKey(addDays(start, 6)) }; }
  if (view === "month") { const start = weekStart(new Date(cursor.getFullYear(), cursor.getMonth(), 1, 12)); return { from: dateKey(start), to: dateKey(addDays(start, 41)) }; }
  return { from: `${cursor.getFullYear()}-01-01`, to: `${cursor.getFullYear()}-12-31` };
}

export default function ScheduledAppointmentsCalendar() {
  const pathname = usePathname();
  const appointmentsHref = clinicWorkspaceHref("/admin/appointments", pathname);
  const [cursor, setCursor] = useState(() => fromKey(today));
  const [view, setView] = useState<View>("week");
  const [status, setStatus] = useState<AppointmentStatus | "all">("confirmed");
  const [doctorId, setDoctorId] = useState("all");
  const [doctors, setDoctors] = useState<{ id: string; name: string }[]>([]);
  const [appointments, setAppointments] = useState<ScheduledAppointment[]>([]);
  const [pendingRequests, setPendingRequests] = useState<WebsiteBookingRequest[]>([]);
  const [requestsUnavailable, setRequestsUnavailable] = useState(false);
  const [requestsTruncated, setRequestsTruncated] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [state, setState] = useState<LoadState>("loading");
  const [error, setError] = useState("");
  const [truncated, setTruncated] = useState(false);
  const sequence = useRef(0);
  const range = useMemo(() => visibleRange(cursor, view), [cursor, view]);

  const load = useCallback(async () => {
    const current = ++sequence.current;
    setState("loading");
    try {
      const headers = await adminRequestHeaders();
      if (current !== sequence.current) return;
      if (!headers) { setAppointments([]); setPendingRequests([]); setState("locked"); return; }
      const query = new URLSearchParams(range);
      const [response, requestsResponse] = await Promise.all([
        fetch(`/api/admin/appointments?${query}`, { headers, cache: "no-store" }),
        fetch(`/api/admin/booking-requests?${query}`, { headers, cache: "no-store" }),
      ]);
      if (current !== sequence.current) return;
      if (response.status === 401 || requestsResponse.status === 401) {
        setAppointments([]); setPendingRequests([]); setState("locked"); return;
      }
      if (!response.ok) {
        const failure = await response.json().catch(() => null) as { error?: string } | null;
        throw new Error(failure?.error === "The appointments table is not installed in this database yet."
          ? failure.error : "Could not load appointments.");
      }
      const result = await response.json() as { appointments?: ScheduledAppointment[]; doctors?: { id: string; name: string }[]; truncated?: boolean };
      if (!Array.isArray(result.appointments) || !Array.isArray(result.doctors)) throw new Error("Invalid appointment response.");
      setAppointments(result.appointments);
      setDoctors(result.doctors);
      if (requestsResponse.ok) {
        const requests = await requestsResponse.json() as { requests?: WebsiteBookingRequest[]; truncated?: boolean };
        if (!Array.isArray(requests.requests)) throw new Error("Invalid request response.");
        setPendingRequests(requests.requests.filter((request) => request.status === "pending"));
        setRequestsTruncated(requests.truncated === true);
        setRequestsUnavailable(false);
      } else {
        setPendingRequests([]);
        setRequestsTruncated(false);
        setRequestsUnavailable(true);
      }
      setTruncated(result.truncated === true);
      setState("ready");
    } catch (cause) {
      if (current !== sequence.current) return;
      setError(cause instanceof Error && cause.message === "The appointments table is not installed in this database yet."
        ? cause.message : "Could not load appointments. Please try again.");
      setState("error");
    }
  }, [range]);

  useEffect(() => { let active = true; const currentSequence = sequence; queueMicrotask(() => { if (active) void load(); }); return () => { active = false; currentSequence.current++; }; }, [load]);
  useEffect(() => {
    const refresh = () => { void load(); };
    window.addEventListener(APPOINTMENTS_CHANGE_EVENT, refresh);
    return () => window.removeEventListener(APPOINTMENTS_CHANGE_EVENT, refresh);
  }, [load]);

  const visible = useMemo(() => appointments.filter((item) =>
    (status === "all" || item.status === status) && (doctorId === "all" || item.doctor_id === doctorId)), [appointments, status, doctorId]);
  const selected = visible.find((item) => item.id === selectedId) ?? visible[0] ?? null;
  const start = weekStart(cursor);
  const days = view === "day" ? [cursor] : Array.from({ length: 7 }, (_, index) => addDays(start, index));
  const heading = view === "day" ? cursor.toLocaleDateString("en-PH", { dateStyle: "full" }) :
    view === "week" ? `${start.toLocaleDateString("en-PH", { month: "long", day: "numeric" })}–${days[6].toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" })}` :
    view === "month" ? cursor.toLocaleDateString("en-PH", { month: "long", year: "numeric" }) : String(cursor.getFullYear());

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

  function card(item: ScheduledAppointment) {
    return <button key={item.id} type="button" onClick={() => setSelectedId(item.id)} aria-pressed={selected?.id === item.id}
      className={`w-full rounded-xl p-3 text-left font-montserrat transition-colors ${selected?.id === item.id ? "bg-[#344b38] text-white" : "bg-[#e5ece2] text-[#344b38] hover:bg-[#dae5d7]"}`}>
      <strong className="block break-words text-xs">{item.booking_requests?.first_name} {item.booking_requests?.last_name}</strong>
      <span className="mt-1 block text-[9px]">{clock(item.starts_at)}–{clock(item.ends_at)}</span>
      <span className="mt-1 block text-[9px] capitalize opacity-75">{item.status}</span>
    </button>;
  }

  return <main className="px-5 pb-16 pt-7 sm:px-8 lg:px-10 lg:pt-10"><div className="mx-auto max-w-[1460px]">
    <header className="flex flex-wrap items-end justify-between gap-4"><div>
      <p className="font-montserrat text-[10px] font-semibold uppercase tracking-[0.2em] text-[#7a8079]">Clinic operations</p>
      <h1 className="font-seasons mt-3 text-[clamp(2.4rem,4vw,3.7rem)] leading-none text-[#2e4433]">Calendar</h1>
    </div></header>
    <section className="mt-8 overflow-hidden rounded-[28px] border border-[#334b39]/8 bg-white/80 shadow-[0_18px_50px_-40px_rgba(35,54,40,0.5)]">
      <div className="flex flex-wrap items-center justify-between gap-4 p-5"><div className="flex flex-wrap items-center gap-2">
        <button type="button" aria-label="Previous" onClick={() => move(-1)} className="grid h-10 w-10 place-items-center rounded-full bg-[#f0f2ec]"><ChevronLeftIcon className="h-4 w-4" /></button>
        <button type="button" onClick={() => setCursor(fromKey(today))} className="min-h-10 rounded-full bg-[#f0f2ec] px-4 font-montserrat text-[9px] font-bold uppercase">Today</button>
        <button type="button" aria-label="Next" onClick={() => move(1)} className="grid h-10 w-10 place-items-center rounded-full bg-[#f0f2ec]"><ChevronRightIcon className="h-4 w-4" /></button>
        <p className="ml-2 font-seasons text-xl text-[#334b38] sm:text-2xl">{heading}</p>
      </div><div className="flex flex-wrap gap-2"><div className="flex rounded-full bg-[#f0f2ec] p-1" role="group" aria-label="Calendar view">
        {(["day", "week", "month", "year"] as const).map((option) => <button key={option} type="button" aria-pressed={view === option} onClick={() => setView(option)} className={`min-h-9 rounded-full px-3 font-montserrat text-[8px] font-bold uppercase ${view === option ? "bg-white text-[#36513c] shadow-sm" : "text-[#858c85]"}`}>{option}</button>)}
      </div><label className="sr-only" htmlFor="scheduled-status">Appointment status</label><AdminDropdown id="scheduled-status" value={status} onChange={(event) => setStatus(event.target.value as AppointmentStatus | "all")} className="min-h-9 rounded-full bg-[#f0f2ec] px-3 font-montserrat text-[10px] text-[#36513c]"><option value="confirmed">Confirmed</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option><option value="no-show">No-show</option><option value="all">All statuses</option></AdminDropdown><label className="sr-only" htmlFor="scheduled-doctor">Doctor</label><AdminDropdown id="scheduled-doctor" value={doctorId} onChange={(event) => setDoctorId(event.target.value)} className="min-h-9 rounded-full bg-[#f0f2ec] px-3 font-montserrat text-[10px] text-[#36513c]"><option value="all">All doctors</option>{doctors.map((doctor) => <option key={doctor.id} value={doctor.id}>{doctor.name}</option>)}</AdminDropdown></div></div>
      {state === "loading" && <div className="border-t bg-[#fbfaf7] p-4"><AdminLoadingCards label="appointments calendar" /></div>}
      {state === "locked" && <p role="alert" className="border-t p-8 font-montserrat text-xs">An authorized admin session is required to view scheduled appointments. <Link href={`/admin/login?next=${encodeURIComponent(pathname)}`} className="underline">Sign in</Link> to continue.</p>}
      {state === "error" && <p role="alert" className="border-t p-8 font-montserrat text-xs text-[#8d4a40]">{error} <button type="button" onClick={() => void load()} className="ml-1 min-h-11 rounded px-2 font-semibold underline">Try again</button></p>}
      {state === "ready" && <>
        {truncated && <p role="alert" className="m-5 rounded-xl bg-[#f3eadb] p-4 font-montserrat text-xs">More than 1,000 appointments match this period. Use a shorter view.</p>}
        <div className="grid border-t xl:grid-cols-[minmax(0,1fr)_300px]"><div className="min-w-0 bg-[#fbfaf7]">
          {(view === "day" || view === "week") && <div className={`grid min-w-0 gap-2 p-3 sm:p-4 ${view === "week" ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-7" : "grid-cols-1"}`}>{days.map((day) => {
            const matches = visible.filter((item) => scheduledDateManila(item.starts_at) === dateKey(day));
            return <div key={dateKey(day)} className="min-w-0 rounded-2xl bg-white p-3 lg:min-h-40">
              <p className="font-montserrat text-xs font-semibold text-[#566357]">{day.toLocaleDateString("en-PH", { weekday: "short", month: "short", day: "numeric" })}</p>
              {matches.length > 0 ? <div className="mt-2 space-y-2">{matches.map(card)}</div> : <p className="mt-1 font-montserrat text-xs text-[#566357] lg:hidden">No appointments</p>}
            </div>;
          })}</div>}
          {view === "month" && <div className="grid min-w-0 grid-cols-7 gap-1 p-3 sm:p-4">{Array.from({ length: 42 }, (_, index) => {
            const day = addDays(fromKey(range.from), index);
            const matches = visible.filter((item) => scheduledDateManila(item.starts_at) === dateKey(day));
            return <div key={dateKey(day)} className={`min-w-0 rounded-xl lg:min-h-24 lg:p-1 ${day.getMonth() === cursor.getMonth() ? "bg-white" : "bg-[#f0efe9]/60"}`}>
              <button type="button" aria-label={`${day.toLocaleDateString("en-PH", { dateStyle: "full" })}, ${matches.length} appointments`}
                onClick={() => { setCursor(day); setView("day"); }} className="grid min-h-11 w-full min-w-0 place-content-center rounded-xl font-seasons text-lg focus-visible:ring-2 focus-visible:ring-[#526b56]">
                {day.getDate()}{matches.length > 0 && <span aria-hidden="true" className="mx-auto size-1.5 rounded-full bg-[#526b56] lg:hidden" />}
              </button>
              <div className="hidden space-y-1 lg:block">{matches.slice(0, 2).map(card)}{matches.length > 2 && <p className="font-montserrat text-xs">+{matches.length - 2} more</p>}</div>
            </div>;
          })}</div>}
          {view === "year" && <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 12 }, (_, month) => <button key={month} type="button" onClick={() => { setCursor(new Date(cursor.getFullYear(), month, 1, 12)); setView("month"); }} className="min-h-28 rounded-[20px] bg-white p-5 text-left hover:bg-[#f0f2ec]"><span className="block font-seasons text-2xl">{new Date(cursor.getFullYear(), month, 1).toLocaleDateString("en-PH", { month: "long" })}</span><span className="mt-2 block font-montserrat text-[10px]">{visible.filter((item) => Number(scheduledDateManila(item.starts_at).slice(5, 7)) === month + 1).length} appointments</span></button>)}</div>}
          {visible.length === 0 && <p className="px-6 pb-6 font-montserrat text-xs">No {status === "all" ? "" : `${status} `}appointments in this period.</p>}
        </div><aside className="bg-[#f4f1e9] p-5 sm:p-6"><p className="font-montserrat text-[8px] font-bold uppercase tracking-[0.14em] text-[#8b918b]">Selected appointment</p>{selected ? <div className="mt-5 space-y-4"><div className="rounded-[22px] bg-[#344b38] p-5 text-white"><p className="font-seasons text-2xl">{selected.booking_requests?.first_name} {selected.booking_requests?.last_name}</p><p className="mt-2 font-montserrat text-[9px] capitalize">{selected.status}</p><p className="mt-5 font-seasons text-xl">{clock(selected.starts_at)}–{clock(selected.ends_at)}</p><p className="font-montserrat text-[9px]">{scheduledDateManila(selected.starts_at)}</p></div><dl className="space-y-2 font-montserrat text-[10px]"><div><dt>Doctor</dt><dd>{selected.doctor_profiles?.name ?? "Not assigned"}</dd></div><div><dt>Service</dt><dd>{selected.booking_requests?.treatment ?? selected.booking_requests?.appointment_type ?? "Not specified"}</dd></div><div><dt>Request ID</dt><dd className="break-all">{selected.booking_request_id}</dd></div><div><dt>Appointment ID</dt><dd className="break-all">{selected.id}</dd></div></dl><Link href={appointmentsHref} className="flex min-h-11 items-center justify-center rounded-full bg-white/80 px-4 font-montserrat text-[9px] font-semibold">Manage in Appointments</Link></div> : <p className="mt-5 font-montserrat text-xs">Select an appointment.</p>}</aside></div>
      </>}
    </section>
    {state === "ready" && <section className="mt-5 rounded-[24px] border border-[#334b39]/10 bg-white/80 p-5 sm:p-6" aria-label="Pending booking requests">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-seasons text-2xl text-[#2e4433]">Pending requests</h2><p className="mt-1 font-montserrat text-[10px] text-[#667068]">Preferred dates and times are requests, not confirmed calendar slots.</p></div><Link href={appointmentsHref} className="rounded-full bg-[#344b38] px-5 py-3 font-montserrat text-[9px] font-semibold text-white">Review in Appointments</Link></div>
      {requestsUnavailable ? <p role="alert" className="mt-4 font-montserrat text-xs text-[#8d4a40]">Pending requests could not be loaded. Try refreshing.</p> : pendingRequests.length ?
        <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{pendingRequests.map((request) => <article key={request.id} className="rounded-xl bg-[#f5f5ef] p-4"><p className="font-montserrat text-xs font-semibold">{request.first_name} {request.last_name}</p><p className="mt-1 font-montserrat text-[10px] text-[#667068]">Requested: {request.preferred_date} · {requestedTime(request.preferred_time) ?? "Time not specified"}</p><p className="mt-1 break-all font-montserrat text-[9px] text-[#667068]">Request ID: {request.id}</p></article>)}</div> :
        <p className="mt-4 font-montserrat text-xs text-[#667068]">No pending requests for this period.</p>}
      {requestsTruncated && <p role="alert" className="mt-4 font-montserrat text-xs text-[#8d4a40]">More than 1,000 requests match this period. Use a shorter calendar view.</p>}
    </section>}
  </div></main>;
}
