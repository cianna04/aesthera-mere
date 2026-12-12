"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import DoctorsContent from "@/app/doctors/DoctorsContent";
import { ChevronLeftIcon, ChevronRightIcon } from "@/components/Icons";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { DoctorPageProfile } from "@/data/doctor-page";
import type { DoctorProfile, DoctorProfileInput } from "@/types/doctor";

type Props = { initialDoctors: DoctorProfile[] };
const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function editableWeeklySchedule(schedule: DoctorProfile["weeklySchedule"]): DoctorProfile["weeklySchedule"] {
  return weekdays.map((day) => {
    const saved = schedule.find((item) => item.day.toLowerCase() === day.toLowerCase());
    return saved ? { ...saved, day } : { day, enabled: false, startTime: "", endTime: "" };
  });
}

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
  const [filter, setFilter] = useState<"all" | "available" | "on-leave">("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [form, setForm] = useState<DoctorProfileInput>(emptyForm);
  const [imagePreview, setImagePreview] = useState("");
  const [homeImagePreview, setHomeImagePreview] = useState("");
  const [notice, setNotice] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [doctorPendingDelete, setDoctorPendingDelete] = useState<DoctorProfile | null>(null);
  const [availabilityDoctor, setAvailabilityDoctor] = useState<DoctorProfile | null>(null);
  const [workingSchedule, setWorkingSchedule] = useState<DoctorProfile["weeklySchedule"]>([]);
  const [workingHoursEdited, setWorkingHoursEdited] = useState(false);
  const [scheduleVerified, setScheduleVerified] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(new Date(2026, 10, 1));
  const [leaveStartDate, setLeaveStartDate] = useState("");
  const [leaveEndDate, setLeaveEndDate] = useState("");
  const formSectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (isFormOpen) {
      formSectionRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }
  }, [isFormOpen, editingId]);

  function isDoctorOnLeave(doctor: DoctorProfile) {
    if (!doctor.leaveStartDate || !doctor.leaveEndDate) return false;
    const today = new Date().toISOString().slice(0, 10);
    return today >= doctor.leaveStartDate && today <= doctor.leaveEndDate;
  }

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    return doctors.filter((doctor) => {
      const matchesText = !term || [doctor.name, doctor.title, doctor.tagline].some((value) => value.toLowerCase().includes(term));
      const onLeave = isDoctorOnLeave(doctor);
      const matchesFilter = filter === "all" || (filter === "available" ? !onLeave : onLeave);
      return matchesText && matchesFilter;
    });
  }, [doctors, filter, query]);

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

  function openAvailability(doctor: DoctorProfile) {
    setNotice("");
    setAvailabilityDoctor(doctor);
    setWorkingSchedule(editableWeeklySchedule(doctor.weeklySchedule));
    setWorkingHoursEdited(false);
    setScheduleVerified(doctor.scheduleVerified === true);
    setLeaveStartDate(doctor.leaveStartDate ?? "");
    setLeaveEndDate(doctor.leaveEndDate ?? "");
    setCalendarMonth(new Date());
  }

  function updateWorkingDay(day: string, changes: Partial<DoctorProfile["weeklySchedule"][number]>) {
    setWorkingHoursEdited(true);
    setScheduleVerified(false);
    setWorkingSchedule((current) => current.map((item) => item.day === day ? { ...item, ...changes } : item));
  }

  async function saveAvailability() {
    if (!availabilityDoctor) return;
    if ((leaveStartDate && !leaveEndDate) || (!leaveStartDate && leaveEndDate) || (leaveStartDate && leaveEndDate && leaveEndDate < leaveStartDate)) {
      setNotice("Please select a valid leave date range, or clear both dates.");
      return;
    }
    if (workingSchedule.some((day) => day.enabled && (!day.startTime || !day.endTime || day.endTime <= day.startTime))) {
      setNotice("Set a start and end time for each working day. The end time must be later.");
      return;
    }
    if (scheduleVerified && !workingSchedule.some((day) => day.enabled)) {
      setNotice("Set at least one working day before verifying this schedule.");
      return;
    }
    setSaving(true);
    try {
      const response = await fetch("/api/admin/doctors", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: availabilityDoctor.id, doctor: {
          ...availabilityDoctor, weeklySchedule: workingHoursEdited ? workingSchedule : availabilityDoctor.weeklySchedule,
          scheduleVerified,
          leaveStartDate: leaveStartDate || null, leaveEndDate: leaveEndDate || null,
        } }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to save availability.");
      setDoctors((current) => current.map((item) => item.id === availabilityDoctor.id ? result.doctor as DoctorProfile : item));
      setAvailabilityDoctor(null);
      setNotice("Availability saved to Supabase.");
      router.refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to save availability.");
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
    <main className="min-h-screen bg-[#FFFCF3] pb-16 text-[#4C5534]">
      <header className="border-b border-[#80755F]/15 bg-[#F1EBDD] px-6 py-7 md:px-10">
        <div className="mx-auto flex max-w-[1280px] flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <p className="font-montserrat text-[9px] font-semibold uppercase tracking-[0.18em] text-[#80755F]">Website management</p>
            <h1 className="mt-2 font-seasons text-[clamp(2.2rem,4vw,3.2rem)] leading-none text-[#4C5534]">Doctors</h1>
          </div>
          <button type="button" onClick={() => setPreviewOpen(true)} className="min-h-10 rounded-full border border-[#4c5534]/25 px-5 font-montserrat text-[9px] font-semibold uppercase text-[#4c5534]">Preview website</button>
        </div>
      </header>
      <div className="mx-auto max-w-[1280px] px-6 pt-7 md:px-10">
        {notice && <p role="status" className="mb-4 rounded-xl border border-[#4c5534]/15 bg-[#edf2ea] px-4 py-3 font-montserrat text-[10px] text-[#4f6442]">{notice}</p>}

        <section className="mt-6 grid grid-cols-4 gap-3" aria-label="Doctor profile summary">
          {[["Total profiles", doctors.length], ["Available", doctors.filter((doctor) => !isDoctorOnLeave(doctor)).length], ["On leave", doctors.filter((doctor) => isDoctorOnLeave(doctor)).length]].map(([label, value]) => (
            <article key={String(label)} className="rounded-[20px] border border-[#334b39]/10 bg-white/75 p-5">
              <p className="font-seasons text-3xl text-[#4c5534]">{value}</p>
              <p className="mt-2 font-montserrat text-[10px] font-semibold text-[#80755f]">{label}</p>
            </article>
          ))}
          <div className="flex items-center">
            <button type="button" onClick={startNew} disabled={saving} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[18px] bg-[#4C5534] px-5 font-montserrat text-[10px] font-semibold uppercase tracking-[0.1em] text-white transition-colors hover:bg-[#35452F] disabled:opacity-50">
              <Icon><path d="M12 5v14M5 12h14" /></Icon> Add doctor
            </button>
          </div>
        </section>

        <div className="mt-5 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(380px,0.9fr)]">
          <section className="overflow-hidden rounded-[24px] border border-[#334b39]/10 bg-white/80">
            <div className="grid gap-3 border-b border-[#334b39]/10 p-4 sm:grid-cols-[1fr_auto] sm:items-center sm:p-5">
              <label className="flex min-h-11 items-center gap-2 rounded-xl border border-[#334b39]/10 bg-[#f5f1e7] px-3">
                <Icon><circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" /></Icon>
                <span className="sr-only">Search doctor profiles</span>
                <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search doctor profiles..." className="min-w-0 flex-1 bg-transparent font-montserrat text-[10px] outline-none" />
              </label>
              <div className="flex rounded-full bg-[#edf0e8] p-1">
                {(["all", "available", "on-leave"] as const).map((item) => <button key={item} type="button" onClick={() => setFilter(item)} className={`min-h-9 rounded-full px-3 font-montserrat text-[8px] font-bold uppercase tracking-[0.08em] ${filter === item ? "bg-white text-[#36513c] shadow-sm" : "text-[#858c85]"}`}>{item}</button>)}
              </div>
            </div>
            <div className="divide-y divide-[#334b39]/8">
              {visible.map((doctor) => (
                <article key={doctor.id} className="flex items-center gap-3 p-4 sm:p-5">
                  <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-full bg-[#e9e4d8]">
                    {doctor.image ? <Image src={doctor.image} alt={doctor.name} fill sizes="56px" className="object-cover" unoptimized={doctor.image.startsWith("data:")} /> : <span className="grid h-full w-full place-items-center font-seasons text-xl text-[#4f6442]">{doctor.name.split(" ").slice(-1)[0]?.slice(0, 1)}</span>}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-montserrat text-[11px] font-semibold text-[#39473d]">{doctor.name}</h2>
                    <p className="mt-1 truncate font-montserrat text-[9px] text-[#80755f]">{doctor.title}</p>
                    <span className={`mt-2 inline-flex rounded-full px-2.5 py-1 font-montserrat text-[8px] font-bold uppercase ${isDoctorOnLeave(doctor) ? "bg-[#f1eee6] text-[#80755f]" : "bg-[#e8eee3] text-[#4f6442]"}`}>{isDoctorOnLeave(doctor) ? "On leave" : doctor.leaveStartDate && doctor.leaveStartDate > new Date().toISOString().slice(0, 10) ? "Leave scheduled" : "Available"}</span>
                  </div>
                  <div className="flex shrink-0 flex-col gap-1.5 sm:flex-row">
                    <button type="button" onClick={() => editDoctor(doctor)} className="min-h-8 rounded-full border border-[#334b39]/15 px-3 font-montserrat text-[8px] font-bold uppercase text-[#4c5534]">Edit</button>
                    <button type="button" onClick={() => openAvailability(doctor)} className="min-h-8 rounded-full border border-[#334b39]/15 px-3 font-montserrat text-[8px] font-bold uppercase text-[#4c5534]">Availability</button>
                    <button type="button" onClick={() => removeDoctor(doctor)} aria-label={`Remove ${doctor.name}`} className="min-h-8 rounded-full border border-[#8a5148]/25 px-3 font-montserrat text-[8px] font-bold uppercase text-[#8a5148]">Remove</button>
                  </div>
                </article>
              ))}
              {!visible.length && <p className="p-12 text-center font-montserrat text-xs text-[#80755f]">No doctor profiles match your search.</p>}
            </div>
          </section>

          {isFormOpen && (
            <section ref={formSectionRef} className="scroll-mt-8 rounded-[24px] border border-[#334b39]/10 bg-white/80 p-5 sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-montserrat text-[9px] font-semibold uppercase tracking-[0.16em] text-[#80755f]">{editingId ? "Edit profile" : "New profile"}</p>
                  <h2 className="font-seasons mt-2 text-2xl text-[#4c5534]">{editingId ? "Update doctor details" : "Add a doctor"}</h2>
                </div>
                <button type="button" onClick={closeForm} className="font-montserrat text-[9px] font-bold uppercase text-[#4f6442]">Close</button>
              </div>
  
              <form onSubmit={saveDoctor} className="mt-5 space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block sm:col-span-2"><span className="mb-1.5 block font-montserrat text-[9px] font-semibold uppercase tracking-[0.1em] text-[#80755f]">Full name *</span><input required value={form.name} onChange={(event) => update("name", event.target.value)} className="min-h-11 w-full rounded-xl border border-[#334b39]/15 bg-[#fffcf3] px-3 font-montserrat text-xs outline-none focus:border-[#4f6442]" placeholder="e.g. Dr. Jane Dela Cruz" /></label>
                  <label className="block"><span className="mb-1.5 block font-montserrat text-[9px] font-semibold uppercase tracking-[0.1em] text-[#80755f]">Display name</span><input value={form.shortName} onChange={(event) => update("shortName", event.target.value)} className="min-h-11 w-full rounded-xl border border-[#334b39]/15 bg-[#fffcf3] px-3 font-montserrat text-xs outline-none focus:border-[#4f6442]" placeholder="Dr. Jane" /></label>
                  <label className="block"><span className="mb-1.5 block font-montserrat text-[9px] font-semibold uppercase tracking-[0.1em] text-[#80755f]">Professional title</span><input value={form.title} onChange={(event) => update("title", event.target.value)} className="min-h-11 w-full rounded-xl border border-[#334b39]/15 bg-[#fffcf3] px-3 font-montserrat text-xs outline-none focus:border-[#4f6442]" placeholder="Aesthetic Physician" /></label>
                </div>
  
                <label className="block"><span className="mb-1.5 block font-montserrat text-[9px] font-semibold uppercase tracking-[0.1em] text-[#80755f]">Tagline</span><input value={form.tagline} onChange={(event) => update("tagline", event.target.value)} className="min-h-11 w-full rounded-xl border border-[#334b39]/15 bg-[#fffcf3] px-3 font-montserrat text-xs outline-none focus:border-[#4f6442]" placeholder="Specialties or professional focus" /></label>
                <div className="grid gap-3 rounded-2xl border border-[#334b39]/10 bg-[#f5f1e7] p-4">
                  <p className="font-montserrat text-[9px] font-semibold uppercase tracking-[0.1em] text-[#80755f]">Homepage doctor card</p>
                  <label className="block"><span className="mb-1.5 block font-montserrat text-[9px] font-semibold uppercase tracking-[0.1em] text-[#80755f]">Short description</span><textarea rows={2} value={form.homeSummary} onChange={(event) => update("homeSummary", event.target.value)} className="w-full rounded-xl border border-[#334b39]/15 bg-[#fffcf3] px-3 py-3 font-montserrat text-xs leading-5 outline-none focus:border-[#4f6442]" /></label>
                  <div>
                    <p className="mb-1.5 font-montserrat text-[9px] font-semibold uppercase tracking-[0.1em] text-[#80755f]">Homepage card image (optional)</p>
                    {homeImagePreview && <div className="relative mb-3 h-28 w-24 overflow-hidden rounded-xl bg-[#e9e4d8]"><Image src={homeImagePreview} alt="Homepage card image preview" fill sizes="96px" className="object-cover" unoptimized={homeImagePreview.startsWith("data:")} /></div>}
                    <input type="file" accept="image/jpeg,image/png,image/webp" aria-label="Homepage card image" onChange={(event) => handleImage(event, "home")} className="block w-full font-montserrat text-[10px] text-[#80755f] file:mr-3 file:rounded-full file:border-0 file:bg-[#4c5534] file:px-4 file:py-2 file:font-montserrat file:text-[9px] file:font-semibold file:text-white" />
                    {form.homeImage && <button type="button" onClick={() => { update("homeImage", ""); setHomeImagePreview(""); }} className="mt-2 font-montserrat text-[9px] font-semibold text-[#4c5534]">Use portrait instead</button>}
                    <p className="mt-2 font-montserrat text-[9px] text-[#80755f]">Uses the profile portrait when no separate image is selected.</p>
                  </div>
                </div>
                <label className="block"><span className="mb-1.5 block font-montserrat text-[9px] font-semibold uppercase tracking-[0.1em] text-[#80755f]">Biography (one paragraph per line)</span><textarea rows={4} value={lines(form.biography)} onChange={(event) => update("biography", parseLines(event.target.value))} className="w-full rounded-xl border border-[#334b39]/15 bg-[#fffcf3] px-3 py-3 font-montserrat text-xs leading-6 outline-none focus:border-[#4f6442]" placeholder="Doctor biography..." /></label>
  
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block"><span className="mb-1.5 block font-montserrat text-[9px] font-semibold uppercase tracking-[0.1em] text-[#80755f]">Areas of expertise (one per line)</span><textarea rows={5} value={lines(form.expertise)} onChange={(event) => update("expertise", parseLines(event.target.value))} className="w-full rounded-xl border border-[#334b39]/15 bg-[#fffcf3] px-3 py-3 font-montserrat text-xs leading-5 outline-none focus:border-[#4f6442]" /></label>
                  <label className="block"><span className="mb-1.5 block font-montserrat text-[9px] font-semibold uppercase tracking-[0.1em] text-[#80755f]">Education & credentials (one per line)</span><textarea rows={5} value={lines(form.credentials)} onChange={(event) => update("credentials", parseLines(event.target.value))} className="w-full rounded-xl border border-[#334b39]/15 bg-[#fffcf3] px-3 py-3 font-montserrat text-xs leading-5 outline-none focus:border-[#4f6442]" /></label>
                </div>
  
                <label className="block"><span className="mb-1.5 block font-montserrat text-[9px] font-semibold uppercase tracking-[0.1em] text-[#80755f]">Professional affiliations (one per line)</span><textarea rows={3} value={lines(form.affiliations)} onChange={(event) => update("affiliations", parseLines(event.target.value))} className="w-full rounded-xl border border-[#334b39]/15 bg-[#fffcf3] px-3 py-3 font-montserrat text-xs leading-5 outline-none focus:border-[#4f6442]" /></label>
  
                <div className="rounded-2xl border border-dashed border-[#334b39]/20 bg-[#f5f1e7] p-4">
                  <p className="font-montserrat text-[9px] font-semibold uppercase tracking-[0.1em] text-[#80755f]">Doctor portrait</p>
                  {imagePreview && <div className="relative mt-3 h-40 w-32 overflow-hidden rounded-xl bg-[#e9e4d8]"><Image src={imagePreview} alt="Doctor portrait preview" fill sizes="128px" className="object-cover" unoptimized={imagePreview.startsWith("data:")} /></div>}
                  <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => handleImage(event, "portrait")} className="mt-3 block w-full font-montserrat text-[10px] text-[#80755f] file:mr-3 file:rounded-full file:border-0 file:bg-[#4c5534] file:px-4 file:py-2 file:font-montserrat file:text-[9px] file:font-semibold file:text-white" />
                </div>
  
                <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#334b39]/10 pt-4">
                  <button type="button" onClick={() => setPreviewOpen(true)} className="min-h-11 rounded-full border border-[#4c5534]/25 px-5 font-montserrat text-[9px] font-semibold uppercase text-[#4c5534]">Preview changes</button>
                  <button type="submit" disabled={saving} className="min-h-11 rounded-full bg-[#4c5534] px-6 font-montserrat text-[10px] font-semibold uppercase tracking-[0.1em] text-white hover:bg-[#3d472a] disabled:opacity-50">{saving ? "Saving…" : editingId ? "Save changes" : "Add profile"}</button>
                </div>
              </form>
            </section>
          )}
        </div>
      {availabilityDoctor && (
        <div className="scrollbar-hidden fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-[#172119]/55 px-4 py-8 backdrop-blur-sm" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setAvailabilityDoctor(null); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="doctor-availability-title" className="my-auto w-full max-w-[760px] rounded-[24px] border border-[#334b39]/10 bg-[#fffcf3] p-6 shadow-2xl sm:p-8">
            {notice && <p role="alert" className="mb-4 rounded-xl bg-[#f3e8e2] px-4 py-3 font-montserrat text-xs text-[#8a5148]">{notice}</p>}
            <div className="flex items-start justify-between gap-4">
              <div><p className="font-montserrat text-[9px] font-semibold uppercase tracking-[0.18em] text-[#80755f]">Doctor schedule</p><h2 id="doctor-availability-title" className="font-seasons mt-2 text-2xl text-[#4c5534]">Availability</h2><p className="mt-2 font-montserrat text-xs text-[#80755f]">{availabilityDoctor.name}</p></div>
              <button type="button" onClick={() => setAvailabilityDoctor(null)} className="font-montserrat text-[9px] font-bold uppercase text-[#4f6442]">Close</button>
            </div>

            <div className="mt-7">
              <h3 className="font-montserrat text-[10px] font-semibold uppercase tracking-[0.12em] text-[#4c5534]">Weekly working hours</h3>
              <p className="mt-2 font-montserrat text-[10px] leading-5 text-[#80755f]">Turn on a day and enter its hours. Days without saved hours start as off.</p>
              <div className="mt-3 divide-y divide-[#334b39]/10 border-y border-[#334b39]/10">
                {workingSchedule.map((day) => (
                  <div key={day.day} className="grid items-center gap-3 py-3 sm:grid-cols-[110px_80px_1fr_1fr]">
                    <span className="font-montserrat text-[11px] text-[#4c5534]">{day.day}</span>
                    <label className="flex items-center gap-2 font-montserrat text-[9px] text-[#80755f]"><input type="checkbox" checked={day.enabled} onChange={(event) => updateWorkingDay(day.day, { enabled: event.target.checked })} className="h-4 w-4 accent-[#4c5534]" /> Working</label>
                    <label className="flex items-center gap-2 font-montserrat text-[9px] text-[#80755f]">From <input aria-label={day.day + " start time"} type="time" disabled={!day.enabled} value={day.startTime} onChange={(event) => updateWorkingDay(day.day, { startTime: event.target.value })} className="min-h-9 min-w-0 rounded-lg border border-[#334b39]/15 bg-white px-2 text-[11px] text-[#4c5534] disabled:opacity-40" /></label>
                    <label className="flex items-center gap-2 font-montserrat text-[9px] text-[#80755f]">To <input aria-label={day.day + " end time"} type="time" disabled={!day.enabled} value={day.endTime} onChange={(event) => updateWorkingDay(day.day, { endTime: event.target.value })} className="min-h-9 min-w-0 rounded-lg border border-[#334b39]/15 bg-white px-2 text-[11px] text-[#4c5534] disabled:opacity-40" /></label>
                  </div>
                ))}
              </div>
              <label className="mt-4 flex items-start gap-3 rounded-xl bg-[#f5f1e7] p-4 font-montserrat text-[10px] leading-5 text-[#4c5534]"><input type="checkbox" checked={scheduleVerified} onChange={(event) => setScheduleVerified(event.target.checked)} className="mt-0.5 h-4 w-4 accent-[#4c5534]" />I have verified these working hours. Show doctor-specific preferred times on the website.</label>
            </div>

            <div className="mt-8">
              <div className="flex items-center justify-between"><h3 className="font-montserrat text-[10px] font-semibold uppercase tracking-[0.12em] text-[#4c5534]">Leave dates</h3><span className="font-montserrat text-[9px] text-[#80755f]">Select start, then end</span></div>
              <div className="mt-3 rounded-2xl border border-[#334b39]/10 bg-white p-4 sm:p-5">
                <div className="mb-4 flex items-center justify-between">
                  <button type="button" aria-label="Previous month" onClick={() => setCalendarMonth((month) => new Date(month.getFullYear(), month.getMonth() - 1, 1))} className="grid h-9 w-9 place-items-center rounded-full text-[#4c5534] hover:bg-[#f5f1e7]"><ChevronLeftIcon className="h-4 w-4" /></button>
                  <h4 className="font-montserrat text-xs font-semibold text-[#4c5534]">{calendarMonth.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</h4>
                  <button type="button" aria-label="Next month" onClick={() => setCalendarMonth((month) => new Date(month.getFullYear(), month.getMonth() + 1, 1))} className="grid h-9 w-9 place-items-center rounded-full text-[#4c5534] hover:bg-[#f5f1e7]"><ChevronRightIcon className="h-4 w-4" /></button>
                </div>
                <div className="grid grid-cols-7 gap-1 text-center">
                  {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((day) => <span key={day} className="py-2 font-montserrat text-[9px] font-semibold text-[#80755f]">{day}</span>)}
                  {Array.from({ length: new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1).getDay() }, (_, index) => <span key={"blank-" + index} />)}
                  {Array.from({ length: new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 0).getDate() }, (_, index) => {
                    const value = `${calendarMonth.getFullYear()}-${String(calendarMonth.getMonth() + 1).padStart(2, "0")}-${String(index + 1).padStart(2, "0")}`;
                    const selected = value === leaveStartDate || value === leaveEndDate;
                    const inRange = Boolean(leaveStartDate && leaveEndDate && value > leaveStartDate && value < leaveEndDate);
                    return <button key={value} type="button" onClick={() => {
                      if (!leaveStartDate || leaveEndDate || value < leaveStartDate) { setLeaveStartDate(value); setLeaveEndDate(""); }
                      else setLeaveEndDate(value);
                    }} className={`mx-auto grid h-9 w-9 place-items-center rounded-full font-montserrat text-[10px] ${selected ? "bg-[#4c5534] text-white" : inRange ? "bg-[#e8eee3] text-[#4c5534]" : "text-[#4c5534] hover:bg-[#f5f1e7]"}`}>{index + 1}</button>;
                  })}
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3 border-t border-[#334b39]/10 pt-4">
                  <div><p className="font-montserrat text-[8px] font-semibold uppercase text-[#80755f]">Start date</p><p className="mt-1 font-montserrat text-[11px] text-[#4c5534]">{leaveStartDate || "Not selected"}</p></div>
                  <div><p className="font-montserrat text-[8px] font-semibold uppercase text-[#80755f]">End date</p><p className="mt-1 font-montserrat text-[11px] text-[#4c5534]">{leaveEndDate || "Not selected"}</p></div>
                </div>
              </div>
            </div>
            <div className="mt-7 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" onClick={() => { setLeaveStartDate(""); setLeaveEndDate(""); }} className="min-h-11 rounded-full border border-[#334b39]/20 px-5 font-montserrat text-[9px] font-semibold uppercase text-[#526557]">Clear leave</button>
              <button type="button" onClick={saveAvailability} disabled={saving} className="min-h-11 rounded-full bg-[#4c5534] px-6 font-montserrat text-[9px] font-semibold uppercase text-white disabled:opacity-50">{saving ? "Saving…" : "Save availability"}</button>
            </div>
          </section>
        </div>
      )}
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
      {previewOpen && <div className="scrollbar-hidden fixed inset-0 z-[100] overflow-y-auto bg-[#FFFCF3]" role="dialog" aria-modal="true" aria-label="Doctor changes preview"><div className="sticky top-0 z-[110] flex items-center justify-between gap-3 border-b border-[#80755F]/20 bg-[#293b2e] px-5 py-3 text-white"><p className="font-montserrat text-[10px] font-semibold">Preview · save to publish changes</p><button type="button" onClick={() => setPreviewOpen(false)} className="min-h-9 rounded-full border border-white/30 px-4 font-montserrat text-[9px] font-semibold uppercase">Close preview</button></div><div inert><DoctorsContent doctors={previewDoctors} /></div></div>}
      </div>
    </main>
  );
}
