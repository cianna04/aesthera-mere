"use client";

import AdminCloseButton from "@/components/admin/AdminCloseButton";

import Image from "next/image";
import { useRouter } from "next/navigation";
import DoctorsContent from "@/app/doctors/DoctorsContent";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { DoctorPageProfile } from "@/data/doctor-page";
import type { DoctorProfile, DoctorProfileInput } from "@/types/doctor";

type Props = { initialDoctors: DoctorProfile[] };
const emptyForm: DoctorProfileInput = {
  slug: "",
  name: "",
  shortName: "",
  title: "Aesthetic Physician",
  tagline: "",
  image: "",
  homeSummary: "",
  homeImage: "",
  biography: [],
  expertise: [],
  credentials: [],
  affiliations: [],
  leaveStartDate: null,
  leaveEndDate: null,
  leavePeriods: [],
  weeklySchedule: [],
  sortOrder: 99,
};
const BLANK_PORTRAIT = "data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=";

function Icon({ children }: { children: React.ReactNode }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">{children}</svg>;
}

function lines(values: string[]) {
  return values.join("\n");
}

function parseLines(value: string) {
  return value.split("\n").map((item) => item.trim()).filter(Boolean);
}

export default function DoctorsWorkspace({ initialDoctors }: Props) {
  const router = useRouter();
  const [doctors, setDoctors] = useState(initialDoctors);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [form, setForm] = useState<DoctorProfileInput>(emptyForm);
  const [imagePreview, setImagePreview] = useState("");
  const [homeImagePreview, setHomeImagePreview] = useState("");
  const [notice, setNotice] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [doctorPendingDelete, setDoctorPendingDelete] = useState<DoctorProfile | null>(null);
  const formSectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (isFormOpen) {
      formSectionRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }
  }, [isFormOpen, editingId]);

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    return doctors.filter((doctor) => {
      return !term || [doctor.name, doctor.title, doctor.tagline].some((value) => value.toLowerCase().includes(term));
    });
  }, [doctors, query]);

  function startNew() {
    setEditingId(null);
    setForm(emptyForm);
    setImagePreview("");
    setHomeImagePreview("");
    setNotice("");
    setIsFormOpen(true);
  }

  function closeForm() {
    setIsFormOpen(false);
    setEditingId(null);
    setForm(emptyForm);
    setImagePreview("");
    setHomeImagePreview("");
  }

  function editDoctor(doctor: DoctorProfile) {
    setEditingId(doctor.id);
    setForm({
      slug: doctor.slug,
      name: doctor.name,
      shortName: doctor.shortName,
      title: doctor.title,
      tagline: doctor.tagline,
      image: doctor.image,
      homeSummary: doctor.homeSummary,
      homeImage: doctor.homeImage,
      biography: doctor.biography,
      expertise: doctor.expertise,
      credentials: doctor.credentials,
      affiliations: doctor.affiliations,
      leaveStartDate: doctor.leaveStartDate,
      leaveEndDate: doctor.leaveEndDate,
      leavePeriods: doctor.leavePeriods,
      weeklySchedule: doctor.weeklySchedule,
      sortOrder: doctor.sortOrder,
    });
    setImagePreview(doctor.image);
    setHomeImagePreview(doctor.homeImage);
    setNotice("");
    setIsFormOpen(true);
  }

  function update<K extends keyof DoctorProfileInput>(key: K, value: DoctorProfileInput[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  const previewDoctors: DoctorPageProfile[] = useMemo(() => {
    const current = isFormOpen
      ? editingId
        ? doctors.map((doctor) => doctor.id === editingId ? { ...doctor, ...form } : doctor)
        : [...doctors, { ...form, id: "draft-doctor", createdAt: "", updatedAt: "" }]
      : doctors;
    return [...current].sort((a, b) => a.sortOrder - b.sortOrder).map((doctor) => ({
      id: doctor.id, name: doctor.name || "New doctor", shortName: doctor.shortName,
      title: doctor.title, tagline: doctor.tagline, image: doctor.image || BLANK_PORTRAIT,
      bio: doctor.biography, expertise: doctor.expertise, credentials: doctor.credentials,
      affiliations: doctor.affiliations,
    }));
  }, [doctors, editingId, form, isFormOpen]);

  function handleImage(event: React.ChangeEvent<HTMLInputElement>, kind: "portrait" | "home") {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setNotice("Choose a JPG, PNG, or WebP image under 5 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      if (kind === "portrait") {
        setImagePreview(result);
        update("image", result);
      } else {
        setHomeImagePreview(result);
        update("homeImage", result);
      }
      setNotice("Image selected. Save the profile to publish it.");
    };
    reader.readAsDataURL(file);
  }

  async function saveDoctor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form.name.trim() || !form.image) {
      setNotice("Doctor name and portrait are required.");
      return;
    }
    setSaving(true);
    try {
      const response = await fetch("/api/admin/doctors", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: editingId ?? undefined, doctor: form }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to save the doctor profile.");
      const saved = result.doctor as DoctorProfile;
      setDoctors((current) => editingId
        ? current.map((doctor) => doctor.id === editingId ? saved : doctor)
        : [...current, saved]);
      closeForm();
      setNotice("Doctor profile saved to Supabase. Reload the public page to see the change.");
      router.refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to save the doctor profile.");
    } finally {
      setSaving(false);
    }
  }

  function removeDoctor(doctor: DoctorProfile) {
    setNotice("");
    setDoctorPendingDelete(doctor);
  }

  async function confirmRemoveDoctor() {
    if (!doctorPendingDelete) return;
    setSaving(true);
    try {
      const response = await fetch("/api/admin/doctors", {
        method: "DELETE", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: doctorPendingDelete.id }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to remove the doctor profile.");
      setDoctors((current) => current.filter((item) => item.id !== doctorPendingDelete.id));
      if (editingId === doctorPendingDelete.id) closeForm();
      setDoctorPendingDelete(null);
      setNotice("Doctor profile removed from Supabase and the public website.");
      router.refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to remove the doctor profile.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#FFFCF3] px-5 pb-16 pt-7 text-[#4C5534] sm:px-8 lg:px-10 lg:pt-8">
      <div className="mx-auto max-w-[1460px]">
      <header className="rounded-[22px] border border-[#80755F]/15 bg-[#F1EBDD] px-6 py-6 sm:px-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-montserrat text-[9px] font-semibold uppercase tracking-[0.18em] text-[#80755F]">Website management</p>
            <h1 className="mt-2 font-seasons text-[clamp(2.2rem,4vw,3.2rem)] leading-none text-[#4C5534]">Doctor Profiles</h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setPreviewOpen(true)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-[#4C5534]/25 px-5 font-montserrat text-[9px] font-semibold uppercase text-[#4C5534] transition hover:bg-[#FFFCF3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4C5534]"><Icon><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" /><circle cx="12" cy="12" r="2.5" /></Icon>Preview website</button>
            <button type="button" onClick={startNew} disabled={saving} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#4C5534] px-5 font-montserrat text-[9px] font-semibold uppercase text-white transition hover:bg-[#35452F] disabled:opacity-50"><Icon><path d="M12 5v14M5 12h14" /></Icon>Add doctor</button>
          </div>
        </div>
      </header>
        {notice && <p role="status" className="mt-5 rounded-xl border border-[#4C5534]/15 bg-[#E8EEE3] px-4 py-3 font-montserrat text-[10px] text-[#4F6442]">{notice}</p>}

        <div className={`mt-5 grid items-start gap-5 ${isFormOpen ? "xl:grid-cols-[minmax(320px,0.9fr)_minmax(0,1.1fr)]" : ""}`}>
          <section className="overflow-hidden rounded-[24px] border border-[#80755F]/15 bg-[#F3F0E6]">
            <div className="border-b border-[#334B39]/10 p-4 sm:p-5">
              <div className="mb-4 flex items-end justify-between gap-3"><h2 className="font-seasons text-2xl">Doctor profiles</h2><span className="font-montserrat text-[10px] text-[#7A857A]">{visible.length} shown</span></div>
              <label className="flex min-h-11 items-center gap-2 rounded-xl border border-[#80755F]/20 bg-[#F8F4EB] px-3 focus-within:border-[#4C5534]">
                <Icon><circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" /></Icon>
                <span className="sr-only">Search doctor profiles</span>
                <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search doctor profiles..." className="min-w-0 flex-1 bg-transparent font-montserrat text-[10px] outline-none" />
              </label>
            </div>
            <div className="divide-y divide-[#334B39]/10">
              {visible.map((doctor) => (
                <article key={doctor.id} className={`flex flex-col gap-4 px-5 py-4 transition-colors sm:flex-row sm:items-center sm:px-6 ${editingId === doctor.id && isFormOpen ? "bg-[#E8EEE3]" : "bg-[#FFFCF3]/65 hover:bg-[#FFFCF3]"}`}>
                  <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-2xl bg-[#E9E4D8]">
                    {doctor.image ? <Image src={doctor.image} alt={doctor.name} fill sizes="64px" className="object-cover" unoptimized={doctor.image.startsWith("data:")} /> : <span className="grid h-full w-full place-items-center font-seasons text-xl text-[#4f6442]">{doctor.name.split(" ").slice(-1)[0]?.slice(0, 1)}</span>}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate font-montserrat text-[13px] font-semibold text-[#2B3D31]">{doctor.name}</h3>
                    <p className="mt-1 truncate font-montserrat text-[11px] text-[#798477]">{doctor.title}</p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button type="button" onClick={() => editDoctor(doctor)} aria-label={`Edit ${doctor.name}`} className="min-h-10 rounded-full border border-[#BFCDBD] bg-white px-4 font-montserrat text-[10px] font-semibold text-[#36513C] transition hover:border-[#36513C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#36513C]">Edit profile</button>
                    <button type="button" onClick={() => removeDoctor(doctor)} aria-label={`Remove ${doctor.name}`} className="min-h-10 rounded-full px-3 font-montserrat text-[10px] font-semibold text-[#9A5D54] transition hover:bg-[#F9EFEB] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9A5D54]">Remove</button>
                  </div>
                </article>
              ))}
              {!visible.length && <div className="px-6 py-14 text-center"><p className="font-seasons text-xl">No profiles found</p><p className="mt-2 font-montserrat text-xs text-[#7A857A]">Try another search.</p></div>}
            </div>
          </section>

          {isFormOpen && (
            <section ref={formSectionRef} className="scroll-mt-6 overflow-hidden rounded-[24px] border border-[#80755F]/15 bg-white/80 shadow-[0_10px_32px_rgba(51,75,57,0.055)]">
              <div className="flex items-start justify-between gap-4 border-b border-[#80755F]/15 bg-[#F7F2E8] px-5 py-6 sm:px-7">
                <div className="flex min-w-0 items-center gap-4">
                  <div className="relative hidden h-14 w-14 shrink-0 overflow-hidden rounded-2xl bg-[#E5E9DE] sm:block">{imagePreview ? <Image src={imagePreview} alt="" fill sizes="56px" className="object-cover" unoptimized={imagePreview.startsWith("data:")} /> : <span className="grid h-full w-full place-items-center text-[#71836D]"><Icon><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /></Icon></span>}</div>
                  <div className="min-w-0">
                  <p className="font-montserrat text-[9px] font-semibold uppercase tracking-[0.18em] text-[#80755F]">{editingId ? "Editing website profile" : "Creating website profile"}</p>
                  <h2 className="mt-1 truncate font-seasons text-[1.7rem] leading-tight text-[#4C5534]">{form.name || (editingId ? "Update doctor" : "New doctor")}</h2>
                  <p className="mt-1 font-montserrat text-[10px] text-[#80755F]">Changes appear on the public website after saving.</p>
                  </div>
                </div>
                <AdminCloseButton onClick={closeForm} />
              </div>
  
              <form id="doctor-profile-form" onSubmit={saveDoctor}>
                <div className="space-y-4 px-5 py-6 sm:px-7 sm:py-7">
                <div><p className="font-montserrat text-[9px] font-semibold uppercase tracking-[0.16em] text-[#80755F]">01 · Identity</p><h3 className="mt-1 font-seasons text-xl">How this doctor appears</h3><p className="mt-1 font-montserrat text-[10px] leading-5 text-[#80755F]">Name, title, and introduction shown in the directory.</p></div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block sm:col-span-2"><span className="mb-1.5 block font-montserrat text-[9px] font-semibold uppercase tracking-[0.1em] text-[#80755f]">Full name *</span><input required value={form.name} onChange={(event) => update("name", event.target.value)} className="min-h-11 w-full rounded-xl border border-[#334b39]/15 bg-[#fffcf3] px-3 font-montserrat text-xs outline-none focus:border-[#4f6442]" placeholder="e.g. Dr. Jane Dela Cruz" /></label>
                  <label className="block"><span className="mb-1.5 block font-montserrat text-[9px] font-semibold uppercase tracking-[0.1em] text-[#80755f]">Display name</span><input value={form.shortName} onChange={(event) => update("shortName", event.target.value)} className="min-h-11 w-full rounded-xl border border-[#334b39]/15 bg-[#fffcf3] px-3 font-montserrat text-xs outline-none focus:border-[#4f6442]" placeholder="Dr. Jane" /></label>
                  <label className="block"><span className="mb-1.5 block font-montserrat text-[9px] font-semibold uppercase tracking-[0.1em] text-[#80755f]">Professional title</span><input value={form.title} onChange={(event) => update("title", event.target.value)} className="min-h-11 w-full rounded-xl border border-[#334b39]/15 bg-[#fffcf3] px-3 font-montserrat text-xs outline-none focus:border-[#4f6442]" placeholder="Aesthetic Physician" /></label>
                </div>
  
                <label className="block"><span className="mb-1.5 block font-montserrat text-[9px] font-semibold uppercase tracking-[0.1em] text-[#80755f]">Tagline</span><input value={form.tagline} onChange={(event) => update("tagline", event.target.value)} className="min-h-11 w-full rounded-xl border border-[#334b39]/15 bg-[#fffcf3] px-3 font-montserrat text-xs outline-none focus:border-[#4f6442]" placeholder="Specialties or professional focus" /></label>
                </div>
                <div className="space-y-4 border-t border-[#80755F]/15 bg-[#F7F2E8] px-5 py-6 sm:px-7 sm:py-7">
                  <div><p className="font-montserrat text-[9px] font-semibold uppercase tracking-[0.16em] text-[#80755F]">02 · Homepage</p><h3 className="mt-1 font-seasons text-xl">Doctor card</h3><p className="mt-1 font-montserrat text-[10px] leading-5 text-[#80755F]">A short introduction and an optional image for the homepage.</p></div>
                  <label className="block"><span className="mb-1.5 block font-montserrat text-[9px] font-semibold uppercase tracking-[0.1em] text-[#80755f]">Short description</span><textarea rows={2} value={form.homeSummary} onChange={(event) => update("homeSummary", event.target.value)} className="w-full rounded-xl border border-[#334b39]/15 bg-[#fffcf3] px-3 py-3 font-montserrat text-xs leading-5 outline-none focus:border-[#4f6442]" /></label>
                  <div>
                    <p className="mb-1.5 font-montserrat text-[9px] font-semibold uppercase tracking-[0.1em] text-[#80755f]">Homepage card image (optional)</p>
                    {homeImagePreview && <div className="relative mb-3 h-28 w-24 overflow-hidden rounded-xl bg-[#e9e4d8]"><Image src={homeImagePreview} alt="Homepage card image preview" fill sizes="96px" className="object-cover" unoptimized={homeImagePreview.startsWith("data:")} /></div>}
                    <input type="file" accept="image/jpeg,image/png,image/webp" aria-label="Homepage card image" onChange={(event) => handleImage(event, "home")} className="block w-full font-montserrat text-[10px] text-[#80755f] file:mr-3 file:rounded-full file:border-0 file:bg-[#4c5534] file:px-4 file:py-2 file:font-montserrat file:text-[9px] file:font-semibold file:text-white" />
                    {form.homeImage && <button type="button" onClick={() => { update("homeImage", ""); setHomeImagePreview(""); }} className="mt-2 font-montserrat text-[9px] font-semibold text-[#4c5534]">Use portrait instead</button>}
                    <p className="mt-2 font-montserrat text-[9px] text-[#80755f]">Uses the profile portrait when no separate image is selected.</p>
                  </div>
                </div>
                <div className="space-y-4 border-t border-[#80755F]/15 px-5 py-6 sm:px-7 sm:py-7">
                <div><p className="font-montserrat text-[9px] font-semibold uppercase tracking-[0.16em] text-[#80755F]">03 · Full profile</p><h3 className="mt-1 font-seasons text-xl">Experience & background</h3><p className="mt-1 font-montserrat text-[10px] leading-5 text-[#80755F]">Detailed information displayed on the doctor page.</p></div>
                <label className="block"><span className="mb-1.5 block font-montserrat text-[9px] font-semibold uppercase tracking-[0.1em] text-[#80755f]">Biography (one paragraph per line)</span><textarea rows={4} value={lines(form.biography)} onChange={(event) => update("biography", parseLines(event.target.value))} className="w-full rounded-xl border border-[#334b39]/15 bg-[#fffcf3] px-3 py-3 font-montserrat text-xs leading-6 outline-none focus:border-[#4f6442]" placeholder="Doctor biography..." /></label>
  
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block"><span className="mb-1.5 block font-montserrat text-[9px] font-semibold uppercase tracking-[0.1em] text-[#80755f]">Areas of expertise (one per line)</span><textarea rows={5} value={lines(form.expertise)} onChange={(event) => update("expertise", parseLines(event.target.value))} className="w-full rounded-xl border border-[#334b39]/15 bg-[#fffcf3] px-3 py-3 font-montserrat text-xs leading-5 outline-none focus:border-[#4f6442]" /></label>
                  <label className="block"><span className="mb-1.5 block font-montserrat text-[9px] font-semibold uppercase tracking-[0.1em] text-[#80755f]">Education & credentials (one per line)</span><textarea rows={5} value={lines(form.credentials)} onChange={(event) => update("credentials", parseLines(event.target.value))} className="w-full rounded-xl border border-[#334b39]/15 bg-[#fffcf3] px-3 py-3 font-montserrat text-xs leading-5 outline-none focus:border-[#4f6442]" /></label>
                </div>
  
                <label className="block"><span className="mb-1.5 block font-montserrat text-[9px] font-semibold uppercase tracking-[0.1em] text-[#80755f]">Professional affiliations (one per line)</span><textarea rows={3} value={lines(form.affiliations)} onChange={(event) => update("affiliations", parseLines(event.target.value))} className="w-full rounded-xl border border-[#334b39]/15 bg-[#fffcf3] px-3 py-3 font-montserrat text-xs leading-5 outline-none focus:border-[#4f6442]" /></label>
                </div>
                <div className="border-t border-[#80755F]/15 bg-[#F7F2E8] px-5 py-6 sm:px-7 sm:py-7">
                  <p className="font-montserrat text-[9px] font-semibold uppercase tracking-[0.16em] text-[#80755F]">04 · Portrait</p>
                  <h3 className="mt-1 font-seasons text-xl">Profile photo</h3>
                  <p className="mt-1 font-montserrat text-[10px] leading-5 text-[#80755F]">Used in the doctor directory and as the homepage fallback image.</p>
                  <div className="mt-4 flex flex-col items-start gap-4 rounded-2xl border border-dashed border-[#80755F]/25 bg-[#FFFCF3] p-4 sm:flex-row sm:items-center">
                    <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl bg-[#E9E4D8]">{imagePreview ? <Image src={imagePreview} alt="Doctor portrait preview" fill sizes="96px" className="object-cover" unoptimized={imagePreview.startsWith("data:")} /> : <span className="grid h-full w-full place-items-center font-montserrat text-[10px] text-[#8B9689]">No photo</span>}</div>
                    <div><input type="file" accept="image/jpeg,image/png,image/webp" aria-label="Doctor portrait" onChange={(event) => handleImage(event, "portrait")} className="block max-w-full font-montserrat text-[10px] text-[#80755f] file:mr-3 file:rounded-full file:border-0 file:bg-[#4c5534] file:px-4 file:py-2 file:font-montserrat file:text-[9px] file:font-semibold file:text-white" /><p className="mt-2 font-montserrat text-[9px] text-[#7A857A]">JPG, PNG, or WebP · up to 5 MB</p></div>
                  </div>
                </div>
  
                <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-2 border-t border-[#80755F]/15 bg-[#FFFCF3]/95 px-5 py-4 shadow-[0_-10px_30px_rgba(38,58,48,0.04)] backdrop-blur sm:px-7">
                  <button type="button" onClick={closeForm} className="min-h-11 rounded-full px-4 font-montserrat text-[10px] font-semibold text-[#667567] hover:bg-[#F2F5EE]">Cancel</button>
                  <button type="button" onClick={() => setPreviewOpen(true)} className="min-h-11 rounded-full border border-[#BFCDBD] px-5 font-montserrat text-[10px] font-semibold text-[#36513C] hover:bg-[#F2F5EE]">Preview</button>
                  <button type="submit" disabled={saving} className="min-h-11 rounded-full bg-[#334B39] px-6 font-montserrat text-[10px] font-semibold text-white hover:bg-[#263A30] disabled:opacity-50">{saving ? "Saving…" : editingId ? "Save changes" : "Add profile"}</button>
                </div>
              </form>
            </section>
          )}
        </div>
      {doctorPendingDelete && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-[#172119]/55 px-5 py-8 backdrop-blur-sm"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setDoctorPendingDelete(null);
          }}
        >
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-doctor-title"
            aria-describedby="delete-doctor-description"
            className="w-full max-w-[440px] rounded-[24px] border border-[#334b39]/10 bg-[#fffcf3] p-6 shadow-2xl sm:p-7"
          >
            {notice && <p role="alert" className="mb-4 rounded-xl bg-[#f3e8e2] px-4 py-3 font-montserrat text-xs text-[#8a5148]">{notice}</p>}
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#f3e8e2] text-[#8a5148]">
              <Icon><path d="M3 6h18M8 6V4h8v2m-9 0 1 14h8l1-14M10 10v6m4-6v6" /></Icon>
            </div>
            <p className="mt-5 font-montserrat text-[9px] font-semibold uppercase tracking-[0.18em] text-[#8a5148]">
              Remove doctor profile
            </p>
            <h2 id="delete-doctor-title" className="font-seasons mt-2 text-2xl text-[#4c5534]">
              Are you sure?
            </h2>
            <p id="delete-doctor-description" className="mt-3 font-montserrat text-xs leading-6 text-[#80755f]">
              You are about to remove <strong className="font-semibold text-[#4c5534]">{doctorPendingDelete.name}</strong> from the doctor directory.
            </p>
            <div className="mt-7 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setDoctorPendingDelete(null)}
                className="min-h-11 rounded-full border border-[#334b39]/20 px-5 font-montserrat text-[9px] font-semibold uppercase tracking-[0.1em] text-[#526557] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4f6442]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmRemoveDoctor}
                disabled={saving}
                className="min-h-11 rounded-full bg-[#8d5148] px-5 font-montserrat text-[9px] font-semibold uppercase tracking-[0.1em] text-white hover:bg-[#754139] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8d5148] disabled:opacity-50"
              >
                {saving ? "Removing…" : "Yes, remove profile"}
              </button>
            </div>
          </section>
        </div>
      )}
      {previewOpen && <div className="scrollbar-hidden fixed inset-0 z-[100] overflow-y-auto bg-[#FFFCF3]" role="dialog" aria-modal="true" aria-label="Doctor changes preview"><div className="sticky top-0 z-[110] flex items-center justify-between gap-3 border-b border-[#80755F]/20 bg-[#293b2e] px-5 py-3 text-white"><p className="font-montserrat text-[10px] font-semibold">Preview · save to publish changes</p><AdminCloseButton onDark label="Close preview" onClick={() => setPreviewOpen(false)} /></div><div inert><DoctorsContent doctors={previewDoctors} /></div></div>}
      </div>
    </main>
  );
}
