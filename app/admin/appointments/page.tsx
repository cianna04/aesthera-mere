import type { Metadata } from "next";
import { Suspense } from "react";
import WebsiteBookingRequestsWorkspace from "@/components/admin/WebsiteBookingRequestsWorkspace";
import AdminLoading from "@/app/admin/loading";

export const metadata: Metadata = {
  title: "Appointments | Aesthera Mère Admin",
  description: "Manage appointments for Aesthera Mère.",
};

export default function AppointmentsPage() {
  return <Suspense fallback={<AdminLoading title="Appointments" />}>
    <WebsiteBookingRequestsWorkspace />
  </Suspense>;
}
