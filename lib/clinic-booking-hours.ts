// Clinic booking hours in Manila time. Appointments last 30 minutes.
export const CLINIC_BOOKING_OPEN_MINUTES = 11 * 60;
export const CLINIC_BOOKING_CLOSE_MINUTES = 20 * 60;

export function isClinicBookingDay(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T12:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date && parsed.getUTCDay() !== 3;
}

export function clinicBookingMinutes(startMinutes: number, durationMinutes = 30) {
  return Number.isFinite(startMinutes) && startMinutes >= CLINIC_BOOKING_OPEN_MINUTES &&
    startMinutes + durationMinutes <= CLINIC_BOOKING_CLOSE_MINUTES;
}

export function clinicBookingTimeLabels() {
  const slots: string[] = [];
  for (let time = CLINIC_BOOKING_OPEN_MINUTES; clinicBookingMinutes(time); time += 30) {
    const hour = Math.floor(time / 60);
    slots.push(`${hour % 12 || 12}:${String(time % 60).padStart(2, "0")} ${hour >= 12 ? "PM" : "AM"}`);
  }
  return slots;
}
