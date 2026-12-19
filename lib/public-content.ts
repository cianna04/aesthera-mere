import { featuredHomeResults, type HomeResult } from "@/lib/home-results";
export type { HomeResult } from "@/lib/home-results";
import type { TreatmentCategory } from "@/data/treatments";
import { getTreatmentCategories } from "@/lib/treatments";
import type { TreatmentResult } from "@/data/results";
import { getTreatmentResults } from "@/lib/results";
import { getTestimonials } from "@/lib/testimonials";
import type { FAQItem } from "@/app/faq/faqData";
import { getContentEntries, publishedContent } from "@/lib/site-content";
import type { HomeDoctor } from "@/data/doctor-page";
import { getDoctorProfiles } from "@/lib/doctors";
import { getPromos } from "@/lib/promos";

/** Public page data boundary. Current values are the existing frontend seeds. */
export async function getPublicTreatmentCategories(): Promise<TreatmentCategory[]> {
  return getTreatmentCategories();
}

export async function getPublicTreatmentCategory(slug: string) {
  return (await getPublicTreatmentCategories()).find((category) => category.slug === slug);
}

export async function getPublicTreatmentGroup(categorySlug: string, groupSlug: string) {
  const category = await getPublicTreatmentCategory(categorySlug);
  const group = category?.groups.find((item) => item.slug === groupSlug);
  return category && group ? { category, group } : undefined;
}

export async function getPublicTreatment(categorySlug: string, groupSlug: string, treatmentSlug: string) {
  const result = await getPublicTreatmentGroup(categorySlug, groupSlug);
  const treatment = result?.group.treatments.find((item) => item.slug === treatmentSlug);
  return result && treatment ? { ...result, treatment } : undefined;
}

export type TreatmentNavigationCategory = {
  title: string;
  slug: string;
  items: { title: string; slug: string; section?: string }[];
};

export async function getPublicTreatmentNavigation(): Promise<TreatmentNavigationCategory[]> {
  return (await getPublicTreatmentCategories()).map((category) => ({
    title: category.name,
    slug: category.slug,
    items: category.groups.map((group) => ({ title: group.title, slug: group.slug, section: group.section })),
  }));
}

export type BookingTreatmentOption = { name: string; doctorLed: boolean };

export async function getPublicBookingTreatments(): Promise<BookingTreatmentOption[]> {
  const doctorLedGroups = new Set([
    "botox-treatments", "dermal-fillers", "signature-skin-boosters",
    "renewal-therapy", "collagen-treatments", "weight-management",
  ]);
  return (await getPublicTreatmentCategories()).flatMap((category) =>
    category.groups.flatMap((group) => group.treatments.map((treatment) => ({
      name: treatment.name,
      doctorLed: doctorLedGroups.has(group.slug),
    }))),
  );
}

export async function getPublicResults(): Promise<TreatmentResult[]> {
  return getTreatmentResults();
}

export async function getPublicTestimonials() {
  const approved = (await getTestimonials()).filter((item) => item.status === "approved");
  return { featured: approved.filter((item) => item.isFeatured), supporting: approved.filter((item) => !item.isFeatured) };
}

export async function getPublicFAQs(): Promise<FAQItem[]> {
  return (await getContentEntries()).filter((item) => item.category === "FAQ" && item.status === "published" && item.faqCategory)
    .map((item) => ({ id: item.id.replace(/^faq-/, ""), category: item.faqCategory!, question: item.title, answer: item.body }));
}

export async function getPublicDoctorPageProfiles() {
  const profiles = await getDoctorProfiles();
  return profiles.map((doctor) => ({
    id: doctor.id,
    name: doctor.name,
    shortName: doctor.shortName,
    title: doctor.title,
    tagline: doctor.tagline,
    image: doctor.image,
    bio: doctor.biography,
    expertise: doctor.expertise,
    credentials: doctor.credentials,
    affiliations: doctor.affiliations,
  }));
}

export async function getHomeDoctors(): Promise<HomeDoctor[]> {
  const profiles = await getDoctorProfiles();
  return profiles.map((doctor) => ({
    id: doctor.id,
    name: doctor.shortName || doctor.name,
    specialty: doctor.title,
    credentials: doctor.homeSummary,
    image: doctor.homeImage || doctor.image,
  }));
}

export async function getPublicClinicDetails() {
  const entries = await getContentEntries();
  const body = (id: string) => publishedContent(entries, id).body;
  const phoneDisplay = body("contact-phone");
  const addressLines = body("contact-address").split("\n").filter(Boolean);
  const mapQuery = encodeURIComponent(addressLines.join(" "));
  return {
    addressLines,
    regularHours: body("clinic-hours-regular").split("\n").filter(Boolean),
    closedHours: body("clinic-hours-closed"),
    phoneDisplay,
    phoneHref: `tel:${phoneDisplay.replace(/[^+\d]/g, "")}`,
    mapsUrl: `https://www.google.com/maps/search/?api=1&query=${mapQuery}`,
    mapEmbedUrl: `https://www.google.com/maps?q=${mapQuery}&z=16&output=embed`,
    socialLinks: [
      { label: "Facebook", href: body("contact-facebook") },
      { label: "Instagram", href: body("contact-instagram") },
      { label: "TikTok", href: body("contact-tiktok") },
    ],
  };
}

export const getPublicPromotions = getPromos;

export async function getHomePromotions() {
  return getPromos();
}

export async function getHomeResults(): Promise<HomeResult[]> {
  return featuredHomeResults(await getPublicResults());
}
