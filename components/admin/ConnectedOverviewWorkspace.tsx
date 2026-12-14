"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AdminLoadingCards, AdminLoadingRows } from "@/components/admin/AdminLoadingPlaceholders";
import { adminRequestHeaders } from "@/lib/admin-client-access";
import { clinicWorkspaceHref } from "@/lib/admin-role-access";
import type { WebsiteBookingRequest } from "@/lib/admin-booking-requests";
import { scheduledDateManila, type ScheduledAppointment } from "@/lib/admin-scheduling";

type Promo = { id: string; title: string; badge: string };
type Props = { treatmentCount: number; categoryCount: number; resultCount: number; promos: Promo[]; promoCount: number };
type State = "loading" | "locked" | "ready" | "error";
const manilaToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());

export default function ConnectedOverviewWorkspace({ treatmentCount, categoryCount, resultCount, promos, promoCount }: Props) {
  const pathname = usePathname();
  const appointmentsHref = clinicWorkspaceHref("/admin/appointments", pathname);
  const calendarHref = clinicWorkspaceHref("/admin/calendar", pathname);
  const [requests, setRequests] = useState<WebsiteBookingRequest[]>([]);
  const [appointments, setAppointments] = useState<ScheduledAppointment[]>([]);
  const [state, setState] = useState<State>("loading");
  const [truncated, setTruncated] = useState(false);
  const [schedulingUnavailable, setSchedulingUnavailable] = useState(false);

  const load = useCallback(async () => {
    setState("loading");
    try {
      const headers = await adminRequestHeaders();
      if (!headers) { setRequests([]); setAppointments([]); setState("locked"); return; }
      const [requestResponse, appointmentResponse] = await Promise.all([
        fetch("/api/admin/booking-requests", { headers, cache: "no-store" }),
        fetch("/api/admin/appointments", { headers, cache: "no-store" }),
      ]);
      if (requestResponse.status === 401 || appointmentResponse.status === 401) {
        setRequests([]); setAppointments([]); setState("locked"); return;
      }
      if (!requestResponse.ok) throw new Error("Unable to load booking requests");
      const requestData = await requestResponse.json() as { requests?: WebsiteBookingRequest[]; truncated?: boolean };
      const appointmentData = appointmentResponse.ok
        ? await appointmentResponse.json() as { appointments?: ScheduledAppointment[]; truncated?: boolean } : null;
      if (!Array.isArray(requestData.requests) || (appointmentData && !Array.isArray(appointmentData.appointments))) throw new Error("Invalid scheduling data");
      setRequests(requestData.requests);
      setAppointments(appointmentData?.appointments ?? []);
      setSchedulingUnavailable(!appointmentData);
      setTruncated(requestData.truncated === true || appointmentData?.truncated === true);
      setState("ready");
    } catch { setRequests([]); setAppointments([]); setState("error"); }
  }, []);

  useEffect(() => { queueMicrotask(() => { void load(); }); }, [load]);

  const today = manilaToday();
  const pending = useMemo(() => requests.filter((request) => request.status === "pending"), [requests]);
  const confirmedToday = useMemo(() => appointments.filter((appointment) =>
    appointment.status === "confirmed" && scheduledDateManila(appointment.starts_at) === today), [appointments, today]);
  const upcoming = useMemo(() => appointments.filter((appointment) => appointment.status === "confirmed" &&
    appointment.starts_at >= new Date().toISOString()).sort((a, b) => a.starts_at.localeCompare(b.starts_at)).slice(0, 5), [appointments]);

  return <main className="px-5 pb-16 pt-7 text-[#304534] sm:px-8 lg:px-10 lg:pt-10"><div className="mx-auto max-w-[1460px]">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><p className="font-montserrat text-[10px] font-semibold uppercase tracking-[0.2em] text-[#7a8079]">Clinic operations</p><h1 className="font-seasons mt-3 text-[clamp(2.4rem,4vw,3.7rem)] leading-none">Overview</h1></div></header>
    {state === "loading" && <><div className="mt-7"><AdminLoadingCards label="clinic schedule" /></div>
      <section className="mt-5 overflow-hidden rounded-[24px] border border-[#334b39]/10 bg-white/80"><AdminLoadingRows label="upcoming appointments" count={3} /></section></>}
    {state === "locked" && <p role="alert" className="mt-8 rounded-2xl bg-white/75 p-6 font-montserrat text-xs">An authorized admin session is required to view booking activity. <Link href={`/admin/login?next=${encodeURIComponent(pathname)}`} className="underline">Sign in</Link> to continue.</p>}
    {state === "error" && <p role="alert" className="mt-8 rounded-2xl bg-white/75 p-6 font-montserrat text-xs">Scheduling data could not be loaded. Try refreshing. <button type="button" onClick={() => void load()} className="ml-1 min-h-11 rounded px-2 font-semibold underline">Try again</button></p>}
    {state === "ready" && <>
      {truncated && <p role="alert" className="mt-5 rounded-xl bg-[#f3eadb] p-4 font-montserrat text-xs">Some older records are not included in these counts. Open Appointments or Calendar to narrow the view.</p>}
      {schedulingUnavailable && <p role="alert" className="mt-5 rounded-xl bg-[#f3eadb] p-4 font-montserrat text-xs">Booking requests are available. Confirmed scheduling is waiting for the appointments database migration.</p>}
      <section aria-label="Scheduling overview" className="mt-7 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{[[pending.length, "Pending requests", appointmentsHref], ...(!schedulingUnavailable ? [[confirmedToday.length, "Confirmed today", calendarHref], [appointments.filter((appointment) => appointment.status === "confirmed").length, "Confirmed schedules", appointmentsHref]] : [])].map(([value, label, href]) => <Link key={label} href={String(href)} className="rounded-[22px] border border-[#334b39]/10 bg-white/80 p-6 hover:bg-[#f8f8f3]"><strong className="block font-seasons text-3xl">{value}</strong><span className="mt-2 block font-montserrat text-xs">{label}</span></Link>)}</section>
      <div className="mt-5 grid gap-5 lg:grid-cols-2"><section className="rounded-[24px] border border-[#334b39]/10 bg-white/80 p-6"><div className="flex items-center justify-between gap-3"><h2 className="font-seasons text-2xl">Pending requests</h2><Link href={appointmentsHref} className="font-montserrat text-[10px] underline">View all</Link></div><div className="mt-4 space-y-2">{pending.slice(0, 5).map((request) => <p key={request.id} className="rounded-xl bg-[#f5f5ef] p-3 font-montserrat text-xs">{request.first_name} {request.last_name}<span className="mt-1 block text-[10px] text-[#667068]">Requested: {request.preferred_date} · {request.preferred_time}</span></p>)}{pending.length === 0 && <p className="font-montserrat text-xs text-[#667068]">No pending requests.</p>}</div></section>{!schedulingUnavailable && <section className="rounded-[24px] border border-[#334b39]/10 bg-white/80 p-6"><div className="flex items-center justify-between gap-3"><h2 className="font-seasons text-2xl">Upcoming appointments</h2><Link href={calendarHref} className="font-montserrat text-[10px] underline">View calendar</Link></div><div className="mt-4 space-y-2">{upcoming.map((appointment) => <p key={appointment.id} className="rounded-xl bg-[#f5f5ef] p-3 font-montserrat text-xs">{appointment.booking_requests?.first_name} {appointment.booking_requests?.last_name}<span className="mt-1 block text-[10px] text-[#667068]">{scheduledDateManila(appointment.starts_at)} · {appointment.doctor_profiles?.name ?? "Doctor not assigned"}</span></p>)}{upcoming.length === 0 && <p className="font-montserrat text-xs text-[#667068]">No upcoming confirmed appointments.</p>}</div></section>}</div>
    </>}
    <section aria-label="Website content" className="mt-5 grid gap-3 sm:grid-cols-3">{[[treatmentCount, "Treatments"], [categoryCount, "Categories"], [resultCount, "Result sets"]].map(([value, label]) => <article key={label} className="rounded-[22px] border border-[#334b39]/10 bg-white/75 p-5"><strong className="block font-seasons text-2xl">{value}</strong><span className="font-montserrat text-[10px] text-[#667068]">{label}</span></article>)}</section>
    <section className="mt-5 rounded-[24px] border border-[#334b39]/10 bg-white/80 p-6"><h2 className="font-seasons text-2xl">Promotions</h2><p className="mt-1 font-montserrat text-[10px] text-[#667068]">{promoCount} published</p><div className="mt-4 flex flex-wrap gap-2">{promos.map((promo) => <Link key={promo.id} href={`/promos#${promo.id}`} className="rounded-full bg-[#f5f5ef] px-4 py-2 font-montserrat text-[10px]">{promo.title}</Link>)}</div></section>
  </div></main>;
}
