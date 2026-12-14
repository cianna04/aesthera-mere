export const BOOKING_TIME_SLOTS = [
  "10:00 AM", "10:30 AM", "11:00 AM", "11:30 AM", "1:00 PM", "1:30 PM",
  "2:00 PM", "2:30 PM", "3:00 PM", "3:30 PM", "4:00 PM",
] as const;

export type BookingRequest = {
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  date: string;
  time: string;
  appointmentType: "consultation" | "treatment";
  consultationType: "in-clinic" | "online" | null;
  treatment: string | null;
  doctor: string | null;
  notes: string;
  privacyAccepted: true;
};

function manilaToday(now: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now);
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${value("year")}-${value("month")}-${value("day")}`;
}

export function parseBookingRequest(input: unknown, now = new Date()): BookingRequest | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const value = input as Record<string, unknown>;
  const clean = (key: string, max: number, multiline = false) => {
    const field = value[key];
    if (typeof field !== "string" || field.length > max) return null;
    const normalized = multiline ? field.replace(/\r\n/g, "\n") : field;
    const controlCheck = multiline ? normalized.replace(/\n/g, "") : normalized;
    if (/[\u0000-\u001f\u007f]/.test(controlCheck)) return null;
    return normalized.trim().replace(/ +/g, " ");
  };
  const firstName = clean("firstName", 80);
  const lastName = clean("lastName", 80);
  const phone = clean("phone", 30);
  const email = clean("email", 254);
  const date = clean("date", 10);
  const time = clean("time", 12);
  const notes = clean("notes", 2000, true);
  const doctor = clean("doctor", 80);
  const treatment = clean("treatment", 160);
  if (!firstName || !lastName || !phone || !email || !date || !time || notes === null || doctor === null || treatment === null) return null;
  if (!/^[\p{L}][\p{L} .'-]{0,79}$/u.test(firstName) || !/^[\p{L}][\p{L} .'-]{0,79}$/u.test(lastName)) return null;
  if (!/^\+?[\d ()-]{7,30}$/.test(phone) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const [year, month, day] = date.split("-").map(Number);
  const parsedDate = new Date(Date.UTC(year, month - 1, day));
  if (parsedDate.toISOString().slice(0, 10) !== date || date < manilaToday(now)) return null;
  if (doctor
    ? !/^(?:1[0-2]|[1-9]):(?:00|30) (?:AM|PM)$/.test(time)
    : !BOOKING_TIME_SLOTS.some((slot) => slot === time)) return null;
  if (value.privacyAccepted !== true) return null;
  if (value.appointmentType !== "consultation" && value.appointmentType !== "treatment") return null;
  if (value.appointmentType === "consultation") {
    if (value.consultationType !== "in-clinic" && value.consultationType !== "online") return null;
  } else if (!treatment) return null;
  return {
    firstName, lastName, phone, email: email.toLowerCase(), date, time,
    appointmentType: value.appointmentType,
    consultationType: value.appointmentType === "consultation" ? value.consultationType as "in-clinic" | "online" : null,
    treatment: value.appointmentType === "treatment" ? treatment : null,
    doctor: doctor || null, notes, privacyAccepted: true,
  };
}
