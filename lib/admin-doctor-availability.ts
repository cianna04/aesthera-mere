// @ts-expect-error Node's TypeScript test runner requires the explicit extension.
import { scheduledDateManila, scheduledTimeManila } from "./admin-scheduling.ts";
// @ts-expect-error Node's TypeScript test runner requires the explicit extension.
import { doctorIsOnLeave } from "./doctor-leave.ts";
import type { DoctorLeavePeriod } from "@/types/doctor";

export type SchedulingDoctor = {
  leave_start_date: string | null;
  leave_end_date: string | null;
  leave_periods?: DoctorLeavePeriod[] | null;
  schedule_verified: boolean;
  weekly_schedule: { day: string; enabled: boolean; startTime: string; endTime: string }[];
};

/** Return a specific reason before the database's final conflict-safe RPC. */
export function doctorScheduleError(doctor: SchedulingDoctor, startsAt: string, endsAt: string) {
  const date = scheduledDateManila(startsAt);
  if (doctorIsOnLeave({ leavePeriods: doctor.leave_periods, leaveStartDate: doctor.leave_start_date, leaveEndDate: doctor.leave_end_date }, date)) {
    return "Doctor is on recorded leave";
  }
  if (!doctor.schedule_verified) return null;
  const weekday = new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "Asia/Manila" }).format(new Date(startsAt));
  const day = doctor.weekly_schedule.find((entry) => entry.day.toLowerCase() === weekday.toLowerCase());
  if (!day?.enabled) return "Doctor is not scheduled that day";
  const start = scheduledTimeManila(startsAt);
  const end = scheduledTimeManila(endsAt);
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(day.startTime) ||
      !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(day.endTime) ||
      start < day.startTime || end > day.endTime) return "Outside verified doctor hours";
  return null;
}
