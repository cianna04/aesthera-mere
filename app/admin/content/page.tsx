import ContentWorkspace from "@/components/admin/ContentWorkspace";
import { getContentEntries } from "@/lib/site-content";
import { Suspense } from "react";
import AdminLoading from "@/app/admin/loading";

export const metadata = {
  title: "Content | Aesthera Mère Admin",
};

export default function AdminContentPage() {
  return <Suspense fallback={<AdminLoading title="Content" />}><AdminContentData /></Suspense>;
}

async function AdminContentData() {
  return <ContentWorkspace initialEntries={(await getContentEntries()).filter((entry) => entry.category !== "About Us")} />;
}
