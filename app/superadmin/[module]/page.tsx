import { notFound } from "next/navigation";
import { requireSuperAdmin } from "@/lib/superadmin-auth";
export const instant = false;
import type { ComponentType } from "react";
import Appointments from "@/app/admin/appointments/page";
import Calendar from "@/app/admin/calendar/page";
import Availability from "@/app/admin/availability/page";
import Patients from "@/app/admin/patients/page";
import Homepage from "@/app/admin/homepage/page";
import Doctors from "@/app/admin/doctors/page";
import Treatments from "@/app/admin/treatments/page";
import Promotions from "@/app/admin/promotions/page";
import Results from "@/app/admin/results/page";
import Testimonials from "@/app/admin/testimonials/page";
import Content from "@/app/admin/content/page";
import About from "@/app/admin/about/page";
import Reports from "@/app/admin/reports/page";
import Users from "@/app/admin/users/page";
import Settings from "@/app/admin/settings/page";
import AuditLogs from "@/app/admin/audit-logs/page";
import Overview from "@/app/admin/page";

const pages: Record<string, ComponentType> = {
  overview: Overview, appointments: Appointments, calendar: Calendar, availability: Availability, patients: Patients, homepage: Homepage,
  doctors: Doctors, treatments: Treatments, promotions: Promotions, results: Results,
  testimonials: Testimonials, about: About, content: Content, reports: Reports,
  users: Users, settings: Settings, "audit-logs": AuditLogs,
};

export default async function SuperadminModulePage({ params }: { params: Promise<{ module: string }> }) {
  await requireSuperAdmin();
  const { module } = await params;
  const Page = pages[module];
  if (!Page) notFound();
  return <Page />;
}
