import type { DoctorProfile } from "@/types/doctor";

export type BookingDoctor = Pick<DoctorProfile, "id" | "name" | "shortName" | "weeklySchedule" | "scheduleVerified" | "leaveStartDate" | "leaveEndDate">;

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

/** Preferred 30-minute starts within a doctor's saved working hours. */
export function preferredSlotsForDoctor(date: string, doctor: BookingDoctor) {
  if (!doctor.scheduleVerified) return [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];
  const parsed = new Date(`${date}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) return [];
  if (doctor.leaveStartDate && doctor.leaveEndDate && date >= doctor.leaveStartDate && date <= doctor.leaveEndDate) return [];
  const weekday = new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "UTC" }).format(parsed);
  const workingDay = doctor.weeklySchedule.find((item) => item.day.toLowerCase() === weekday.toLowerCase());
  if (!workingDay?.enabled) return [];
  const start = minutes(workingDay.startTime);
  const end = minutes(workingDay.endTime);
  if (start === null || end === null || end <= start) return [];
  const slots: string[] = [];
  for (let time = Math.ceil(start / 30) * 30; time + 30 <= end; time += 30) {
    slots.push(timeLabel(time));
  }
  return slots;
}
