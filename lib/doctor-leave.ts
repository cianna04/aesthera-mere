import type { DoctorLeavePeriod } from "@/types/doctor";

export type DoctorLeave = {
  leavePeriods?: DoctorLeavePeriod[] | null;
  leaveStartDate?: string | null;
  leaveEndDate?: string | null;
};

export function doctorIsOnLeave(doctor: DoctorLeave, date: string) {
  return Boolean(
    doctor.leavePeriods?.some((period) => date >= period.startDate && date <= period.endDate) ||
    doctor.leaveStartDate && doctor.leaveEndDate && date >= doctor.leaveStartDate && date <= doctor.leaveEndDate
  );
}

export function normalizedLeavePeriods(periods: DoctorLeavePeriod[]) {
  return [...periods].sort((a, b) => a.startDate.localeCompare(b.startDate) || a.endDate.localeCompare(b.endDate));
}

export function missingLeavePeriodsColumn(error: { code?: string; message?: string } | null) {
  return Boolean(error && (error.code === "42703" || error.code === "PGRST204") && error.message?.includes("leave_periods"));
}
