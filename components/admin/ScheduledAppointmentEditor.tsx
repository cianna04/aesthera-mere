"use client";

import { useEffect, useRef, useState } from "react";
import { adminRequestHeaders } from "@/lib/admin-client-access";
import type { WebsiteBookingRequest } from "@/lib/admin-booking-requests";
import { preferredTime24 } from "@/lib/admin-calendar-requests";
import { APPOINTMENTS_CHANGE_EVENT } from "@/lib/appointment-data";
import { scheduledDateManila, scheduledTimeManila, type ScheduledAppointment } from "@/lib/admin-scheduling";

type Doctor = { id: string; name: string };
type Props = { request: WebsiteBookingRequest; appointment: ScheduledAppointment | null; doctors: Doctor[]; onSaved: () => Promise<void> };
const input = "min-h-10 w-full rounded-xl border border-[#334b39]/15 bg-white px-3 font-montserrat text-xs text-[#304534]";

export default function ScheduledAppointmentEditor({ request, appointment, doctors, onSaved }: Props) {
  const [date, setDate] = useState(appointment ? scheduledDateManila(appointment.starts_at) : request.preferred_date);
  const [startTime, setStartTime] = useState(appointment ? scheduledTimeManila(appointment.starts_at) : preferredTime24(request.preferred_time) ?? "");
  const [endTime, setEndTime] = useState(appointment ? scheduledTimeManila(appointment.ends_at) : "");
  const [doctorId, setDoctorId] = useState(appointment?.doctor_id ?? "");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const busyRef = useRef(false);
  const durationMinutes = startTime && endTime
    ? (Number(endTime.slice(0, 2)) * 60 + Number(endTime.slice(3, 5))) -
      (Number(startTime.slice(0, 2)) * 60 + Number(startTime.slice(3, 5))) : 0;

  useEffect(() => {
    queueMicrotask(() => {
      setDate(appointment ? scheduledDateManila(appointment.starts_at) : request.preferred_date);
      setStartTime(appointment ? scheduledTimeManila(appointment.starts_at) : preferredTime24(request.preferred_time) ?? "");
      setEndTime(appointment ? scheduledTimeManila(appointment.ends_at) : "");
      setDoctorId(appointment?.doctor_id ?? "");
    });
  }, [request, appointment]);

  async function send(method: "POST" | "PATCH", body: object) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setNotice("");
    try {
      const headers = await adminRequestHeaders();
      if (!headers) throw new Error("Open local super admin to manage appointments.");
      const response = await fetch("/api/admin/appointments", {
        method, headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "Could not save the appointment.");
      await onSaved();
      window.dispatchEvent(new Event(APPOINTMENTS_CHANGE_EVENT));
      setNotice(method === "POST" ? "Appointment saved. Calendar uses the confirmed schedule." : "Appointment status updated.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not save the appointment.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  if (request.status === "cancelled" || request.status === "completed" || request.status === "no-show") {
    return <p className="mt-5 font-montserrat text-xs">{appointment ? `Scheduled appointment: ${appointment.status}.` : "This request is closed."}</p>;
  }

  return <section className="mt-6 rounded-2xl bg-white p-4" aria-label="Confirmed appointment">
    <h3 className="font-seasons text-xl">{appointment ? "Confirmed schedule" : "Confirm a schedule"}</h3>
    <p className="mt-2 font-montserrat text-[10px] leading-5 text-[#667068]">The requested date is only a starting point. Choose the actual date, doctor, and start and end times before saving. The clinic must verify capacity and suitability.</p>
    {appointment && <p className="mt-2 break-all font-montserrat text-[9px] text-[#667068]">Appointment ID: {appointment.id}</p>}
    <div className="mt-4 grid gap-3 sm:grid-cols-2">
      <label className="font-montserrat text-[10px]">Confirmed date<input className={`${input} mt-1`} type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label>
      <label className="font-montserrat text-[10px]">Assigned doctor<select className={`${input} mt-1`} value={doctorId} onChange={(event) => setDoctorId(event.target.value)}><option value="">Not assigned</option>{doctors.map((doctor) => <option key={doctor.id} value={doctor.id}>{doctor.name}</option>)}</select></label>
      <label className="font-montserrat text-[10px]">Start time<input className={`${input} mt-1`} type="time" value={startTime} onChange={(event) => setStartTime(event.target.value)} /></label>
      <label className="font-montserrat text-[10px]">End time<input className={`${input} mt-1`} type="time" value={endTime} onChange={(event) => setEndTime(event.target.value)} /></label>
    </div>
    <p className="mt-2 font-montserrat text-[10px] text-[#667068]">{durationMinutes > 0 ? `Duration: ${durationMinutes} minutes` : "Enter an end time after the start time."}</p>
    <div className="mt-4 flex flex-wrap gap-2">
      <button type="button" disabled={busy || !date || durationMinutes <= 0 || durationMinutes > 480} onClick={() => void send("POST", { requestId: request.id, doctorId: doctorId || null, date, startTime, endTime, expectedStatus: request.status, expectedUpdatedAt: appointment?.updated_at ?? null })} className="min-h-10 rounded-full bg-[#344b38] px-5 font-montserrat text-[10px] font-semibold text-white disabled:opacity-50">{busy ? "Saving…" : appointment ? "Save schedule" : "Confirm appointment"}</button>
      {appointment?.status === "confirmed" && <>
        <button type="button" disabled={busy} onClick={() => void send("PATCH", { id: appointment.id, status: "completed", expectedStatus: "confirmed", expectedUpdatedAt: appointment.updated_at })} className="min-h-10 rounded-full border border-[#344b38]/20 px-4 font-montserrat text-[10px] disabled:opacity-50">Mark completed</button>
        <button type="button" disabled={busy} onClick={() => void send("PATCH", { id: appointment.id, status: "cancelled", expectedStatus: "confirmed", expectedUpdatedAt: appointment.updated_at })} className="min-h-10 rounded-full border border-[#344b38]/20 px-4 font-montserrat text-[10px] disabled:opacity-50">Cancel appointment</button>
        <button type="button" disabled={busy} onClick={() => void send("PATCH", { id: appointment.id, status: "no-show", expectedStatus: "confirmed", expectedUpdatedAt: appointment.updated_at })} className="min-h-10 rounded-full border border-[#344b38]/20 px-4 font-montserrat text-[10px] disabled:opacity-50">Mark no-show</button>
      </>}
    </div>
    {notice && <p role="status" className="mt-3 font-montserrat text-[10px] leading-5">{notice}</p>}
  </section>;
}
