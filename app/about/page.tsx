import type { Metadata } from "next";
import AboutPageContent from "@/components/AboutPageContent";
import { getContentEntries, publishedContent } from "@/lib/site-content";
import { getPublicClinicDetails } from "@/lib/public-content";
import { Suspense } from "react";
import PublicPageFallback from "@/components/PublicPageFallback";

export async function generateMetadata(): Promise<Metadata> {
  const entry = publishedContent(await getContentEntries(), "about-seo");
  return { title: entry.title, description: entry.body };
}

export default function AboutPage() {
  return <Suspense fallback={<PublicPageFallback label="About page" />}><AboutContent /></Suspense>;
}

async function AboutContent() {
  const [entries, clinic] = await Promise.all([getContentEntries(), getPublicClinicDetails()]);
  return <main><AboutPageContent entries={entries} phoneHref={clinic.phoneHref} /></main>;
}
