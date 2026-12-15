import type { DoctorProfile } from "@/types/doctor";
// @ts-expect-error Node's TypeScript test runner requires the explicit extension.
import { doctorIsOnLeave } from "./doctor-leave.ts";
// @ts-expect-error Node's TypeScript test runner requires the explicit extension.
import { clinicBookingMinutes, clinicBookingTimeLabels, isClinicBookingDay } from "./clinic-booking-hours.ts";

export type BookingDoctor = Pick<DoctorProfile, "id" | "name" | "shortName" | "weeklySchedule" | "scheduleVerified" | "leaveStartDate" | "leaveEndDate" | "leavePeriods">;

function timeLabel(totalMinutes: number) {
  const hour = Math.floor(totalMinutes / 60);
  const minute = totalMinutes % 60;
  return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${hour >= 12 ? "PM" : "AM"}`;
}

function minutes(value: string) {
  const match = /^(\d{1,2}):(\d{2})(?: (AM|PM))?$/.exec(value);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (minute > 59 || (match[3] ? hour < 1 || hour > 12 : hour > 23)) return null;
  return (match[3] ? hour % 12 + (match[3] === "PM" ? 12 : 0) : hour) * 60 + minute;
}

/** Verified schedules narrow the clinic hours; unverified schedules use clinic hours. */
export function preferredSlotsForDoctor(date: string, doctor: BookingDoctor) {
  if (!isClinicBookingDay(date)) return [];
  const parsed = new Date(`${date}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) return [];
  if (doctorIsOnLeave(doctor, date)) return [];
  if (!doctor.scheduleVerified) return clinicBookingTimeLabels();
  const weekday = new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "UTC" }).format(parsed);
  const workingDay = doctor.weeklySchedule.find((item) => item.day.toLowerCase() === weekday.toLowerCase());
  if (!workingDay?.enabled) return [];
  const start = minutes(workingDay.startTime);
  const end = minutes(workingDay.endTime);
  if (start === null || end === null || end <= start) return [];
  const slots: string[] = [];
  for (let time = Math.ceil(start / 30) * 30; time + 30 <= end; time += 30) {
    if (!clinicBookingMinutes(time)) continue;
    slots.push(timeLabel(time));
  }
  return slots;
}

/** Expose only open times; appointment and patient details stay on the server. */
export function availableDoctorSlots(date: string, doctor: BookingDoctor, appointments: readonly { starts_at: string; ends_at: string }[]) {
  const dayStart = Date.parse(`${date}T00:00:00+08:00`);
  return preferredSlotsForDoctor(date, doctor).filter((slot) => {
    const startMinutes = minutes(slot);
    if (startMinutes === null) return false;
    const startsAt = dayStart + startMinutes * 60_000;
    const endsAt = startsAt + 30 * 60_000;
    return !appointments.some((appointment) => {
      const occupiedStart = Date.parse(appointment.starts_at);
      const occupiedEnd = Date.parse(appointment.ends_at);
      return Number.isFinite(occupiedStart) && Number.isFinite(occupiedEnd) &&
        startsAt < occupiedEnd && endsAt > occupiedStart;
    });
  });
}

/** Public availability by date and time; values contain doctor IDs only. */
export function doctorSlotsByDate(
  month: string,
  doctors: readonly BookingDoctor[],
  appointments: readonly { doctor_id: string | null; starts_at: string; ends_at: string }[],
) {
  const [year, monthNumber] = month.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const days: Record<string, Record<string, string[]>> = {};
  const occupiedByDoctor = new Map(doctors.map((doctor) => [doctor.id, appointments.filter((item) => item.doctor_id === doctor.id)]));
  for (let day = 1; day <= lastDay; day++) {
    const date = `${month}-${String(day).padStart(2, "0")}`;
    if (!isClinicBookingDay(date)) continue;
    const slots: Record<string, string[]> = {};
    for (const doctor of doctors) {
      for (const slot of availableDoctorSlots(date, doctor, occupiedByDoctor.get(doctor.id) ?? [])) {
        (slots[slot] ??= []).push(doctor.id);
      }
    }
    if (Object.keys(slots).length) days[date] = slots;
  }
  return days;
}
