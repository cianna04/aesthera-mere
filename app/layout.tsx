import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Suspense } from "react";
import localFont from "next/font/local";
import "./globals.css";
import { BookingProvider } from "@/components/BookingProvider";
import { TreatmentsMenuProvider } from "@/components/TreatmentsMenuProvider";
import WebsiteAssistant from "@/components/WebsiteAssistant";
import PageTransition from "@/components/PageTransition";
import Footer from "@/components/Footer";
import { getPublicBookingTreatments, getPublicTreatmentNavigation } from "@/lib/public-content";
import { getDoctorProfiles } from "@/lib/doctors";

export const instant = false;

const montserrat = localFont({
  src: "../public/fonts/Montserrat-Latin.woff2",
  variable: "--font-montserrat",
  weight: "100 900",
  display: "swap",
});

const seasons = localFont({
  src: "../public/fonts/CormorantGaramond-Latin.woff2",
  weight: "400 700",
  variable: "--font-seasons",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Aesthera Mère | Personalized Aesthetic Care",
  description: "Explore personalized aesthetic treatments, clinic services, and consultations at Aesthera Mère.",
  icons: { icon: "/images/icon.png" },
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [treatmentOptions, treatmentNavigation, doctors] = await Promise.all([
    getPublicBookingTreatments(), getPublicTreatmentNavigation(), getDoctorProfiles(),
  ]);
  return (
    <html
      lang="en"
      suppressHydrationWarning
      data-scroll-behavior="smooth"
      className={`${montserrat.variable} ${seasons.variable} h-full antialiased`}
    >
      <body className="min-h-screen flex flex-col"><BookingProvider treatmentOptions={treatmentOptions} doctors={doctors.map(({ id, name, shortName, weeklySchedule, scheduleVerified, leaveStartDate, leaveEndDate, leavePeriods }) => ({ id, name, shortName, weeklySchedule, scheduleVerified, leaveStartDate, leaveEndDate, leavePeriods }))}><TreatmentsMenuProvider categories={treatmentNavigation}><PageTransition footer={<Footer />}>{children}</PageTransition><Suspense fallback={null}><WebsiteAssistant /></Suspense></TreatmentsMenuProvider></BookingProvider></body>
    </html>
  );
}
