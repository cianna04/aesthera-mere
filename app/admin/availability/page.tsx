import { Suspense } from "react";
import AdminLoading from "@/app/admin/loading";
import DoctorAvailabilityWorkspace from "@/components/admin/DoctorAvailabilityWorkspace";
import { getDoctorProfiles } from "@/lib/doctors";

export const metadata = {
  title: "Doctor Availability | Aesthera Mère Admin",
  description: "Manage doctors' working hours and leave for appointment scheduling.",
};

async function AvailabilityEditor() {
  const doctors = await getDoctorProfiles();
  return <DoctorAvailabilityWorkspace initialDoctors={doctors} />;
}

export default function AdminAvailabilityPage() {
  return <Suspense fallback={<AdminLoading title="Doctor availability" />}>
    <AvailabilityEditor />
  </Suspense>;
}
