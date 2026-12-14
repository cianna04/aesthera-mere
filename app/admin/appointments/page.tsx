import type { Metadata } from "next";
import { Suspense } from "react";
import WebsiteBookingRequestsWorkspace from "@/components/admin/WebsiteBookingRequestsWorkspace";

export const metadata: Metadata = {
  title: "Appointments | Aesthera Mère Admin",
  description: "Manage appointments for Aesthera Mère.",
};

export default function AppointmentsPage() {
  return <Suspense fallback={<p role="status" className="p-5 font-montserrat text-sm">Loading appointments…</p>}>
    <WebsiteBookingRequestsWorkspace />
  </Suspense>;
}
