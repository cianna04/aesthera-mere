import TreatmentsWorkspace from "@/components/admin/TreatmentsWorkspace";
import { getManagedTreatments } from "@/lib/treatments";
import { Suspense } from "react";
import AdminLoading from "@/app/admin/loading";

export const metadata = {
  title: "Treatments | Aesthera Mère Admin",
  description: "Manage treatment categories, collections, prices and public details.",
};

async function TreatmentsContent() {
  const treatments = await getManagedTreatments();
  return <TreatmentsWorkspace initialTreatments={treatments} />;
}

export default function AdminTreatmentsPage() {
  return <Suspense fallback={<AdminLoading title="Treatments" />}><TreatmentsContent /></Suspense>;
}
