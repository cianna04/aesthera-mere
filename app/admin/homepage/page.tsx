import type { Metadata } from "next";
import { Suspense } from "react";
import HomepageWorkspace from "@/components/admin/HomepageWorkspace";
import { getHomepageHero } from "@/lib/homepage-hero";
import AdminLoading from "@/app/admin/loading";

export const metadata: Metadata = {
  title: "Homepage | Aesthera Mère Admin",
  description: "Manage the homepage hero images.",
};

async function HomepageEditor() {
  return <HomepageWorkspace initialSettings={await getHomepageHero()} />;
}

export default function AdminHomepagePage() {
  return <Suspense fallback={<AdminLoading title="Homepage" />}>
    <HomepageEditor />
  </Suspense>;
}
