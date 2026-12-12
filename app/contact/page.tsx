import type { Metadata } from "next";
import ContactHero from "@/components/ContactHero";
import ContactMap from "@/components/ContactMap";
import { ChevronRightIcon } from "@/components/Icons";
import { getPublicClinicDetails } from "@/lib/public-content";
import { Suspense } from "react";
import PublicPageFallback from "@/components/PublicPageFallback";

export const metadata: Metadata = {
  title: "Contact & Visit Us | Aesthera Mère",
  description:
    "Visit Aesthera Mère in Mandaluyong, check clinic hours, get directions, or book an appointment.",
};

export default function ContactPage() {
  return <Suspense fallback={<PublicPageFallback label="Contact page" />}><ContactContent /></Suspense>;
}

async function ContactContent() {
  const clinic = await getPublicClinicDetails();
  return (
    <>
      <main className="bg-[#FFFCF3] text-[#4C5534]">
        <ContactHero phoneHref={clinic.phoneHref} />

        <section className="px-6 py-14 md:px-10 md:py-20" aria-labelledby="contact-details-title">
          <div className="mx-auto max-w-[1180px]">
            <h2 id="contact-details-title" className="font-seasons text-[clamp(2.6rem,5vw,4.2rem)] leading-none">Plan Your Visit</h2>
            <div className="mt-10 grid gap-4 md:grid-cols-3">
              <div data-motion="card" className="rounded-[22px] border border-[#80755F]/20 bg-white p-7 md:p-8">
                <h3 className="font-seasons text-2xl leading-tight">Visit Us</h3>
                <address className="font-montserrat mt-5 text-sm not-italic leading-7 text-[#6F7568]">
                  {clinic.addressLines.map((line, index) => <span key={line}>{index > 0 && <br />}{line}</span>)}
                </address>
              </div>
              <div data-motion="card" data-motion-delay="90" className="rounded-[22px] border border-[#80755F]/20 bg-white p-7 md:p-8">
                <h3 className="font-seasons text-2xl leading-tight">Opening Hours</h3>
                <p className="font-montserrat mt-5 text-sm leading-7 text-[#6F7568]">{clinic.regularHours.map((line, index) => <span key={line}>{index > 0 && <br />}{line}</span>)}</p>
                <p className="font-montserrat mt-3 text-sm leading-7 text-[#6F7568]">{clinic.closedHours}</p>
              </div>
              <div data-motion="card" data-motion-delay="180" className="rounded-[22px] border border-[#80755F]/20 bg-white p-7 md:p-8">
                <h3 className="font-seasons text-2xl leading-tight">Contact</h3>
                <a href={clinic.phoneHref} className="font-montserrat mt-5 inline-block text-sm font-semibold leading-7 hover:underline hover:underline-offset-4">{clinic.phoneDisplay}</a>
                <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2">
                  {clinic.socialLinks.map((link) => <a key={link.label} href={link.href} target="_blank" rel="noopener noreferrer" className="font-montserrat inline-flex min-h-9 items-center gap-1 text-xs font-semibold hover:underline hover:underline-offset-4">{link.label}<ChevronRightIcon className="h-3.5 w-3.5" /></a>)}
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="location" className="px-6 pb-20 md:px-10 md:pb-28" aria-labelledby="location-title">
          <div className="mx-auto max-w-[1180px] overflow-hidden rounded-[28px] bg-[#EDEFE6]">
            <div className="grid lg:grid-cols-[0.8fr_1.2fr]">
              <div className="flex flex-col justify-center p-8 md:p-12">
                <h2 id="location-title" className="font-seasons text-[clamp(2.8rem,5vw,4.5rem)] leading-[0.95]">Map &amp; Directions</h2>
                <a href={clinic.mapsUrl} target="_blank" rel="noopener noreferrer" data-magnetic className="group font-montserrat mt-7 inline-flex min-h-12 w-fit items-center gap-3 rounded-full bg-[#4C5534] px-7 text-xs font-semibold text-white transition-colors hover:bg-[#35452F]">
                  Open in Google Maps <ChevronRightIcon className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
                </a>
              </div>
              <ContactMap embedUrl={clinic.mapEmbedUrl} />
            </div>
          </div>
        </section>
      </main>
    </>
  );
}
