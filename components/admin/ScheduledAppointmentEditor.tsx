"use client";

import AdminDropdown from "@/components/admin/AdminDropdown";
import styles from "./AdminNativeInput.module.css";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { adminRequestHeaders } from "@/lib/admin-client-access";
import type { WebsiteBookingRequest } from "@/lib/admin-booking-requests";
import { preferredTime24 } from "@/lib/admin-calendar-requests";
import { APPOINTMENTS_CHANGE_EVENT } from "@/lib/appointment-data";
import {
  appointmentActionWindow, appointmentInterval, canTransitionAppointment, doctorHasAppointmentConflict, preferredAppointmentDoctor,
  requiresAppointmentDoctor, rescheduleDraft, scheduledDateManila, scheduledTimeManila, type ScheduledAppointment,
} from "@/lib/admin-scheduling";

export type AppointmentDoctor = { id: string; name: string; short_name?: string; schedule_verified?: boolean };
type Props = {
  request: WebsiteBookingRequest;
  appointment: ScheduledAppointment | null;
  appointments: ScheduledAppointment[];
  doctors: AppointmentDoctor[];
  doctorLedTreatments: string[];
  canSchedule: boolean;
  onSaved: () => Promise<void>;
};

const input = "block min-h-12 w-full min-w-0 max-w-full rounded-xl border border-[#334b39]/20 bg-[#fbfaf6] px-3 py-2 font-montserrat text-base text-[#304534] outline-none focus-visible:ring-2 focus-visible:ring-[#526b56] sm:text-sm";
const action = "inline-flex min-h-11 items-center justify-center rounded-full px-4 py-2 text-center font-montserrat text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-[#526b56] disabled:cursor-wait disabled:opacity-50";

