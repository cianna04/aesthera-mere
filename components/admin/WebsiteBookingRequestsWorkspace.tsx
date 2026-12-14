"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import ScheduledAppointmentEditor, { type AppointmentDoctor } from "@/components/admin/ScheduledAppointmentEditor";
import { BOOKING_STATUSES, type BookingStatus, type WebsiteBookingRequest } from "@/lib/admin-booking-requests";
import { BOOKING_REQUEST_VIEWED_EVENT, OPEN_BOOKING_REQUEST_EVENT, requestedTime } from "@/lib/admin-calendar-requests";
import { adminRequestHeaders } from "@/lib/admin-client-access";
import { scheduledDateManila, scheduledTimeManila, type ScheduledAppointment } from "@/lib/admin-scheduling";

type LoadState = "loading" | "locked" | "ready" | "error";
const statusLabels: Record<BookingStatus, string> = {
  pending: "Pending", confirmed: "Confirmed", completed: "Completed", cancelled: "Cancelled", "no-show": "No-show",
};
const statusColors: Record<BookingStatus, string> = {
  pending: "bg-[#f4ead8] text-[#765a30]", confirmed: "bg-[#e5efe4] text-[#354f39]",
  completed: "bg-[#e7ebe2] text-[#455340]", cancelled: "bg-[#f3e6e2] text-[#85463a]", "no-show": "bg-[#eee6da] text-[#735739]",
};
const input = "min-h-12 w-full min-w-0 max-w-full rounded-xl border border-[#334b39]/15 bg-[#fbfaf6] px-3 font-montserrat text-base text-[#304534] focus-visible:ring-2 focus-visible:ring-[#526b56] sm:text-sm";
const focusRing = "outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#526b56]";

function formattedDate(value: string) {
  const date = new Date(`${value}T12:00:00+08:00`);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeZone: "Asia/Manila" }).format(date);
}

function timeLabel(value: string) { return requestedTime(value) ?? "Time not specified"; }

function serviceLabel(request: WebsiteBookingRequest) {
  return request.appointment_type === "consultation"
    ? request.consultation_type === "online" ? "Online consultation" : "In-clinic consultation"
    : request.treatment || "Treatment request";
}

function Status({ value }: { value: BookingStatus }) {
  return <span className={`inline-flex w-fit shrink-0 rounded-full px-2.5 py-1 font-montserrat text-xs font-semibold ${statusColors[value]}`}>{statusLabels[value]}</span>;
}

