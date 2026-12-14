"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { adminRequestHeaders } from "@/lib/admin-client-access";
import type { WebsiteBookingRequest } from "@/lib/admin-booking-requests";
import { preferredTime24 } from "@/lib/admin-calendar-requests";
import { APPOINTMENTS_CHANGE_EVENT } from "@/lib/appointment-data";
import {
  appointmentInterval, preferredAppointmentDoctor,
  requiresAppointmentDoctor, scheduledDateManila, scheduledTimeManila, type ScheduledAppointment,
} from "@/lib/admin-scheduling";

export type AppointmentDoctor = { id: string; name: string; short_name?: string; schedule_verified?: boolean };
type Props = {
  request: WebsiteBookingRequest;
  appointment: ScheduledAppointment | null;
  doctors: AppointmentDoctor[];
  doctorLedTreatments: string[];
  canSchedule: boolean;
  onSaved: () => Promise<void>;
};

const input = "block min-h-12 w-full min-w-0 max-w-full rounded-xl border border-[#334b39]/20 bg-[#fbfaf6] px-3 py-2 font-montserrat text-base text-[#304534] outline-none focus-visible:ring-2 focus-visible:ring-[#526b56] sm:text-sm";
const action = "inline-flex min-h-11 items-center justify-center rounded-full px-4 py-2 text-center font-montserrat text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-[#526b56] disabled:cursor-wait disabled:opacity-50";

export default function ScheduledAppointmentEditor({ request, appointment, doctors, doctorLedTreatments, canSchedule, onSaved }: Props) {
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
  const [openedAt] = useState(() => Date.now());
  const busyRef = useRef(false);

  useEffect(() => {
    queueMicrotask(() => {
      setDate(originalDate);
      setStartTime(originalTime);
      setDoctorId(originalDoctor);
    });
  }, [originalDate, originalTime, originalDoctor]);

  const doctorRequired = requiresAppointmentDoctor(request, doctorLedTreatments);
  const selectedDoctor = doctors.find((doctor) => doctor.id === doctorId);
  const interval = appointmentInterval(date, startTime);
  const issue = !canSchedule ? "Scheduling is unavailable. Refresh to try again."
    : !date || !startTime ? "Enter a date and start time."
    : !interval ? "Choose a valid start and leave enough time before midnight."
    : Date.parse(interval.startsAt) <= openedAt ? "Choose a future appointment time."
    : doctorRequired && !doctorId ? "Select a doctor for this appointment."
    : doctorId && !selectedDoctor ? "Choose a doctor from the available list."
    : selectedDoctor?.schedule_verified === false ? "Verify this doctor’s working hours or choose another doctor."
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
      setNotice({ text: method === "POST" ? "Schedule saved." : pendingCancellation ? "Booking request cancelled." : "Appointment status updated." });
      await onSaved();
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
    if (interval && Date.parse(interval.startsAt) <= Date.now()) {
      setNotice({ text: "Choose a future appointment time.", error: true });
      return;
    }
    void send("POST", { requestId: request.id, doctorId: doctorId || null, date, startTime,
      expectedStatus: request.status, expectedUpdatedAt: appointment?.updated_at ?? null });
  }

  function transition(status: "completed" | "cancelled" | "no-show") {
    if (appointment?.status !== "confirmed") return;
    void send("PATCH", { id: appointment.id, status, expectedStatus: "confirmed", expectedUpdatedAt: appointment.updated_at });
  }

  const closed = ["cancelled", "completed", "no-show"].includes(request.status);
  const missingAppointment = request.status === "confirmed" && !appointment;
  return <section aria-label={appointment ? "Confirmed schedule" : "Confirm schedule"} className="mt-5 min-w-0 rounded-2xl border border-[#334b39]/10 bg-white p-4 sm:p-5">
    <h3 className="font-seasons text-2xl">{appointment ? "Confirmed schedule" : closed ? "Request status" : "Confirm schedule"}</h3>
    {closed || missingAppointment ? <p className="mt-2 font-montserrat text-sm capitalize text-[#667068]">
      {missingAppointment ? "The confirmed schedule could not be loaded. Refresh to try again." : request.status}
    </p> : <form noValidate onSubmit={save} className="mt-3">
      <fieldset disabled={busy || !canSchedule} className="min-w-0">
        <div className="grid min-w-0 grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] gap-3">
          <label className="grid min-w-0 gap-1 font-montserrat text-xs font-semibold">Date
            <input type="date" required min={scheduledDateManila(new Date(openedAt).toISOString())} value={date}
              onChange={(event) => { setDate(event.target.value); setNotice(null); }} className={input} />
          </label>
          <label className="grid min-w-0 gap-1 font-montserrat text-xs font-semibold">Start time
            <input type="time" required value={startTime} onChange={(event) => { setStartTime(event.target.value); setNotice(null); }} className={input} />
          </label>
          <label className="col-span-full grid min-w-0 gap-1 font-montserrat text-xs font-semibold">
            {doctorRequired ? "Doctor (required)" : "Doctor (optional)"}
            <select required={doctorRequired} value={doctorId} onChange={(event) => { setDoctorId(event.target.value); setNotice(null); }} className={input}>
              <option value="">{doctorRequired ? "Select a doctor" : "No doctor assigned"}</option>
              {doctorId && !selectedDoctor && <option value={doctorId}>Previously assigned doctor</option>}
              {doctors.map((doctor) => <option key={doctor.id} value={doctor.id}>{doctor.name}</option>)}
            </select>
          </label>
        </div>
      </fieldset>
      {issue && notice?.text !== issue && <p id="appointment-schedule-help" className="mt-2 font-montserrat text-xs leading-5 text-[#85463a]">{issue}</p>}
      <div className="mt-4 flex flex-col-reverse flex-wrap gap-2 sm:flex-row sm:justify-end">
        {!confirmCancellation && <button type="button" disabled={busy} onClick={() => setConfirmCancellation(true)}
          className={`${action} border border-[#85463a]/25 text-[#85463a] hover:bg-[#f7e9e5]`}>
          {appointment ? "Cancel appointment" : "Cancel request"}
        </button>}
        <button type="submit" disabled={busy || !canSchedule || confirmCancellation}
          aria-describedby={issue && notice?.text !== issue ? "appointment-schedule-help" : undefined}
          className={`${action} bg-[#344b38] text-white hover:bg-[#263d2d]`}>
          {busy ? "Saving…" : appointment ? "Save schedule" : "Confirm appointment"}
        </button>
      </div>
      {appointment?.status === "confirmed" && !confirmCancellation && <div className="mt-3 flex flex-wrap justify-end gap-2 border-t border-[#334b39]/10 pt-3">
        <button type="button" disabled={busy} onClick={() => transition("completed")} className={`${action} border border-[#344b38]/20`}>Mark completed</button>
        <button type="button" disabled={busy} onClick={() => transition("no-show")} className={`${action} border border-[#344b38]/20`}>Mark no-show</button>
      </div>}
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
