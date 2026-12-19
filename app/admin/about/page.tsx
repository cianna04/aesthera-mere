import { Suspense } from "react";
import AboutWorkspace from "@/components/admin/AboutWorkspace";
import AdminLoading from "@/app/admin/loading";
import { getContentEntries } from "@/lib/site-content";
import { getPublicClinicDetails } from "@/lib/public-content";

export const metadata = { title: "About Us | Aesthera Mère Admin" };

export default function AboutEditorPage() {
  return <Suspense fallback={<AdminLoading title="About Us" />}><AboutEditorData /></Suspense>;
}

async function AboutEditorData() {
  const [entries, clinic] = await Promise.all([getContentEntries(), getPublicClinicDetails()]);
  return <AboutWorkspace initialEntries={entries.filter((entry) => entry.category === "About Us")} phoneHref={clinic.phoneHref} />;
}