export default function WebsiteBookingRequestsWorkspace() {
  const pathname = usePathname();
  const linkedRequest = useSearchParams().get("request");
  const [requests, setRequests] = useState<WebsiteBookingRequest[]>([]);
  const [appointments, setAppointments] = useState<ScheduledAppointment[]>([]);
  const [doctors, setDoctors] = useState<AppointmentDoctor[]>([]);
  const [doctorLedTreatments, setDoctorLedTreatments] = useState<string[]>([]);
  const [truncated, setTruncated] = useState(false);
  const [requestsTruncated, setRequestsTruncated] = useState(false);
  const [scheduleError, setScheduleError] = useState(false);
  const [state, setState] = useState<LoadState>("loading");
  const [tab, setTab] = useState<"requests" | "scheduled">("requests");
  const [statusFilter, setStatusFilter] = useState<BookingStatus | "all">("all");
  const [query, setQuery] = useState("");
  const [appointmentQuery, setAppointmentQuery] = useState("");
  const [appointmentStatus, setAppointmentStatus] = useState<"all" | "confirmed" | "completed" | "cancelled" | "no-show">("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [linkedRequestMissing, setLinkedRequestMissing] = useState(false);
  const lastLinkedRequest = useRef<string | null>(null);
  const detailsHeading = useRef<HTMLHeadingElement>(null);
  const requestsHeading = useRef<HTMLHeadingElement>(null);
  const loadVersion = useRef(0);

  const load = useCallback(async (silent = false) => {
    const version = ++loadVersion.current;
    if (!silent) setState("loading");
    function lock() {
      setRequests([]);
      setAppointments([]);
      setSelectedId(null);
      setState("locked");
    }
    try {
      const authHeaders = await adminRequestHeaders();
      if (version !== loadVersion.current) return;
      if (!authHeaders) { lock(); return; }

      const [response, appointmentsResponse] = await Promise.all([
        fetch("/api/admin/booking-requests", { headers: authHeaders, cache: "no-store" }),
        fetch("/api/admin/appointments", { headers: authHeaders, cache: "no-store" }).catch(() => null),
      ]);
      if (version !== loadVersion.current) return;
      if ([401, 403].includes(response.status) || (appointmentsResponse && [401, 403].includes(appointmentsResponse.status))) { lock(); return; }
      if (!response.ok) throw new Error("Booking requests unavailable");
      const result = await response.json() as { requests: WebsiteBookingRequest[]; truncated?: boolean };
      if (!Array.isArray(result.requests)) throw new Error("Invalid booking response");
      const scheduled = appointmentsResponse?.ok
        ? await appointmentsResponse.json().catch(() => null) as { appointments: ScheduledAppointment[];
          doctors: AppointmentDoctor[]; doctorLedTreatments?: string[]; truncated?: boolean } | null
        : null;
      const scheduleAvailable = scheduled && Array.isArray(scheduled.appointments) && Array.isArray(scheduled.doctors);
      if (version !== loadVersion.current) return;
      setRequests(result.requests);
      setRequestsTruncated(result.truncated === true);
      setAppointments(scheduleAvailable ? scheduled.appointments : []);
      setDoctors(scheduleAvailable ? scheduled.doctors : []);
      setDoctorLedTreatments(scheduleAvailable ? scheduled.doctorLedTreatments ?? [] : []);
      setTruncated(Boolean(scheduleAvailable && scheduled.truncated === true));
      setScheduleError(!scheduleAvailable);
      setSelectedId((current) => current && result.requests.some((item) => item.id === current) ? current : result.requests[0]?.id ?? null);
      setState("ready");
    } catch {
      if (version === loadVersion.current) setState("error");
    }
  }, []);

  useEffect(() => { queueMicrotask(() => { void load(); }); }, [load]);

  useEffect(() => {
    const reload = () => { if (document.visibilityState === "visible") void load(true); };
    document.addEventListener("visibilitychange", reload);
    return () => document.removeEventListener("visibilitychange", reload);
  }, [load]);

  const openLinkedRequest = useCallback((id: string) => {
    const exists = requests.some((request) => request.id === id);
    setLinkedRequestMissing(!exists);
    if (!exists) return;
    setStatusFilter("all");
    setQuery("");
    setTab("requests");
    setSelectedId(id);
    setDetailsOpen(true);
    window.dispatchEvent(new CustomEvent(BOOKING_REQUEST_VIEWED_EVENT, { detail: id }));
    requestAnimationFrame(() => detailsHeading.current?.focus());
  }, [requests]);

  useEffect(() => {
    const open = (event: Event) => {
      if (event instanceof CustomEvent && typeof event.detail === "string") openLinkedRequest(event.detail);
    };
    window.addEventListener(OPEN_BOOKING_REQUEST_EVENT, open);
    return () => window.removeEventListener(OPEN_BOOKING_REQUEST_EVENT, open);
  }, [openLinkedRequest]);

  useEffect(() => {
    if (!linkedRequest) { lastLinkedRequest.current = null; return; }
    if (state !== "ready" || linkedRequest === lastLinkedRequest.current) return;
    lastLinkedRequest.current = linkedRequest;
    queueMicrotask(() => openLinkedRequest(linkedRequest));
  }, [linkedRequest, openLinkedRequest, state]);

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    return requests.filter((item) =>
      (statusFilter === "all" || item.status === statusFilter) &&
      (!term || [item.id, `${item.first_name} ${item.last_name}`, item.email, item.phone, item.treatment ?? "", item.preferred_doctor ?? ""]
        .some((value) => value.toLowerCase().includes(term))));
  }, [requests, query, statusFilter]);
  const selected = visible.find((item) => item.id === selectedId) ?? visible[0] ?? null;
  const selectedAppointment = selected ? appointments.find((item) => item.booking_request_id === selected.id) ?? null : null;
  const visibleAppointments = useMemo(() => appointments.filter((item) =>
    (appointmentStatus === "all" || item.status === appointmentStatus) &&
    (!appointmentQuery.trim() || [item.booking_requests?.first_name, item.booking_requests?.last_name,
      item.booking_requests?.treatment, item.doctor_profiles?.name, item.booking_request_id]
      .some((value) => value?.toLowerCase().includes(appointmentQuery.trim().toLowerCase())))),
  [appointments, appointmentQuery, appointmentStatus]);
  const pending = requests.filter((item) => item.status === "pending").length;
  const confirmed = requests.filter((item) => item.status === "confirmed").length;

  function openRequest(id: string) {
    if (tab === "scheduled") { setStatusFilter("all"); setQuery(""); }
    setTab("requests");
    setSelectedId(id);
    setDetailsOpen(true);
    window.dispatchEvent(new CustomEvent(BOOKING_REQUEST_VIEWED_EVENT, { detail: id }));
    setLinkedRequestMissing(false);
    requestAnimationFrame(() => detailsHeading.current?.focus());
  }

  function showRequests() {
    setTab("requests");
    setDetailsOpen(false);
    requestAnimationFrame(() => requestsHeading.current?.focus());
  }

  return <main className="min-w-0 px-4 pb-16 pt-6 text-[#304534] sm:px-8 lg:px-10 lg:pt-10">
    <div className="mx-auto max-w-[1460px]">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-seasons text-[clamp(2.2rem,4vw,3.7rem)] leading-tight">Appointments</h1>
      </header>
      {state === "loading" && <p role="status" className="mt-5 rounded-2xl bg-white/75 p-5 font-montserrat text-sm">Loading appointments…</p>}
      {state === "locked" && <section className="mt-5 rounded-2xl border border-[#80755F]/20 bg-[#F7F2E8] p-5">
        <h2 className="font-seasons text-2xl">Sign in to view bookings</h2>
        <Link href={pathname.startsWith("/superadmin") ? "/superadmin/login" : "/admin/login"} className="mt-2 inline-flex min-h-11 items-center font-montserrat text-sm underline">Sign in</Link>
      </section>}
      {state === "error" && <div role="alert" className="mt-5 rounded-2xl bg-[#f7e9e5] p-4 font-montserrat text-sm text-[#85463a]">
        Could not load booking requests. <button type="button" onClick={() => void load()} className="min-h-11 px-2 font-semibold underline">Try again</button>
      </div>}
      {state === "ready" && <>
        {linkedRequestMissing && <p role="status" className="mt-4 rounded-xl bg-[#f4ead8] p-3 font-montserrat text-sm">This booking request could not be found in the current list.</p>}
        {scheduleError && <div role="alert" className="mt-4 rounded-xl bg-[#f4ead8] px-3 py-1 font-montserrat text-sm">
          Scheduled appointments are unavailable. <button type="button" onClick={() => void load(true)} className="min-h-11 px-2 font-semibold underline">Try again</button>
        </div>}
        <section aria-label="Request summary" className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
          {[[requests.length, "Requests"], [pending, "Pending"], [confirmed, "Confirmed"]].map(([value, label]) => <article key={label} className="min-w-0 rounded-2xl border border-[#334b39]/10 bg-white/75 px-3 py-2.5 sm:p-4">
            <p className="font-seasons text-2xl leading-tight sm:text-3xl">{value}</p>
            <p className="mt-1 font-montserrat text-xs text-[#566357]">{label}</p>
          </article>)}
        </section>

        <div aria-label="Appointment views" className="mt-4 grid grid-cols-2 gap-1 rounded-full border border-[#334b39]/10 bg-[#f0efe8] p-1 sm:inline-grid">
          <button type="button" aria-pressed={tab === "requests"} onClick={showRequests}
            className={`min-h-11 rounded-full px-5 font-montserrat text-xs font-semibold ${tab === "requests" ? "bg-[#344b38] text-white" : ""} ${focusRing}`}>Booking requests</button>
          <button type="button" aria-pressed={tab === "scheduled"} onClick={() => { setTab("scheduled"); setDetailsOpen(false); }}
            className={`min-h-11 rounded-full px-5 font-montserrat text-xs font-semibold ${tab === "scheduled" ? "bg-[#344b38] text-white" : ""} ${focusRing}`}>Scheduled</button>
        </div>

        {tab === "scheduled" ? <section className="mt-4 min-w-0 rounded-2xl border border-[#334b39]/10 bg-white/75 p-4 sm:p-5" aria-label="Scheduled appointments">
          <h2 className="font-seasons text-2xl">Scheduled appointments</h2>
          {truncated && <p className="mt-2 font-montserrat text-xs">Showing the latest 1,000 appointments. Use Calendar for older dates.</p>}
          <div className="mt-3 grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_10rem]">
            <input type="search" aria-label="Search scheduled appointments" value={appointmentQuery} onChange={(event) => setAppointmentQuery(event.target.value)} placeholder="Search scheduled appointments" className={input} />
            <select aria-label="Filter appointment status" value={appointmentStatus} onChange={(event) => setAppointmentStatus(event.target.value as typeof appointmentStatus)} className={input}>
              <option value="all">All statuses</option>
              {(["confirmed", "completed", "cancelled", "no-show"] as const).map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}
            </select>
          </div>
          <div className="mt-3 grid min-w-0 gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {visibleAppointments.map((appointment) => <button key={appointment.id} type="button" disabled={!requests.some((item) => item.id === appointment.booking_request_id)}
              onClick={() => openRequest(appointment.booking_request_id)}
              className={`min-w-0 rounded-xl bg-[#f5f5ef] p-3 text-left hover:bg-[#e9eee5] disabled:opacity-60 ${focusRing}`}>
              <span className="flex items-start justify-between gap-2">
                <strong className="min-w-0 break-words font-montserrat text-sm">{appointment.booking_requests?.first_name} {appointment.booking_requests?.last_name}</strong>
                <Status value={appointment.status} />
              </span>
              <span className="mt-1 block break-words font-montserrat text-xs">{formattedDate(scheduledDateManila(appointment.starts_at))} · {timeLabel(scheduledTimeManila(appointment.starts_at))}</span>
              <span className="mt-1 block break-words font-montserrat text-xs text-[#566357]">{appointment.doctor_profiles?.name ?? "Doctor not assigned"}</span>
            </button>)}
            {!visibleAppointments.length && <p className="py-4 font-montserrat text-sm text-[#566357]">No matching appointments.</p>}
          </div>
        </section> : <section className="mt-4 min-w-0 rounded-2xl border border-[#334b39]/10 bg-white/75 xl:grid xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <div className={`${detailsOpen ? "hidden xl:block" : ""} min-w-0`}>
            <div className="border-b border-[#334b39]/10 p-4 sm:p-5">
              <h2 ref={requestsHeading} tabIndex={-1} className="scroll-mt-28 font-seasons text-2xl outline-none">Booking requests</h2>
              {requestsTruncated && <p className="mt-1 font-montserrat text-xs">Showing the latest 1,000 requests.</p>}
              <div className="mt-3 grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_9.5rem]">
                <input type="search" aria-label="Search booking requests" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search bookings" className={input} />
                <select aria-label="Filter booking status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)} className={input}>
                  <option value="all">All statuses</option>
                  {BOOKING_STATUSES.map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}
                </select>
              </div>
            </div>
            <div className="scrollbar-hidden divide-y divide-[#334b39]/10 xl:max-h-[680px] xl:overflow-y-auto">
              {visible.map((item) => <button type="button" key={item.id} onClick={() => openRequest(item.id)}
                aria-pressed={selected?.id === item.id} className={`block min-h-16 w-full min-w-0 px-4 py-3 text-left hover:bg-[#f4f5ee] sm:px-5 ${focusRing} ${selected?.id === item.id ? "xl:bg-[#eef2eb]" : ""}`}>
                <span className="flex min-w-0 items-start justify-between gap-2">
                  <strong className="min-w-0 break-words font-montserrat text-sm">{item.first_name} {item.last_name}</strong>
                  <Status value={item.status} />
                </span>
                <span className="mt-1 block break-words font-montserrat text-xs text-[#566357]">{serviceLabel(item)}</span>
                <span className="mt-1 block font-montserrat text-xs text-[#566357]">{formattedDate(item.preferred_date)} · {timeLabel(item.preferred_time)}</span>
              </button>)}
              {!visible.length && <p className="p-5 font-montserrat text-sm text-[#566357]">{requests.length ? "No requests match your filters." : "No website booking requests yet."}</p>}
            </div>
          </div>
          <aside className={`${detailsOpen ? "" : "hidden xl:block"} min-w-0 rounded-2xl bg-[#f8f6f0] p-4 sm:p-5 xl:rounded-l-none xl:border-l xl:border-[#334b39]/10`}>
            <button type="button" onClick={showRequests} className={`mb-2 min-h-11 rounded-full border border-[#334b39]/15 px-3 font-montserrat text-xs font-semibold xl:hidden ${focusRing}`}>← Back to requests</button>
            {selected ? <>
              <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 ref={detailsHeading} tabIndex={-1} className="scroll-mt-28 break-words font-seasons text-3xl outline-none">{selected.first_name} {selected.last_name}</h2>
                  <p className="mt-1 break-words font-montserrat text-sm text-[#566357]">{serviceLabel(selected)}</p>
                </div>
                <Status value={selected.status} />
              </div>
              <dl aria-label="Request details" className="mt-3 grid min-w-0 grid-cols-2 gap-2 font-montserrat text-xs">
                <div className="min-w-0 rounded-xl bg-white/70 p-3"><dt className="text-[#566357]">Preferred schedule</dt><dd className="mt-1 break-words font-semibold">{formattedDate(selected.preferred_date)} · {timeLabel(selected.preferred_time)}</dd></div>
                <div className="min-w-0 rounded-xl bg-white/70 p-3"><dt className="text-[#566357]">Preferred doctor</dt><dd className="mt-1 break-words font-semibold">{selected.preferred_doctor ?? "No preference"}</dd></div>
              </dl>
              <details className="mt-2 rounded-xl border border-[#334b39]/10 bg-white/70">
                <summary className={`min-h-11 cursor-pointer rounded-xl px-3 py-3 font-montserrat text-xs font-semibold ${focusRing}`}>Contact, notes, and reference</summary>
                <dl className="grid min-w-0 gap-2 px-3 pb-3 font-montserrat text-xs sm:grid-cols-2">
                  <div className="min-w-0"><dt className="text-[#566357]">Phone</dt><dd className="mt-1 break-words">{selected.phone}</dd></div>
                  <div className="min-w-0"><dt className="text-[#566357]">Email</dt><dd className="mt-1 break-all">{selected.email}</dd></div>
                  <div className="min-w-0"><dt className="text-[#566357]">Submitted</dt><dd className="mt-1">{new Date(selected.created_at).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" })}</dd></div>
                  <div className="min-w-0"><dt className="text-[#566357]">Request reference</dt><dd className="mt-1 break-all font-mono">{selected.id}</dd></div>
                  {selected.notes && <div className="col-span-full min-w-0"><dt className="text-[#566357]">Notes</dt><dd className="mt-1 whitespace-pre-wrap break-words">{selected.notes}</dd></div>}
                </dl>
              </details>
              <ScheduledAppointmentEditor key={selected.id} request={selected} appointment={selectedAppointment}
                doctors={doctors} doctorLedTreatments={doctorLedTreatments} canSchedule={!scheduleError} onSaved={() => load(true)} />
            </> : <p className="font-montserrat text-sm text-[#566357]">Select a booking request to view its details.</p>}
          </aside>
        </section>}
      </>}
    </div>
  </main>;
}
