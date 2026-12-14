import DoctorsWorkspace from "@/components/admin/DoctorsWorkspace";
import { getDoctorProfiles } from "@/lib/doctors";
import { Suspense } from "react";
import AdminLoading from "@/app/admin/loading";

export const metadata = {
  title: "Doctors | Aesthera Mère Admin",
  description: "Manage doctor profiles displayed on the Aesthera Mère website.",
};

async function DoctorWorkspace() {
  const doctors = await getDoctorProfiles();
  return <DoctorsWorkspace initialDoctors={doctors} />;
}

export default function AdminDoctorsPage() {
  return <Suspense fallback={<AdminLoading title="Doctors" />}>
    <DoctorWorkspace />
  </Suspense>;
}
