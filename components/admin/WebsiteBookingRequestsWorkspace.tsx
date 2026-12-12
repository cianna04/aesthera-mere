"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { adminRequestHeaders } from "@/lib/admin-client-access";
import { BOOKING_STATUSES, type BookingStatus, type WebsiteBookingRequest } from "@/lib/admin-booking-requests";
import { scheduledDateManila, type ScheduledAppointment } from "@/lib/admin-scheduling";
import { requestedTime } from "@/lib/admin-calendar-requests";
import { APPOINTMENTS_CHANGE_EVENT } from "@/lib/appointment-data";
import ScheduledAppointmentEditor from "@/components/admin/ScheduledAppointmentEditor";

type LoadState = "loading" | "locked" | "ready" | "error";
const statusLabels: Record<BookingStatus, string> = {
  pending: "Pending", confirmed: "Confirmed", completed: "Completed", cancelled: "Cancelled", "no-show": "No-show",
};

function formattedDate(value: string) {
  const date = new Date(`${value}T12:00:00+08:00`);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeZone: "Asia/Manila" }).format(date);
}

function formattedTime(value: string) {
  return requestedTime(value) ?? "Time not specified";
}

export default function WebsiteBookingRequestsWorkspace() {
  const pathname = usePathname();
  const [requests, setRequests] = useState<WebsiteBookingRequest[]>([]);
  const [appointments, setAppointments] = useState<ScheduledAppointment[]>([]);
  const [doctors, setDoctors] = useState<{ id: string; name: string }[]>([]);
  const [truncated, setTruncated] = useState(false);
  const [requestsTruncated, setRequestsTruncated] = useState(false);
  const [scheduleError, setScheduleError] = useState(false);
  const [state, setState] = useState<LoadState>("loading");
  const [message, setMessage] = useState("");
  const [statusFilter, setStatusFilter] = useState<BookingStatus | "all">("all");
  const [query, setQuery] = useState("");
  const [appointmentQuery, setAppointmentQuery] = useState("");
  const [appointmentStatus, setAppointmentStatus] = useState<"all" | "confirmed" | "completed" | "cancelled" | "no-show">("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) setState("loading");
    setMessage("");
    try {
      const authHeaders = await adminRequestHeaders();
      if (!authHeaders) { setRequests([]); setSelectedId(null); setState("locked"); return; }
      const [response, appointmentsResponse] = await Promise.all([
        fetch("/api/admin/booking-requests", { headers: authHeaders, cache: "no-store" }),
        fetch("/api/admin/appointments", { headers: authHeaders, cache: "no-store" }),
      ]);
      if (response.status === 401 || appointmentsResponse.status === 401) { setRequests([]); setAppointments([]); setSelectedId(null); setState("locked"); return; }
      if (!response.ok) throw new Error("Could not load website booking requests.");
      const result = await response.json() as { requests: WebsiteBookingRequest[]; truncated?: boolean };
      if (!Array.isArray(result.requests)) throw new Error("Invalid booking response.");
      const scheduled = appointmentsResponse.ok
        ? await appointmentsResponse.json() as { appointments: ScheduledAppointment[]; doctors: { id: string; name: string }[]; truncated?: boolean }
        : null;
      if (scheduled && (!Array.isArray(scheduled.appointments) || !Array.isArray(scheduled.doctors))) throw new Error("Invalid scheduling response.");
      setRequests(result.requests);
      setRequestsTruncated(result.truncated === true);
      setAppointments(scheduled?.appointments ?? []);
      setDoctors(scheduled?.doctors ?? []);
      setTruncated(scheduled?.truncated === true);
      setScheduleError(!scheduled);
      setSelectedId((current) => current && result.requests.some((item) => item.id === current) ? current : result.requests[0]?.id ?? null);
      setState("ready");
    } catch (error) {
      setState("error");
      setMessage(error instanceof Error && error.message === "Supabase settings are missing."
        ? error.message : "Could not load website booking requests. Please try again.");
    }
  }, []);

  useEffect(() => { queueMicrotask(() => { void load(); }); }, [load]);

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    return requests.filter((item) =>
      (statusFilter === "all" || item.status === statusFilter) &&
      (!term || [item.first_name, item.last_name, item.email, item.phone, item.treatment ?? "", item.preferred_doctor ?? ""].some((value) => value.toLowerCase().includes(term))),
    );
  }, [requests, query, statusFilter]);
  const selected = visible.find((item) => item.id === selectedId) ?? visible[0] ?? null;
  const selectedAppointment = selected ? appointments.find((item) => item.booking_request_id === selected.id) ?? null : null;
  const visibleAppointments = useMemo(() => appointments.filter((item) =>
    (appointmentStatus === "all" || item.status === appointmentStatus) &&
    (!appointmentQuery.trim() || [item.booking_requests?.first_name, item.booking_requests?.last_name,
      item.booking_requests?.treatment, item.doctor_profiles?.name, item.booking_request_id]
      .some((value) => value?.toLowerCase().includes(appointmentQuery.trim().toLowerCase()))),
  ), [appointments, appointmentQuery, appointmentStatus]);
  const pending = requests.filter((item) => item.status === "pending").length;

  async function changeStatus(status: BookingStatus) {
    if (!selected || savingRef.current || selected.status !== "pending" || status !== "cancelled") return;
    savingRef.current = true;
    setSaving(true);
    setMessage("");
    try {
      const authHeaders = await adminRequestHeaders();
      if (!authHeaders) { setRequests([]); setSelectedId(null); setState("locked"); return; }
      const response = await fetch("/api/admin/booking-requests", {
        method: "PATCH",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({ id: selected.id, status, expectedStatus: selected.status }),
      });
      if (response.status === 401) { setRequests([]); setSelectedId(null); setState("locked"); return; }
      if (response.status === 409) { await load(); setMessage("This request changed. Review its latest status before trying again."); return; }
      if (!response.ok) throw new Error("Status update failed.");
      const result = await response.json() as { request: WebsiteBookingRequest };
      if (!result.request || result.request.id !== selected.id || result.request.status !== status) throw new Error("Unexpected status response.");
      setRequests((current) => current.map((item) => item.id === result.request.id ? result.request : item));
      window.dispatchEvent(new Event(APPOINTMENTS_CHANGE_EVENT));
      setMessage(`Request marked ${statusLabels[status].toLowerCase()}.`);
    } catch {
      setMessage("Status could not be saved. Please try again.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return <main className="px-5 pb-16 pt-7 text-[#304534] sm:px-8 lg:px-10 lg:pt-10"><div className="mx-auto max-w-[1460px]">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><p className="font-montserrat text-[10px] font-semibold uppercase tracking-[0.2em] text-[#7a8079]">Clinic operations</p><h1 className="font-seasons mt-3 text-[clamp(2.4rem,4vw,3.7rem)] leading-none">Appointments</h1></div><button type="button" onClick={() => void load()} disabled={state === "loading"} className="min-h-10 rounded-full border border-[#344c38]/20 px-5 font-montserrat text-[9px] font-bold uppercase disabled:opacity-50">Refresh</button></header>
    {state === "loading" && <p role="status" className="mt-8 rounded-2xl bg-white/75 p-6 font-montserrat text-sm">Loading requests…</p>}
    {state === "locked" && <section role="alert" className="mt-8 rounded-2xl border border-[#80755F]/20 bg-[#F7F2E8] p-6"><h2 className="font-seasons text-2xl">Sign in to view bookings</h2><p className="mt-2 max-w-2xl font-montserrat text-xs leading-6 text-[#667068]">An authorized admin session is required to view booking records. <Link href={`/admin/login?next=${encodeURIComponent(pathname)}`} className="underline">Sign in</Link> to continue.</p></section>}
    {state === "error" && <p role="alert" className="mt-8 rounded-2xl border border-[#9a4d42]/20 bg-[#f7e9e5] p-6 font-montserrat text-xs text-[#8d4a40]">{message}</p>}
    {state === "ready" && <>
      {truncated && <p role="alert" className="mt-5 rounded-xl bg-[#f3eadb] p-4 font-montserrat text-xs">More than 1,000 appointments exist. This view shows the latest 1,000; use the calendar date filter for older records.</p>}
      {requestsTruncated && <p role="alert" className="mt-5 rounded-xl bg-[#f3eadb] p-4 font-montserrat text-xs">More than 1,000 requests exist. Older requests are not loaded here.</p>}
      {scheduleError && <p role="alert" className="mt-5 rounded-xl bg-[#f3eadb] p-4 font-montserrat text-xs">Booking requests are available. Confirmed scheduling is waiting for the appointments database migration.</p>}
      <section className="mt-7 rounded-2xl border border-[#334b39]/10 bg-white/75 p-5" aria-label="Scheduled appointments">
        <h2 className="font-seasons text-2xl">Scheduled appointments</h2>
        <div className="mt-4 flex flex-wrap gap-2"><input type="search" aria-label="Search scheduled appointments" value={appointmentQuery} onChange={(event) => setAppointmentQuery(event.target.value)} placeholder="Search patient, service, doctor" className="min-h-10 flex-1 rounded-xl border border-[#334b39]/15 px-3 font-montserrat text-xs" /><select aria-label="Filter appointment status" value={appointmentStatus} onChange={(event) => setAppointmentStatus(event.target.value as typeof appointmentStatus)} className="min-h-10 rounded-xl border border-[#334b39]/15 px-3 font-montserrat text-xs"><option value="all">All statuses</option><option value="confirmed">Confirmed</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option><option value="no-show">No-show</option></select></div>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {visibleAppointments.length ? visibleAppointments.map((appointment) => <button key={appointment.id} type="button" disabled={!requests.some((item) => item.id === appointment.booking_request_id)} onClick={() => { setStatusFilter("all"); setQuery(""); setSelectedId(appointment.booking_request_id); }} className="rounded-xl bg-[#f5f5ef] p-4 text-left hover:bg-[#e9eee5] disabled:cursor-not-allowed disabled:opacity-50">
            <strong className="block font-montserrat text-xs">{appointment.booking_requests?.first_name} {appointment.booking_requests?.last_name}</strong>
            <span className="mt-1 block font-montserrat text-[10px]">{formattedDate(scheduledDateManila(appointment.starts_at))} · {new Date(appointment.starts_at).toLocaleTimeString("en-PH", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit" })}</span>
            <span className="mt-1 block font-montserrat text-[10px]">{appointment.doctor_profiles?.name ?? "Doctor not assigned"} · {appointment.status}</span>
          </button>) : <p className="font-montserrat text-xs text-[#667068]">No matching appointments.</p>}
        </div>
      </section>
      <section aria-label="Request summary" className="mt-7 grid gap-3 sm:grid-cols-3">{[[requests.length, "Total requests"], [pending, "Pending"], [requests.filter((item) => item.status === "confirmed").length, "Confirmed"]].map(([value, label]) => <article key={label} className="rounded-2xl border border-[#334b39]/10 bg-white/75 p-5"><p className="font-seasons text-3xl">{value}</p><p className="mt-1 font-montserrat text-[10px] text-[#667068]">{label}</p></article>)}</section>
      <section className="mt-5 overflow-hidden rounded-2xl border border-[#334b39]/10 bg-white/75"><div className="grid gap-3 border-b border-[#334b39]/10 p-4 sm:grid-cols-[1fr_180px] sm:p-5"><label><span className="sr-only">Search booking requests</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name, contact, treatment, or doctor" className="min-h-11 w-full rounded-xl border border-[#334b39]/15 bg-[#fbfaf6] px-3 font-montserrat text-xs" /></label><label><span className="sr-only">Filter booking status</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as BookingStatus | "all")} className="min-h-11 w-full rounded-xl border border-[#334b39]/15 bg-[#fbfaf6] px-3 font-montserrat text-xs"><option value="all">All statuses</option>{BOOKING_STATUSES.map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}</select></label></div>
        <div className="grid lg:grid-cols-[minmax(0,1fr)_350px]"><div className="max-h-[680px] overflow-y-auto divide-y divide-[#334b39]/10">{visible.length ? visible.map((item) => <button type="button" key={item.id} onClick={() => setSelectedId(item.id)} aria-pressed={selected?.id === item.id} className={`grid w-full gap-2 p-4 text-left hover:bg-[#f4f5ee] sm:grid-cols-[minmax(0,1fr)_160px_90px] sm:items-center sm:p-5 ${selected?.id === item.id ? "bg-[#eef2eb]" : ""}`}><span><strong className="block font-montserrat text-xs">{item.first_name} {item.last_name}</strong><small className="mt-1 block font-montserrat text-[10px] text-[#667068]">{item.appointment_type === "consultation" ? `${item.consultation_type === "online" ? "Online" : "In clinic"} consultation` : item.treatment || "Treatment request"}</small></span><span className="font-montserrat text-[10px] text-[#667068]">{formattedDate(item.preferred_date)}<br />{formattedTime(item.preferred_time)}</span><span className="font-montserrat text-[10px] font-semibold capitalize">{statusLabels[item.status]}</span></button>) : <p className="p-8 font-montserrat text-xs text-[#667068]">{requests.length ? "No requests match your filters." : "No website booking requests yet."}</p>}</div>
          <aside className="border-t border-[#334b39]/10 bg-[#f8f6f0] p-5 lg:border-l lg:border-t-0 sm:p-6">{selected ? <><p className="font-montserrat text-[9px] font-semibold uppercase tracking-widest text-[#667068]">Request details</p><h2 className="font-seasons mt-2 text-2xl">{selected.first_name} {selected.last_name}</h2><p className="mt-1 break-all font-montserrat text-[9px] text-[#667068]">{selected.id}</p><dl className="mt-5 space-y-3 font-montserrat text-[10px]">{[["Submitted", new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" }).format(new Date(selected.created_at))], ["Preferred date", formattedDate(selected.preferred_date)], ["Preferred time", formattedTime(selected.preferred_time)], ["Appointment type", selected.appointment_type], ["Consultation mode", selected.consultation_type ?? "—"], ["Treatment", selected.treatment ?? "—"], ["Preferred doctor", selected.preferred_doctor ?? "—"], ["Phone", selected.phone], ["Email", selected.email], ["Status", statusLabels[selected.status]]].map(([label, value]) => <div key={label} className="grid grid-cols-[105px_1fr] gap-2 border-b border-[#334b39]/10 pb-2"><dt className="text-[#667068]">{label}</dt><dd className="break-words font-medium">{value}</dd></div>)}</dl><div className="mt-5 rounded-xl bg-white p-4"><p className="font-montserrat text-[9px] font-semibold uppercase text-[#667068]">Notes</p><p className="mt-2 whitespace-pre-wrap font-montserrat text-[10px] leading-5">{selected.notes || "No notes provided."}</p></div><div className="mt-5 grid grid-cols-2 gap-2">{selected.status === "pending" && <button type="button" onClick={() => void changeStatus("cancelled")} disabled={saving} className="min-h-10 rounded-full border border-[#344c38]/20 px-3 font-montserrat text-[9px] font-semibold disabled:opacity-50">Cancel request</button>}</div>{message && <p role="status" className="mt-4 font-montserrat text-[10px]">{message}</p>}</> : <p className="font-montserrat text-xs text-[#667068]">Select a request to view details.</p>}</aside></div></section>
      {selected && !scheduleError && <ScheduledAppointmentEditor key={selected.id} request={selected} appointment={selectedAppointment} doctors={doctors} onSaved={() => load(true)} />}
    </>}
  </div></main>;
}
