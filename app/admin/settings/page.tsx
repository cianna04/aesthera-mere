import type { Metadata } from "next";
import SettingsWorkspace from "@/components/admin/SettingsWorkspace";
import { getContentEntries } from "@/lib/site-content";
import { Suspense } from "react";
import AdminLoading from "@/app/admin/loading";

export const metadata: Metadata = {
  title: "Settings | Aesthera Mère Admin",
  description: "Manage the clinic details shown on the public website.",
};

export default function SettingsPage() {
  return <Suspense fallback={<AdminLoading title="Settings" />}><SettingsContent /></Suspense>;
}

async function SettingsContent() {
  return <SettingsWorkspace initialEntries={await getContentEntries()} />;
}
