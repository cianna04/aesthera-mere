"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { preferredTime24 } from "@/lib/admin-calendar-requests";
import { clinicWorkspaceHref } from "@/lib/admin-role-access";
import { scheduledDateManila, scheduledTimeManila, type ScheduledAppointment } from "@/lib/admin-scheduling";
import type { WebsiteBookingRequest } from "@/lib/admin-booking-requests";

type Promo = { id: string; title: string; badge: string };
type Props = { treatmentCount: number; categoryCount: number; resultCount: number; promos: Promo[]; promoCount: number };
type Entry = { id: string; date: string; time: string; name: string; service: string; doctor: string; status: string };
const dateKey = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
const timeLabel = (value: string) => {
  if (!value) return "Time pending";
  const [hour, minute] = value.split(":").map(Number);
  return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${hour >= 12 ? "PM" : "AM"}`;
};

export default function OverviewWorkspace({ treatmentCount, categoryCount, resultCount, promos, promoCount }: Props) {
  const pathname = usePathname();
  const appointmentsHref = clinicWorkspaceHref("/admin/appointments", pathname);
  const [appointments, setAppointments] = useState<ScheduledAppointment[]>([]);
  const [requests, setRequests] = useState<WebsiteBookingRequest[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const today = dateKey(new Date());

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const [scheduledResponse, requestsResponse] = await Promise.all([
          fetch("/api/admin/appointments", { cache: "no-store", signal: controller.signal }),
          fetch("/api/admin/booking-requests", { cache: "no-store", signal: controller.signal }),
        ]);
        if (!scheduledResponse.ok || !requestsResponse.ok) throw new Error("The live schedule is unavailable.");
        const scheduled = await scheduledResponse.json() as { appointments?: ScheduledAppointment[]; truncated?: boolean };
        const bookings = await requestsResponse.json() as { requests?: WebsiteBookingRequest[]; truncated?: boolean };
        if (!Array.isArray(scheduled.appointments) || !Array.isArray(bookings.requests) || scheduled.truncated || bookings.truncated) throw new Error("Incomplete schedule response.");
        if (!controller.signal.aborted) {
          setAppointments(scheduled.appointments);
          setRequests(bookings.requests);
          setState("ready");
        }
      } catch { if (!controller.signal.aborted) setState("error"); }
    }
    void load();
    return () => controller.abort();
  }, []);

  const entries = useMemo<Entry[]>(() => [
    ...appointments.map((item) => ({ id: item.id, date: scheduledDateManila(item.starts_at), time: scheduledTimeManila(item.starts_at),
      name: `${item.booking_requests?.first_name ?? ""} ${item.booking_requests?.last_name ?? ""}`.trim() || "Patient",
      service: item.booking_requests?.treatment ?? item.booking_requests?.appointment_type ?? "Appointment",
      doctor: item.doctor_profiles?.name ?? "Not assigned", status: item.status })),
    ...requests.filter((item) => item.status === "pending").map((item) => ({ id: item.id, date: item.preferred_date,
      time: preferredTime24(item.preferred_time) ?? "", name: `${item.first_name} ${item.last_name}`,
      service: item.treatment ?? item.appointment_type, doctor: item.preferred_doctor ?? "No preference", status: "pending request" })),
  ], [appointments, requests]);
  const todayEntries = entries.filter((item) => item.date === today).sort((a, b) => a.time.localeCompare(b.time));
  const monthPatients = new Set(appointments.filter((item) => scheduledDateManila(item.starts_at).startsWith(today.slice(0, 7))).map((item) => item.booking_request_id)).size;
  const weekday = (new Date(`${today}T12:00:00+08:00`).getUTCDay() + 6) % 7;
  const weekStart = new Date(new Date(`${today}T12:00:00+08:00`).getTime() - weekday * 86_400_000);
  const weekDates = Array.from({ length: 7 }, (_, index) => dateKey(new Date(weekStart.getTime() + index * 86_400_000)));
  const weekCounts = weekDates.map((date) => appointments.filter((item) => scheduledDateManila(item.starts_at) === date).length);
  const weekTotal = weekCounts.reduce((sum, count) => sum + count, 0);
  const metrics = [
    ["Today’s schedule", todayEntries.length, "Live", "#appointments"],
    ["Booked patients this month", monthPatients, "Supabase", appointmentsHref],
    ["Treatment catalog", treatmentCount, `${categoryCount} categories`, "#catalog"],
    ["Active promotions", promoCount, "Live", "/promos"],
  ] as const;

  return <main className="px-5 pb-16 pt-7 sm:px-8 lg:px-10 lg:pt-10"><div className="mx-auto max-w-[1460px]">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><p className="font-montserrat text-[10px] font-semibold uppercase tracking-[0.2em] text-[#7a8079]">{new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", dateStyle: "full" }).format(new Date())}</p><h1 className="font-seasons mt-2 text-[clamp(2.25rem,4vw,3.5rem)] text-[#2e4433]">Clinic overview</h1></div><Link href={appointmentsHref} className="rounded-full bg-[#344c38] px-5 py-3 font-montserrat text-[10px] font-semibold uppercase text-white">Manage appointments</Link></header>
    {state === "error" && <p role="alert" className="mt-5 rounded-xl bg-[#f3eadb] p-4 font-montserrat text-xs text-[#8d4a40]">Could not load the live schedule. Open Appointments to retry.</p>}
    <section aria-label="Clinic overview" className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{metrics.map(([label, value, note, href]) => <Link key={label} href={href} className="rounded-[22px] border border-[#334b39]/10 bg-white/75 p-6 shadow-sm"><span className="rounded-full bg-[#edf2ea] px-2.5 py-1 font-montserrat text-[9px] font-bold uppercase text-[#56715b]">{note}</span><p className="font-seasons mt-5 text-[38px] leading-none text-[#2e4433]">{state === "loading" ? "…" : value}</p><p className="mt-2 font-montserrat text-[11px] font-semibold text-[#3f4c42]">{label}</p></Link>)}</section>
    <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(300px,0.85fr)]"><section id="appointments" className="overflow-hidden rounded-[24px] border border-[#334b39]/10 bg-white/80"><div className="flex items-center justify-between border-b border-[#334b39]/8 px-5 py-5 sm:px-6"><div><h2 className="font-seasons text-[25px] text-[#2e4433]">Today’s appointments</h2><p className="mt-2 font-montserrat text-[9px] uppercase tracking-[0.13em] text-[#8a9089]">{todayEntries.filter((item) => item.status === "confirmed").length} confirmed · {todayEntries.filter((item) => item.status === "pending request").length} pending requests</p></div><Link href={appointmentsHref} className="font-montserrat text-[9px] font-bold uppercase text-[#526b56]">Manage schedule</Link></div><div className="divide-y divide-[#334b39]/7">{todayEntries.map((item) => <Link key={item.id} href={appointmentsHref} className="grid gap-2 px-5 py-4 hover:bg-[#f8f7f2] sm:grid-cols-[90px_1fr_1fr_100px] sm:items-center sm:px-6"><span className="font-montserrat text-[10px] font-bold text-[#344b38]">{timeLabel(item.time)}</span><span className="font-montserrat text-[10px] font-semibold text-[#39473d]">{item.name}</span><span className="font-montserrat text-[10px] text-[#59625b]">{item.service} · {item.doctor}</span><span className="font-montserrat text-[9px] capitalize text-[#667068]">{item.status}</span></Link>)}{state === "ready" && todayEntries.length === 0 && <p className="p-6 font-montserrat text-xs text-[#667068]">No appointments or pending requests today.</p>}</div></section>
    <section className="rounded-[24px] bg-[#344b38] p-6 text-white"><p className="font-montserrat text-[9px] font-semibold uppercase tracking-[0.16em] text-white/60">Weekly activity</p><p className="font-seasons mt-3 text-[38px]">{state === "loading" ? "…" : weekTotal}</p><p className="font-montserrat text-[10px] text-white/60">scheduled appointments this week</p><div className="mt-8 flex h-40 items-end justify-between gap-2 border-b border-white/10 pb-3">{weekCounts.map((count, index) => <div key={weekDates[index]} className="flex h-full flex-1 flex-col justify-end gap-2"><div className="mx-auto w-full max-w-7 rounded-t-md bg-[#d7c19c]" style={{ height: `${count ? Math.max(12, count / Math.max(...weekCounts, 1) * 100) : 2}%` }} title={`${count} appointments`} /><span className="text-center font-montserrat text-[8px] text-white/60">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][index]}</span></div>)}</div></section></div>
    <div className="mt-5 grid gap-5 lg:grid-cols-3"><section id="catalog" className="rounded-[24px] border border-[#334b39]/10 bg-white/80 p-6"><h2 className="font-seasons text-[24px] text-[#2e4433]">Catalog health</h2><p className="mt-4 font-montserrat text-[10px]">{treatmentCount} treatments · {resultCount} before & after sets</p></section><section className="rounded-[24px] border border-[#334b39]/10 bg-white/80 p-6"><h2 className="font-seasons text-[24px] text-[#2e4433]">Promotions</h2><p className="mt-2 font-montserrat text-[10px] text-[#858c85]">{promoCount} active offers on the website.</p><div className="mt-5 space-y-3">{promos.map((promo) => <Link href={`/promos#${promo.id}`} key={promo.id} className="block rounded-xl bg-[#f5f3ed] p-3 font-montserrat text-[10px] hover:bg-[#eeece5]">{promo.title} · {promo.badge}</Link>)}</div></section><section className="rounded-[24px] border border-[#334b39]/10 bg-[#e8e1d4] p-6"><h2 className="font-seasons text-[27px] text-[#3f4f42]">Clinic operations</h2><div className="mt-5 grid grid-cols-2 gap-2">{[["Appointments", appointmentsHref], ["Calendar", clinicWorkspaceHref("/admin/calendar", pathname)], ["Doctors", "/doctors"], ["Website", "/"]].map(([label, href]) => <Link key={label} href={href} className="rounded-xl bg-white/45 px-3 py-3 font-montserrat text-[9px] font-bold uppercase text-[#526557] hover:bg-white/70">{label}</Link>)}</div></section></div>
  </div></main>;
}
