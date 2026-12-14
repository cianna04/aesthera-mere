import ResultsWorkspace from "@/components/admin/ResultsWorkspace";
import { getTreatmentResults } from "@/lib/results";
import { Suspense } from "react";
import AdminLoading from "@/app/admin/loading";

export const metadata = {
  title: "Results | Aesthera Mère Admin",
};

async function ResultDraftWorkspace() {
  const results = await getTreatmentResults(true);
  return <ResultsWorkspace initialResults={results} />;
}

export default function AdminResultsPage() {
  return <Suspense fallback={<AdminLoading title="Results" />}>
    <ResultDraftWorkspace />
  </Suspense>;
}
