import type { Metadata } from "next";
import { Suspense } from "react";
import HomepageWorkspace from "@/components/admin/HomepageWorkspace";
import { getHomepageHero } from "@/lib/homepage-hero";
import AdminLoading from "@/app/admin/loading";
import AboutExtraSettings from "@/components/admin/AboutExtraSettings";
import { getContentEntries } from "@/lib/site-content";

export const metadata: Metadata = {
  title: "Homepage | Aesthera Mère Admin",
  description: "Manage the homepage hero images.",
};

async function HomepageEditor() {
  const [settings, entries] = await Promise.all([getHomepageHero(), getContentEntries()]);
  return <><HomepageWorkspace initialSettings={settings} /><AboutExtraSettings initialEntries={entries} sectionId="homepage" /></>;
}

export default function AdminHomepagePage() {
  return <Suspense fallback={<AdminLoading title="Homepage" />}>
    <HomepageEditor />
  </Suspense>;
}
