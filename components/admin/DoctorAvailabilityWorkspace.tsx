"use client";

import Image from "next/image";
import styles from "./AdminNativeInput.module.css";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { editableWeeklySchedule, parseDoctorAvailabilityInput } from "@/lib/doctor-availability-input";
import { doctorIsOnLeave, normalizedLeavePeriods } from "@/lib/doctor-leave";
import type { DoctorLeavePeriod, DoctorProfile, DoctorWorkingDay } from "@/types/doctor";

type Props = { initialDoctors: DoctorProfile[] };

function manilaToday() {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export default function DoctorAvailabilityWorkspace({ initialDoctors }: Props) {
  const router = useRouter();
  const [doctors, setDoctors] = useState(initialDoctors);
  const [selectedId, setSelectedId] = useState(initialDoctors[0]?.id ?? "");
  const [workingSchedule, setWorkingSchedule] = useState<DoctorWorkingDay[]>(editableWeeklySchedule(initialDoctors[0]?.weeklySchedule ?? []));
  const [workingHoursEdited, setWorkingHoursEdited] = useState(false);
  const [scheduleVerified, setScheduleVerified] = useState(initialDoctors[0]?.scheduleVerified === true);
  const [leavePeriods, setLeavePeriods] = useState<DoctorLeavePeriod[]>(initialDoctors[0]?.leavePeriods ?? []);
  const [draftStart, setDraftStart] = useState("");
  const [draftEnd, setDraftEnd] = useState("");
  const [calendarMonth, setCalendarMonth] = useState(() => new Date());
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const selected = doctors.find((doctor) => doctor.id === selectedId);
  const today = manilaToday();
  const onLeaveCount = doctors.filter((doctor) => doctorIsOnLeave(doctor, today)).length;
  const availableCount = doctors.length - onLeaveCount;
  const verifiedCount = doctors.filter((doctor) => doctor.scheduleVerified).length;

  function selectDoctor(doctor: DoctorProfile) {
    setSelectedId(doctor.id);
    setWorkingSchedule(editableWeeklySchedule(doctor.weeklySchedule));
    setWorkingHoursEdited(false);
    setScheduleVerified(doctor.scheduleVerified === true);
    setLeavePeriods(doctor.leavePeriods ?? []);
    setDraftStart("");
    setDraftEnd("");
    setNotice("");
  }

  function updateDay(day: string, changes: Partial<DoctorWorkingDay>) {
    setWorkingHoursEdited(true);
    setScheduleVerified(false);
    setWorkingSchedule((current) => current.map((item) => item.day === day ? { ...item, ...changes } : item));
  }

  async function saveAvailability() {
    if (!selected || busy) return;
    if (draftStart) {
      setNotice("Add the selected leave period before saving availability.");
      return;
    }
    const input = parseDoctorAvailabilityInput({
      id: selected.id,
      expectedUpdatedAt: selected.updatedAt,
      weeklySchedule: workingHoursEdited ? workingSchedule : selected.weeklySchedule,
      scheduleVerified,
      leavePeriods,
    });
    if (!input) {
      setNotice("Check working hours and leave periods. Leave periods cannot overlap.");
      return;
    }
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch("/api/admin/doctor-availability", {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input),
      });
      const result = await response.json() as { doctor?: DoctorProfile; error?: string };
      if (!response.ok || !result.doctor) throw new Error(result.error || "Unable to save doctor availability.");
      setDoctors((current) => current.map((doctor) => doctor.id === result.doctor?.id ? result.doctor : doctor));
      setWorkingHoursEdited(false);
      setLeavePeriods(result.doctor.leavePeriods);
      setNotice(`${result.doctor.name}'s availability was saved.`);
      router.refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to save doctor availability.");
    } finally { setBusy(false); }
  }

  function addLeavePeriod() {
    if (!draftStart) return;
    const candidate = { startDate: draftStart, endDate: draftEnd || draftStart };
    const next = normalizedLeavePeriods([...leavePeriods, candidate]);
    if (next.some((period, index) => index > 0 && period.startDate <= next[index - 1].endDate)) {
      setNotice("That leave period overlaps an existing one.");
      return;
    }
    setLeavePeriods(next);
    setDraftStart("");
    setDraftEnd("");
    setNotice("Leave period added. Save availability to apply it to booking.");
  }

  return <main className="min-h-screen bg-[#FFFCF3] px-5 pb-16 pt-7 text-[#4C5534] sm:px-8 lg:px-10 lg:pt-8">
    <div className="mx-auto max-w-[1460px]">
      <header className="rounded-[22px] border border-[#80755F]/15 bg-[#F1EBDD] px-6 py-6 sm:px-8">
        <p className="font-montserrat text-[9px] font-semibold uppercase tracking-[0.18em] text-[#80755F]">Clinic operations</p>
        <h1 className="mt-2 font-seasons text-[clamp(2.2rem,4vw,3.2rem)] leading-none">Doctor Availability</h1>
        <p className="mt-3 max-w-2xl font-montserrat text-[11px] leading-5 text-[#80755F]">Manage working hours and leave used for appointment scheduling.</p>
      </header>
      <section className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Doctor availability summary">
        {[["Total doctors", doctors.length, "bg-[#F7F2E8]"], ["Available today", availableCount, "bg-[#E8EEE3]"], ["On leave today", onLeaveCount, "bg-[#F3EAE3]"], ["Hours verified", verifiedCount, "bg-[#F2F0E8]"]].map(([label, value, color]) => <article key={String(label)} className={`rounded-[18px] border border-[#80755F]/15 px-5 py-4 ${color}`}><p className="font-seasons text-3xl text-[#4C5534]">{value}</p><p className="mt-1 font-montserrat text-[9px] font-semibold uppercase tracking-wide text-[#80755F]">{label}</p></article>)}
      </section>
      <p className="mt-2 font-montserrat text-[9px] text-[#80755F]">Today’s availability reflects recorded leave. Check working hours and booked appointments before confirming a time.</p>
      <div className="mt-5 grid items-start gap-5 xl:grid-cols-[minmax(300px,0.8fr)_minmax(0,1.2fr)]">
      <section aria-label="Doctors" className="overflow-hidden rounded-[24px] border border-[#80755F]/15 bg-[#F3F0E6]">
        <div className="border-b border-[#334B39]/10 px-5 py-5 sm:px-6"><p className="font-montserrat text-[9px] font-semibold uppercase tracking-[0.16em] text-[#80755F]">Schedule overview</p><h2 className="mt-1 font-seasons text-2xl">Doctors</h2><p className="mt-2 font-montserrat text-[10px] text-[#80755F]">Choose a doctor to edit hours and leave.</p></div>
        <div className="divide-y divide-[#334B39]/10">
          {doctors.map((doctor) => {
            const onLeave = doctorIsOnLeave(doctor, today);
            return <button key={doctor.id} type="button" onClick={() => selectDoctor(doctor)} disabled={busy} aria-pressed={selectedId === doctor.id} className={`flex min-h-[88px] w-full items-center gap-3 px-5 py-4 text-left transition-colors disabled:opacity-60 sm:px-6 ${selectedId === doctor.id ? "bg-[#E8EEE3]" : "bg-[#FFFCF3]/65 hover:bg-[#FFFCF3]"}`}>
              <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-2xl bg-[#e9e4d8]">{doctor.image ? <Image src={doctor.image} alt="" fill sizes="56px" className="object-cover" unoptimized={doctor.image.startsWith("data:")} /> : null}</span>
              <span className="min-w-0 flex-1"><span className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="truncate font-montserrat text-[12px] font-semibold">{doctor.name}</span><span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-montserrat text-[8px] font-semibold ${onLeave ? "bg-[#F3EAE3] text-[#8A6653]" : "bg-[#DDE9D9] text-[#4F6442]"}`}><span className="h-1.5 w-1.5 rounded-full bg-current" />{onLeave ? "On leave today" : "Available today"}</span></span><span className="mt-1 block font-montserrat text-[10px] text-[#80755F]">{doctor.scheduleVerified ? "Hours verified" : "Hours not verified"}</span></span>
              <span aria-hidden="true" className="font-seasons text-2xl text-[#80755F]">›</span>
            </button>;
          })}
          {!doctors.length && <p className="p-6 font-montserrat text-xs text-[#80755F]">No published doctors are available.</p>}
        </div>
      </section>
      {selected && <section aria-labelledby="availability-heading" className="overflow-hidden rounded-[24px] border border-[#80755F]/15 bg-white/80 shadow-[0_10px_32px_rgba(51,75,57,0.055)]">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#80755F]/15 bg-[#F7F2E8] px-5 py-6 sm:px-7"><div><p className="font-montserrat text-[9px] font-semibold uppercase tracking-[0.16em] text-[#80755F]">Schedule editor</p><h2 id="availability-heading" className="font-seasons mt-2 text-[1.7rem] leading-tight">{selected.name}</h2><p className="mt-1 font-montserrat text-[10px] text-[#80755F]">Weekly hours and planned leave</p></div><span className={`rounded-full px-3 py-1.5 font-montserrat text-[9px] font-semibold ${scheduleVerified ? "bg-[#E8EEE3] text-[#4F6442]" : "bg-[#F1EBDD] text-[#80755F]"}`}>{scheduleVerified ? "Verified hours" : "Unverified hours"}</span></div>
        <div className="px-5 pb-6 sm:px-7">
        {notice && <p role="status" className="mt-5 rounded-xl bg-[#f5f1e7] px-4 py-3 font-montserrat text-xs text-[#4C5534]">{notice}</p>}
        <div className="mt-7"><h3 className="font-montserrat text-[10px] font-semibold uppercase tracking-[0.12em]">Weekly working hours</h3><p className="mt-2 font-montserrat text-[10px] leading-5 text-[#80755F]">Enable each working day and enter its start and end time.</p>
          <div className="mt-3 divide-y divide-[#334b39]/10 border-y border-[#334b39]/10">{workingSchedule.map((day) => <div key={day.day} className="grid items-center gap-3 py-3 sm:grid-cols-[100px_85px_1fr_1fr]">
            <span className="font-montserrat text-[11px]">{day.day}</span>
            <label className="flex items-center gap-2 font-montserrat text-[9px] text-[#80755F]"><input type="checkbox" checked={day.enabled} onChange={(event) => updateDay(day.day, { enabled: event.target.checked })} className="h-4 w-4 accent-[#4C5534]" /> Working</label>
            <label className="flex min-w-0 items-center gap-2 font-montserrat text-[9px] text-[#80755F]">From <input aria-label={`${day.day} start time`} type="time" disabled={!day.enabled} value={day.startTime} onChange={(event) => updateDay(day.day, { startTime: event.target.value })} className={`${styles.nativeInput} min-h-10 min-w-0 rounded-lg border border-[#334b39]/15 bg-white px-2 text-[11px] disabled:opacity-40`} /></label>
            <label className="flex min-w-0 items-center gap-2 font-montserrat text-[9px] text-[#80755F]">To <input aria-label={`${day.day} end time`} type="time" disabled={!day.enabled} value={day.endTime} onChange={(event) => updateDay(day.day, { endTime: event.target.value })} className={`${styles.nativeInput} min-h-10 min-w-0 rounded-lg border border-[#334b39]/15 bg-white px-2 text-[11px] disabled:opacity-40`} /></label>
          </div>)}</div>
          <label className="mt-4 flex items-start gap-3 rounded-xl bg-[#F5F1E7] p-4 font-montserrat text-[10px] leading-5"><input type="checkbox" checked={scheduleVerified} onChange={(event) => setScheduleVerified(event.target.checked)} className="mt-0.5 h-4 w-4 accent-[#4C5534]" />I have verified these hours. Show doctor-specific preferred times on the public booking form.</label>
        </div>
        <div className="mt-8"><h3 className="font-montserrat text-[10px] font-semibold uppercase tracking-[0.12em]">Leave calendar</h3><p className="mt-2 font-montserrat text-[10px] leading-5 text-[#80755F]">Select a start date and an end date, then add the period. For one day, select it once. Save availability to block booking.</p>
          <div className="mt-4 rounded-2xl border border-[#334b39]/10 bg-[#FFFCF3] p-4 sm:p-5">
            <div className="mb-4 flex items-center justify-between"><button type="button" aria-label="Previous month" onClick={() => setCalendarMonth((month) => new Date(month.getFullYear(), month.getMonth() - 1, 1))} className="grid h-10 w-10 place-items-center rounded-full hover:bg-[#E8EEE3]">‹</button><h4 className="font-montserrat text-xs font-semibold">{calendarMonth.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</h4><button type="button" aria-label="Next month" onClick={() => setCalendarMonth((month) => new Date(month.getFullYear(), month.getMonth() + 1, 1))} className="grid h-10 w-10 place-items-center rounded-full hover:bg-[#E8EEE3]">›</button></div>
            <div className="grid grid-cols-7 gap-1 text-center">{["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((day) => <span key={day} className="py-2 font-montserrat text-[9px] font-semibold text-[#80755F]">{day}</span>)}
              {Array.from({ length: new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1).getDay() }, (_, index) => <span key={`blank-${index}`} />)}
              {Array.from({ length: new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 0).getDate() }, (_, index) => {
                const date = `${calendarMonth.getFullYear()}-${String(calendarMonth.getMonth() + 1).padStart(2, "0")}-${String(index + 1).padStart(2, "0")}`;
                const saved = leavePeriods.some((period) => date >= period.startDate && date <= period.endDate);
                const draft = date === draftStart || date === draftEnd || Boolean(draftStart && draftEnd && date > draftStart && date < draftEnd);
                return <button key={date} type="button" aria-label={`${date}${saved ? ", saved leave" : ""}`} aria-pressed={draft} disabled={saved} onClick={() => {
                  if (date === draftStart) { setDraftStart(""); setDraftEnd(""); }
                  else if (date === draftEnd) setDraftEnd("");
                  else if (!draftStart || draftEnd || date < draftStart) { setDraftStart(date); setDraftEnd(""); }
                  else setDraftEnd(date);
                }} className={`mx-auto grid h-10 w-10 max-w-full place-items-center font-montserrat text-[10px] transition-colors ${draft ? "rounded-full bg-[#4C5534] font-semibold text-white" : saved ? "rounded-lg border border-[#A9C4A1] bg-[#E8EEE3] font-semibold text-[#36513A]" : "rounded-full hover:bg-[#E8EEE3]"}`}>{index + 1}</button>;
              })}</div>
            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 font-montserrat text-[9px] text-[#80755F]"><span className="flex items-center gap-2"><span className="h-4 w-4 rounded-full bg-[#4C5534]" />Selected dates</span><span className="flex items-center gap-2"><span className="h-4 w-4 rounded-md border border-[#A9C4A1] bg-[#E8EEE3]" />Added leave</span></div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#334b39]/10 pt-4"><p className="font-montserrat text-[10px] text-[#80755F]">{draftStart ? `${draftStart} ${draftEnd ? `to ${draftEnd}` : "(one day)"}` : "Select dates on the calendar"}</p><button type="button" onClick={addLeavePeriod} disabled={!draftStart} className="min-h-10 rounded-full border border-[#4C5534]/30 px-4 font-montserrat text-[9px] font-semibold uppercase disabled:opacity-40">Add leave period</button></div>
          </div>
          <div className="mt-4 space-y-2">{leavePeriods.map((period) => <div key={`${period.startDate}-${period.endDate}`} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F5F1E7] px-4 py-3"><span className="font-montserrat text-[11px]">{period.startDate}{period.endDate !== period.startDate ? ` to ${period.endDate}` : ""}</span><button type="button" onClick={() => setLeavePeriods((current) => current.filter((item) => item !== period))} aria-label={`Remove leave ${period.startDate} to ${period.endDate}`} className="font-montserrat text-[9px] font-semibold uppercase text-[#8a5148]">Remove</button></div>)}{!leavePeriods.length && <p className="font-montserrat text-[10px] text-[#80755F]">No leave periods added.</p>}</div>
        </div>
        <div className="mt-7 flex justify-end border-t border-[#334b39]/10 pt-5"><button type="button" onClick={() => void saveAvailability()} disabled={busy} className="min-h-11 rounded-full bg-[#4C5534] px-6 font-montserrat text-[9px] font-semibold uppercase text-white disabled:opacity-50">{busy ? "Saving…" : "Save availability"}</button></div>
        </div>
      </section>}
      </div>
    </div>
  </main>;
}