export default function ScheduledAppointmentEditor({ request, appointment, appointments, doctors, doctorLedTreatments, canSchedule, onSaved }: Props) {
  const originalStart = appointment?.starts_at;
  const originalDate = originalStart ? scheduledDateManila(originalStart) : request.preferred_date;
  const originalTime = originalStart ? scheduledTimeManila(originalStart) : preferredTime24(request.preferred_time) ?? "";
  const originalDoctor = appointment ? appointment.doctor_id ?? "" : preferredAppointmentDoctor(request.preferred_doctor, doctors);
  const [date, setDate] = useState(originalDate);
  const [startTime, setStartTime] = useState(originalTime);
  const [doctorId, setDoctorId] = useState(originalDoctor);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [confirmCancellation, setConfirmCancellation] = useState(false);
  const [rescheduling, setRescheduling] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const busyRef = useRef(false);
  const actionsRef = useRef<HTMLDetailsElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      setDate(originalDate);
      setStartTime(originalTime);
      setDoctorId(originalDoctor);
    });
  }, [originalDate, originalTime, originalDoctor]);

  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      if (!actionsRef.current?.contains(event.target as Node)) actionsRef.current?.removeAttribute("open");
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") actionsRef.current?.removeAttribute("open");
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, []);

  const doctorRequired = requiresAppointmentDoctor(request, doctorLedTreatments);
  const selectedDoctor = doctors.find((doctor) => doctor.id === doctorId);
  const interval = appointmentInterval(date, startTime);
  const actionWindow = appointment ? appointmentActionWindow(appointment.starts_at, appointment.ends_at, now) : "upcoming";
  const scheduleChanged = date !== originalDate || startTime !== originalTime || doctorId !== originalDoctor;
  const issue = !canSchedule ? "Scheduling is unavailable. Refresh to try again."
    : appointment && !rescheduling ? "Choose Reschedule from Actions to edit this appointment."
    : appointment && !scheduleChanged ? "Choose a new date, time, or doctor."
    : !date || !startTime ? "Enter a date and start time."
    : !interval ? "Choose a day other than Wednesday and a start time between 11:00 AM and 7:30 PM."
    : Date.parse(interval.startsAt) <= now ? "Choose a future appointment time."
    : doctorRequired && !doctorId ? "Select a doctor for this appointment."
    : doctorId && !selectedDoctor ? "Choose a doctor from the available list."
    : doctorId && interval && doctorHasAppointmentConflict(doctorId, interval, appointments, appointment?.id) ? "That doctor already has an appointment at this time."
    : "";

  async function send(method: "POST" | "PATCH", body: object, pendingCancellation = false) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setNotice(null);
    try {
      const headers = await adminRequestHeaders();
      if (!headers) throw new Error("Your session has expired. Sign in again to manage appointments.");
      const response = await fetch(pendingCancellation ? "/api/admin/booking-requests" : "/api/admin/appointments", {
        method, headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const result = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) throw new Error(result?.error || "Could not save the appointment. Refresh and try again.");
      setConfirmCancellation(false);
      setNotice({ text: method === "POST" ? appointment ? "Appointment rescheduled." : "Appointment confirmed." : pendingCancellation ? "Booking request cancelled." : "Appointment status updated." });
      await onSaved();
      if (method === "POST") setRescheduling(false);
      window.dispatchEvent(new Event(APPOINTMENTS_CHANGE_EVENT));
    } catch (error) {
      setNotice({ text: error instanceof TypeError ? "Could not reach the server. Refresh to check the current status."
        : error instanceof Error ? error.message : "Could not save the appointment.", error: true });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (issue) { setNotice({ text: issue, error: true }); return; }
    void send("POST", { requestId: request.id, doctorId: doctorId || null, date, startTime,
      expectedStatus: request.status, expectedUpdatedAt: appointment?.updated_at ?? null });
  }

  function beginReschedule() {
    if (!appointment || !canSchedule || busy) return;
    const draft = rescheduleDraft(appointment.starts_at);
    setDate(draft.date);
    setStartTime(draft.time);
    setDoctorId(originalDoctor);
    setNotice(null);
    setConfirmCancellation(false);
    setRescheduling(true);
    actionsRef.current?.removeAttribute("open");
    requestAnimationFrame(() => dateRef.current?.focus());
  }

  function cancelReschedule() {
    setDate(originalDate);
    setStartTime(originalTime);
    setDoctorId(originalDoctor);
    setRescheduling(false);
    setNotice(null);
  }

  function transition(status: "completed" | "cancelled" | "no-show") {
    if (appointment?.status !== "confirmed") return;
    if (!canTransitionAppointment(status, actionWindow)) {
      setNotice({ text: "This action is not available at the scheduled time.", error: true });
      return;
    }
    actionsRef.current?.removeAttribute("open");
    void send("PATCH", { id: appointment.id, status, expectedStatus: "confirmed", expectedUpdatedAt: appointment.updated_at });
  }

  const closed = ["cancelled", "completed", "no-show"].includes(request.status);
  const missingAppointment = request.status === "confirmed" && !appointment;
  return <section aria-label={appointment ? "Confirmed schedule" : "Confirm schedule"} className="mt-5 min-w-0 rounded-2xl border border-[#334b39]/10 bg-white p-4 sm:p-5">
    <h3 className="font-seasons text-2xl">{closed ? "Request status" : rescheduling ? "Reschedule appointment" : appointment ? "Confirmed schedule" : "Confirm schedule"}</h3>
    {closed || missingAppointment ? <p className="mt-2 font-montserrat text-sm capitalize text-[#667068]">
      {missingAppointment ? "The confirmed schedule could not be loaded. Refresh to try again." : request.status}
    </p> : <form noValidate onSubmit={save} className="mt-3">
      {appointment && !rescheduling ? <dl className="grid min-w-0 gap-3 sm:grid-cols-2">
        <div className="min-w-0 rounded-xl bg-[#f8f6f0] p-3"><dt className="font-montserrat text-xs text-[#667068]">Date</dt><dd className="mt-1 font-montserrat text-sm font-semibold">{new Date(appointment.starts_at).toLocaleDateString("en-PH", { dateStyle: "medium", timeZone: "Asia/Manila" })}</dd></div>
        <div className="min-w-0 rounded-xl bg-[#f8f6f0] p-3"><dt className="font-montserrat text-xs text-[#667068]">Time</dt><dd className="mt-1 font-montserrat text-sm font-semibold">{new Date(appointment.starts_at).toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila" })}</dd></div>
        <div className="min-w-0 rounded-xl bg-[#f8f6f0] p-3 sm:col-span-2"><dt className="font-montserrat text-xs text-[#667068]">Doctor</dt><dd className="mt-1 font-montserrat text-sm font-semibold">{appointment.doctor_profiles?.name ?? selectedDoctor?.name ?? "Not assigned"}</dd></div>
      </dl> : <fieldset disabled={busy || !canSchedule} className="w-full min-w-0">
        <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="grid min-w-0 grid-cols-1 gap-1 font-montserrat text-xs font-semibold">Date
            <input ref={dateRef} type="date" required min={scheduledDateManila(new Date(now).toISOString())} value={date}
              onChange={(event) => { setDate(event.target.value); setNotice(null); }} className={`${input} ${styles.nativeInput}`} />
          </label>
          <label className="grid min-w-0 grid-cols-1 gap-1 font-montserrat text-xs font-semibold">Start time
            <input type="time" required value={startTime} onChange={(event) => { setStartTime(event.target.value); setNotice(null); }} className={`${input} ${styles.nativeInput}`} />
          </label>
          <label className="col-span-full grid min-w-0 grid-cols-1 gap-1 font-montserrat text-xs font-semibold">
            {doctorRequired ? "Doctor (required)" : "Doctor (optional)"}
            <AdminDropdown required={doctorRequired} value={doctorId} onChange={(event) => { setDoctorId(event.target.value); setNotice(null); }} className={input}>
              <option value="">{doctorRequired ? "Select a doctor" : "No doctor assigned"}</option>
              {doctorId && !selectedDoctor && <option value={doctorId}>Previously assigned doctor</option>}
              {doctors.map((doctor) => <option key={doctor.id} value={doctor.id} disabled={Boolean(interval && doctorHasAppointmentConflict(doctor.id, interval, appointments, appointment?.id))}>{doctor.name}</option>)}
            </AdminDropdown>
          </label>
        </div>
      </fieldset>}
      <div className="mt-4 flex flex-col-reverse flex-wrap gap-2 sm:flex-row sm:justify-end">
        {!appointment && request.status === "pending" && !confirmCancellation && <button type="button" disabled={busy} onClick={() => setConfirmCancellation(true)}
          className={`${action} border border-[#85463a]/25 text-[#85463a] hover:bg-[#fcf3ef]`}>Cancel request</button>}
        {appointment && !rescheduling && !confirmCancellation && actionWindow !== "invalid" && <details ref={actionsRef} className="group relative z-10 min-w-0 font-montserrat text-xs sm:min-w-48">
          <summary onClick={(event) => { if (busy) event.preventDefault(); }} aria-disabled={busy} className="flex min-h-11 cursor-pointer list-none items-center justify-center gap-2 rounded-full border border-[#344b38]/20 bg-white px-5 font-semibold text-[#344b38] transition-all hover:bg-[#f3f5ef] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#526b56] group-open:rounded-t-none group-open:rounded-b-xl group-open:bg-[#fffefa] [&::-webkit-details-marker]:hidden">
            Actions <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180"><path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </summary>
          <div className="absolute bottom-full right-0 -mb-px w-full overflow-hidden rounded-t-xl border border-b-0 border-[#344b38]/20 bg-[#fffefa] p-1 shadow-lg motion-safe:animate-[fadeIn_150ms_ease-out]">
            {appointment?.status === "confirmed" && <button type="button" disabled={busy || !canSchedule} onClick={beginReschedule} className="block min-h-11 w-full rounded-lg px-3 text-left font-semibold text-[#344b38] hover:bg-[#eef1e9] disabled:opacity-50">Reschedule</button>}
            {appointment?.status === "confirmed" && (actionWindow === "ongoing" || actionWindow === "past") && <>
              <button type="button" disabled={busy} onClick={() => transition("completed")} className="block min-h-11 w-full rounded-lg px-3 text-left font-semibold text-[#344b38] hover:bg-[#eef1e9] disabled:opacity-50">Mark completed</button>
              <button type="button" disabled={busy} onClick={() => transition("no-show")} className="block min-h-11 w-full rounded-lg px-3 text-left font-semibold text-[#344b38] hover:bg-[#eef1e9] disabled:opacity-50">Mark no-show</button>
            </>}
            {actionWindow === "upcoming" && <button type="button" disabled={busy} onClick={() => { actionsRef.current?.removeAttribute("open"); setConfirmCancellation(true); }} className="block min-h-11 w-full rounded-lg px-3 text-left font-semibold text-[#85463a] hover:bg-[#fcf3ef] disabled:opacity-50">Cancel appointment</button>}
          </div>
        </details>}
        {rescheduling && <button type="button" disabled={busy} onClick={cancelReschedule} className={`${action} border border-[#344b38]/20 text-[#344b38] hover:bg-[#f3f5ef]`}>Cancel edits</button>}
        {(!appointment || rescheduling) && <button type="submit" disabled={busy || !canSchedule || confirmCancellation}
          className={`${action} bg-[#344b38] text-white hover:bg-[#263d2d]`}>
          {busy ? "Saving…" : appointment ? "Save new schedule" : "Confirm appointment"}
        </button>}
      </div>
    </form>}
    {confirmCancellation && !closed && <div className="mt-3 rounded-xl border border-[#85463a]/20 bg-[#fcf3ef] px-3 py-2">
      <p className="font-montserrat text-xs text-[#85463a]">Cancel this {appointment ? "appointment" : "booking request"}?</p>
      <div className="mt-1 flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => setConfirmCancellation(false)} className={action}>Keep it</button>
        <button type="button" disabled={busy} onClick={() => appointment ? transition("cancelled") : void send("PATCH",
          { id: request.id, expectedStatus: "pending", status: "cancelled" }, true)}
          className={`${action} bg-[#85463a] text-white`}>Yes, cancel</button>
      </div>
    </div>}
    {notice && <p role={notice.error ? "alert" : "status"} className={`mt-3 break-words font-montserrat text-sm leading-5 ${notice.error ? "text-[#85463a]" : "text-[#344b38]"}`}>{notice.text}</p>}
  </section>;
}
