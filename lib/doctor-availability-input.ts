import type { DoctorLeavePeriod, DoctorWorkingDay } from "@/types/doctor";

const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const doctorIdPattern = /^[a-z0-9][a-z0-9-]{1,99}$/;

export type DoctorAvailabilityInput = {
  id: string;
  expectedUpdatedAt: string;
  weeklySchedule: DoctorWorkingDay[];
  scheduleVerified: boolean;
  leavePeriods: DoctorLeavePeriod[];
};

function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function parseDoctorAvailabilityInput(value: unknown): DoctorAvailabilityInput | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  if (Object.keys(input).some((key) => !["id", "expectedUpdatedAt", "weeklySchedule", "scheduleVerified", "leavePeriods"].includes(key))) return null;
  if (typeof input.id !== "string" || !doctorIdPattern.test(input.id)) return null;
  if (typeof input.expectedUpdatedAt !== "string" || !Number.isFinite(Date.parse(input.expectedUpdatedAt))) return null;
  if (typeof input.scheduleVerified !== "boolean" || !Array.isArray(input.weeklySchedule) || input.weeklySchedule.length > 7) return null;
  const schedule = input.weeklySchedule as unknown[];
  if (new Set(schedule.map((entry) => (entry as DoctorWorkingDay | null)?.day)).size !== schedule.length) return null;
  if (!schedule.every((entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return false;
    const day = entry as Record<string, unknown>;
    return weekdays.includes(day.day as typeof weekdays[number]) && typeof day.enabled === "boolean" &&
      typeof day.startTime === "string" && typeof day.endTime === "string" &&
      (day.startTime === "" || timePattern.test(day.startTime)) && (day.endTime === "" || timePattern.test(day.endTime)) &&
      (!day.enabled || day.startTime !== "" && day.endTime !== "" && day.endTime > day.startTime);
  })) return null;
  if (input.scheduleVerified && (schedule.length !== 7 || !schedule.some((entry) => (entry as DoctorWorkingDay).enabled))) return null;
  if (!Array.isArray(input.leavePeriods) || input.leavePeriods.length > 100) return null;
  const periods = input.leavePeriods as unknown[];
  if (!periods.every((entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return false;
    const period = entry as Record<string, unknown>;
    return Object.keys(period).every((key) => key === "startDate" || key === "endDate") &&
      validDate(period.startDate) && validDate(period.endDate) && period.startDate <= period.endDate;
  })) return null;
  const ordered = [...periods as DoctorLeavePeriod[]].sort((a, b) => a.startDate.localeCompare(b.startDate));
  if (ordered.some((period, index) => index > 0 && period.startDate <= ordered[index - 1].endDate)) return null;
  return input as DoctorAvailabilityInput;
}

export function editableWeeklySchedule(schedule: DoctorWorkingDay[]): DoctorWorkingDay[] {
  return weekdays.map((day) => {
    const saved = schedule.find((item) => item.day.toLowerCase() === day.toLowerCase());
    return saved ? { ...saved, day } : { day, enabled: false, startTime: "", endTime: "" };
  });
}
