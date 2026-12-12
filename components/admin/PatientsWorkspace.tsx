"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type SVGProps } from "react";
import AdminSelect from "@/components/admin/AdminSelect";
import PatientEditor from "@/components/admin/PatientEditor";
import { clinicWorkspaceHref } from "@/lib/admin-role-access";
import { suggestedBookings, type PatientBooking, type PatientBookingLink, type PatientHistory } from "@/lib/patient-history";
import { PATIENT_STATUSES, type PatientInput, type PatientRecord } from "@/lib/patient-records";
import { adminRequestHeaders } from "@/lib/admin-client-access";

type IconProps = SVGProps<SVGSVGElement>;
type PatientPhoto = { id: string; patient_id: string; caption: string; uploaded_at: string };
type ConsentSummary = { id: string; patient_id: string; target_kind: string; target_id: string;
  status: string; website_use: boolean; signed_at: string };
type Setup = { links: boolean; photos: boolean; consents: boolean };
type LoadState = "loading" | "locked" | "ready" | "error";

const statusClass: Record<PatientRecord["status"], string> = {
  Active: "bg-[#e7efe5] text-[#4d6e54]",
  New: "bg-[#f3eadb] text-[#85683d]",
  Inactive: "bg-[#eceae6] text-[#77766f]",
};

function Icon({ children, ...props }: IconProps) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" {...props}>{children}</svg>;
}

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "PA";
}

function dateLabel(value?: string | null) {
  if (!value) return "Not provided";
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T00:00:00+08:00`).toLocaleDateString("en-PH", { month: "long", day: "numeric", year: "numeric" });
  }
  return value;
}

export default function PatientsWorkspace() {
  const pathname = usePathname();
  const workspaceHref = (href: string) => clinicWorkspaceHref(href, pathname);
  const [patients, setPatients] = useState<PatientRecord[]>([]);
  const [links, setLinks] = useState<PatientBookingLink[]>([]);
  const [bookings, setBookings] = useState<PatientBooking[]>([]);
  const [history, setHistory] = useState<PatientHistory[]>([]);
  const [photos, setPhotos] = useState<PatientPhoto[]>([]);
  const [consents, setConsents] = useState<ConsentSummary[]>([]);
  const [setup, setSetup] = useState<Setup>({ links: false, photos: false, consents: false });
  const [truncated, setTruncated] = useState(false);
  const [state, setState] = useState<LoadState>("loading");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All patients");
  const [selectedId, setSelectedId] = useState("");
  const [tab, setTab] = useState<"overview" | "history" | "photos" | "consent">("overview");
  const [editor, setEditor] = useState<"new" | string | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [photoCaption, setPhotoCaption] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [bookingQuery, setBookingQuery] = useState("");
  const [archiveConfirm, setArchiveConfirm] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) setState("loading");
    try {
      const authHeaders = await adminRequestHeaders();
      if (!authHeaders) {
        setPatients([]);
        setLinks([]);
        setHistory([]);
        setState("locked");
        return;
      }
      const response = await fetch("/api/admin/patients", {
        headers: authHeaders,
        cache: "no-store",
      });
      if (response.status === 401 || response.status === 403) {
        setPatients([]);
        setLinks([]);
        setHistory([]);
        setState("locked");
        return;
      }
      if (!response.ok) throw new Error("Could not load patient records.");
      const result = await response.json() as { patients: PatientRecord[]; links: PatientBookingLink[];
        bookings: PatientBooking[]; history: PatientHistory[]; photos: PatientPhoto[];
        consents: ConsentSummary[]; setup: Setup; truncated: boolean };
      if (![result.patients, result.links, result.bookings, result.history, result.photos, result.consents]
        .every(Array.isArray) || !result.setup) throw new Error("Invalid patient response.");
      setPatients(result.patients);
      setLinks(result.links);
      setBookings(result.bookings);
      setHistory(result.history);
      setPhotos(result.photos);
      setConsents(result.consents);
      setSetup(result.setup);
      setTruncated(result.truncated);
      setSelectedId((current) => result.patients.some((patient) => patient.id === current) ? current : result.patients[0]?.id ?? "");
      setState("ready");
    } catch (error) {
      setState("error");
      setMessage(error instanceof Error ? error.message : "Could not load patient records. Please try again.");
    }
  }, []);

  useEffect(() => {
    queueMicrotask(() => { void load(); });
  }, [load]);

  useEffect(() => { const refresh = () => { void load(true); }; window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh); }, [load]);

  useEffect(() => {
    const selectFromHash = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (id.startsWith("PAT-")) setSelectedId(id);
    };
    selectFromHash();
    window.addEventListener("hashchange", selectFromHash);
    return () => window.removeEventListener("hashchange", selectFromHash);
  }, []);

  const linkedBookings = history;

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    return patients.filter((patient) =>
      (status === "All patients" || patient.status === status) &&
      (!term || [patient.id, patient.name, patient.phone, patient.email].some((value) => value.toLowerCase().includes(term))),
    );
  }, [patients, query, status]);

  const selected = visible.find((patient) => patient.id === selectedId) ?? visible[0] ?? null;
  const selectedBookings = selected
    ? linkedBookings.filter((booking) => booking.patientId === selected.id).sort((a, b) => `${b.date ?? ""} ${b.time ?? ""}`.localeCompare(`${a.date ?? ""} ${a.time ?? ""}`))
    : [];
  const completedBookings = selectedBookings.filter((booking) => booking.status.toLowerCase() === "completed");
  const scheduledBookings = selectedBookings.filter((booking) => !["completed", "cancelled", "no-show"].includes(booking.status.toLowerCase()));
  const firstVisit = completedBookings.at(-1)?.date;
  const lastVisit = completedBookings[0]?.date;
  const editingPatient = editor && editor !== "new" ? patients.find((patient) => patient.id === editor) ?? null : null;
  const selectedPhotos = selected ? photos.filter((photo) => photo.patient_id === selected.id) : [];
  const selectedConsents = selected ? consents.filter((consent) => consent.patient_id === selected.id) : [];
  const suggestions = selected ? suggestedBookings(selected, bookings, links) : [];
  const availableBookings = bookingQuery.trim() ? bookings.filter((booking) => {
    const term = bookingQuery.trim().toLowerCase();
    return !links.some((link) => link.booking_request_id === booking.id) &&
      [booking.id, booking.first_name, booking.last_name, booking.email, booking.phone]
        .some((value) => value.toLowerCase().includes(term));
  }).slice(0, 10) : suggestions.slice(0, 10);

  async function viewPatient(patient: PatientRecord) {
    setSelectedId(patient.id);
    setTab("overview");
    try {
      const response = await fetch("/api/admin/audit-logs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ patientId: patient.id }) });
      if (!response.ok) throw new Error("Patient view could not be recorded.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The patient view could not be recorded.");
    }
  }

  async function savePatient(input: PatientInput) {
    if (saving) return;
    setSaving(true);
    setMessage("");
    try {
      const authHeaders = await adminRequestHeaders();
      if (!authHeaders) {
        setState("locked");
        return;
      }
      const response = await fetch("/api/admin/patients", {
        method: editingPatient ? "PATCH" : "POST",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify(editingPatient ? { id: editingPatient.id, patient: input, expectedUpdatedAt: editingPatient.updatedAt } : input),
      });
      if (!response.ok) {
        const result = await response.json() as { error?: string };
        throw new Error(result.error || "Patient could not be saved.");
      }
      const result = await response.json() as { patient: PatientRecord };
      await load(true);
      setSelectedId(result.patient.id);
      setEditor(null);
      setMessage(`${result.patient.name} was ${editingPatient ? "updated" : "added"}.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Patient could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function changeLink(bookingRequestId: string, action: "link" | "unlink") {
    if (!selected || saving) return;
    setSaving(true); setMessage("");
    try {
      const authHeaders = await adminRequestHeaders();
      if (!authHeaders) { setState("locked"); return; }
      const response = await fetch("/api/admin/patients", { method: "PATCH",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({ id: selected.id, bookingRequestId, action }) });
      if (!response.ok) { const body = await response.json() as { error?: string }; throw new Error(body.error || "Could not update booking link."); }
      await load(true);
      setMessage(action === "link" ? "Booking linked to this patient." : "Booking unlinked from this patient.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not update booking link."); }
    finally { setSaving(false); }
  }

  async function archivePatient() {
    if (!selected || saving) return;
    setArchiveConfirm(false); setSaving(true); setMessage("");
    try {
      const authHeaders = await adminRequestHeaders();
      if (!authHeaders) { setState("locked"); return; }
      const { id, updatedAt, ...rest } = selected;
      const response = await fetch("/api/admin/patients", { method: "PATCH",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({ id, expectedUpdatedAt: updatedAt, patient: { ...rest, status: "Inactive" } }) });
      if (!response.ok) { const body = await response.json() as { error?: string }; throw new Error(body.error || "Could not archive patient."); }
      await load(true); setMessage("Patient archived. The record and history are preserved.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not archive patient."); }
    finally { setSaving(false); }
  }

  async function uploadPhoto() {
    if (!selected || !photoFile || saving) return;
    setSaving(true); setMessage("");
    try {
      const authHeaders = await adminRequestHeaders();
      if (!authHeaders) { setState("locked"); return; }
      const body = new FormData(); body.set("patientId", selected.id); body.set("caption", photoCaption); body.set("image", photoFile);
      const response = await fetch("/api/admin/patients/photos", { method: "POST", headers: authHeaders, body });
      if (!response.ok) { const result = await response.json() as { error?: string }; throw new Error(result.error || "Could not upload photo."); }
      setPhotoFile(null); setPhotoCaption(""); await load(true); setMessage("Concern photo uploaded privately.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not upload photo."); }
    finally { setSaving(false); }
  }

  async function removePhoto(photoId: string) {
    if (saving) return;
    setSaving(true); setMessage("");
    try {
      const authHeaders = await adminRequestHeaders();
      if (!authHeaders) { setState("locked"); return; }
      const response = await fetch("/api/admin/patients/photos", { method: "DELETE", headers: { ...authHeaders, "Content-Type": "application/json" }, body: JSON.stringify({ id: photoId }) });
      if (!response.ok) { const result = await response.json() as { error?: string }; throw new Error(result.error || "Could not remove photo."); }
      await load(true); setMessage("Concern photo removed from the patient view.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not remove photo."); }
    finally { setSaving(false); }
  }

  if (state === "loading") return <main className="p-8 font-montserrat text-sm text-[#667068]">Loading patient records…</main>;
  if (state === "locked") return <main className="p-8"><section className="rounded-2xl border border-[#80755F]/20 bg-[#F7F2E8] p-6"><h1 className="font-seasons text-3xl text-[#304534]">Secure patient access is needed</h1><p className="mt-2 font-montserrat text-xs leading-6 text-[#667068]">Patient records require an approved Supabase Auth session.</p></section></main>;
  if (state === "error") return <main className="p-8"><div role="alert" className="rounded-2xl border border-[#9a4d42]/20 bg-[#f7e9e5] p-6 font-montserrat text-xs text-[#8d4a40]">{message}<button type="button" onClick={() => void load()} className="ml-4 underline">Try again</button></div></main>;

  return (
    <main className="px-5 pb-16 pt-7 sm:px-8 lg:px-10 lg:pt-10">
      <div className="mx-auto max-w-[1460px]">
        <header className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <div><p className="font-montserrat text-[10px] font-semibold uppercase tracking-[0.2em] text-[#7a8079]">Clinic records</p><h1 className="font-seasons mt-3 text-[clamp(2.4rem,4vw,3.7rem)] leading-none text-[#2e4433]">Patients</h1></div>
          <button type="button" onClick={() => setEditor("new")} className="inline-flex min-h-11 w-fit items-center gap-2 rounded-full bg-[#344c38] px-5 font-montserrat text-[10px] font-semibold uppercase tracking-[0.12em] text-white"><Icon className="h-4 w-4"><path d="M12 5v14M5 12h14" /></Icon>Add patient</button>
        </header>
        {message && <p role="status" className="mt-4 rounded-xl border border-[#334b39]/10 bg-white/75 px-4 py-3 font-montserrat text-[10px] text-[#526557]">{message}</p>}
        {truncated && <p role="status" className="mt-4 rounded-xl bg-[#f3eadb] px-4 py-3 font-montserrat text-[10px] text-[#85683d]">Showing the most recent 1,000 records. Older history may be omitted.</p>}

        <section aria-label="Patient summary" className="mt-7 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[[patients.length, "Patient records"], [patients.filter((patient) => patient.status === "Active").length, "Active patients"], [history.filter((booking) => booking.status.toLowerCase() === "completed").length, "Completed visits"], [history.filter((booking) => booking.status.toLowerCase() === "pending").length, "Pending appointments"]].map(([value, label], index) =>
            <article key={label} className={`rounded-2xl border p-4 sm:p-5 ${index === 3 ? "border-[#b89a6d]/20 bg-[#eee4d3]" : "border-[#334b39]/10 bg-white/70"}`}><p className="font-seasons text-2xl text-[#334b38] sm:text-3xl">{value}</p><p className="mt-2 font-montserrat text-[9px] font-semibold sm:text-[10px]">{label}</p></article>,
          )}
        </section>

        <section className="mt-5 overflow-hidden rounded-[24px] border border-[#334b39]/10 bg-white/75">
          <div className="grid min-h-[680px] xl:grid-cols-[minmax(0,1fr)_390px]">
            <div className="min-w-0 xl:border-r xl:border-[#334b39]/10">
              <div className="grid gap-3 border-b border-[#334b39]/10 p-4 sm:grid-cols-[minmax(220px,1fr)_180px] sm:p-5">
                <label className="flex min-h-11 items-center gap-2 rounded-xl border border-[#334b39]/10 bg-[#f7f6f1] px-3"><span className="sr-only">Search patients</span><Icon className="h-4 w-4 text-[#778078]"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" /></Icon><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name, phone, email, or ID…" className="w-full bg-transparent font-montserrat text-[10px] outline-none" /></label>
                <AdminSelect label="Filter patient status" value={status} onChange={setStatus} filterIcon options={[{ value: "All patients", label: "All patients" }, ...PATIENT_STATUSES.map((item) => ({ value: item, label: item }))]} />
              </div>
              <div className="hidden grid-cols-[1.3fr_1fr_1fr_90px] border-b border-[#334b39]/8 bg-[#faf9f5] px-5 py-3 font-montserrat text-[8px] font-bold uppercase tracking-[0.1em] text-[#8c918c] md:grid"><span>Patient</span><span>Latest appointment</span><span>Last visit</span><span>Status</span></div>
              <div className="divide-y divide-[#334b39]/7">
                {visible.map((patient) => {
                  const patientBookings = linkedBookings.filter((booking) => booking.patientId === patient.id);
                  const patientLatest = patientBookings[0];
                  const patientVisit = patientBookings.find((booking) => booking.status.toLowerCase() === "completed");
                  return <button key={patient.id} type="button" onClick={() => viewPatient(patient)} className={`grid w-full gap-3 px-4 py-4 text-left transition-colors sm:px-5 md:grid-cols-[1.3fr_1fr_1fr_90px] md:items-center ${selected?.id === patient.id ? "bg-[#eef2eb]" : "hover:bg-[#faf9f5]"}`}><span className="flex min-w-0 items-center gap-3"><i className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e3e9df] font-montserrat text-[9px] font-bold not-italic text-[#526b56]">{initials(patient.name)}</i><span className="min-w-0"><b className="block truncate font-montserrat text-[10px] text-[#39473d]">{patient.name}</b><small className="mt-1 block font-montserrat text-[8px] text-[#92978f]">{patient.id} · {patientBookings.length} linked</small></span></span><span className="font-montserrat text-[9px] text-[#59625b]">{patientLatest?.treatment || "No appointments"}<small className="mt-1 block text-[8px] text-[#92978f]">{patientLatest?.doctor || "Not assigned"}</small></span><span className="font-montserrat text-[9px] text-[#59625b]">{dateLabel(patientVisit?.date)}</span><span><i className={`rounded-full px-2.5 py-1.5 font-montserrat text-[8px] font-bold uppercase not-italic ${statusClass[patient.status]}`}>{patient.status}</i></span></button>;
                })}
                {!visible.length && <div className="grid min-h-[360px] place-items-center text-center"><div><p className="font-seasons text-2xl">No patients found</p><p className="mt-2 font-montserrat text-[10px] text-[#8a9089]">Try another search or status.</p></div></div>}
              </div>
            </div>

            <aside className="bg-[#f8f6f0] p-5 sm:p-6">
              {selected ? <>
                <div className="flex items-start justify-between gap-3"><div className="flex items-center gap-3"><span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#344b38] font-seasons text-lg text-white">{initials(selected.name)}</span><span><h2 className="font-seasons text-2xl text-[#2e4433]">{selected.name}</h2><small className="font-montserrat text-[8px] text-[#8b918b]">{selected.id}</small></span></div><span className={`rounded-full px-2.5 py-1.5 font-montserrat text-[8px] font-bold uppercase ${statusClass[selected.status]}`}>{selected.status}</span></div>
                <div className="mt-5 flex flex-wrap gap-2"><button type="button" onClick={() => setEditor(selected.id)} className="min-h-10 flex-1 rounded-full border border-[#344c38]/20 font-montserrat text-[8px] font-bold uppercase tracking-[0.1em]">Edit patient</button><Link href={workspaceHref("/admin/appointments")} className="min-h-10 flex-1 rounded-full bg-[#344c38] px-3 py-3 text-center font-montserrat text-[8px] font-bold uppercase tracking-[0.1em] text-white">View appointments</Link>{selected.status !== "Inactive" && <button type="button" onClick={() => setArchiveConfirm(true)} className="min-h-9 rounded-full px-3 font-montserrat text-[8px] text-[#8d4a40] underline">Archive</button>}</div>
                {archiveConfirm && <div className="mt-3 rounded-xl border border-[#9a4d42]/20 bg-white p-3 font-montserrat text-[9px]"><p>Archive this patient? Their record and booking links will remain available.</p><div className="mt-2 flex gap-3"><button type="button" onClick={() => void archivePatient()} disabled={saving} className="font-bold text-[#8d4a40]">Confirm archive</button><button type="button" onClick={() => setArchiveConfirm(false)}>Cancel</button></div></div>}
                <div className="mt-5 flex rounded-full bg-[#e9ebe5] p-1">{(["overview", "history", "photos", "consent"] as const).map((name) => <button key={name} type="button" onClick={() => setTab(name)} className={`min-h-9 flex-1 rounded-full px-1 font-montserrat text-[8px] font-bold uppercase tracking-[0.08em] ${tab === name ? "bg-white text-[#405b45] shadow-sm" : "text-[#8b918b]"}`}>{name}</button>)}</div>
                {tab === "overview" && <div className="mt-5"><dl className="grid gap-2 sm:grid-cols-2">{[["Phone", selected.phone || "Not provided"], ["Email", selected.email || "Not provided"], ["Birthday", dateLabel(selected.birthday)], ["Source", selected.source || "Not provided"], ["First visit", dateLabel(firstVisit)], ["Last visit", dateLabel(lastVisit)]].map(([label, value]) => <div key={label} className="rounded-2xl bg-white/75 p-4"><dt className="font-montserrat text-[7px] font-semibold uppercase tracking-[0.1em] text-[#9a9f99]">{label}</dt><dd className="mt-2 break-words font-montserrat text-[9px] font-semibold leading-4 text-[#405047]">{value}</dd></div>)}</dl><div className="mt-3 rounded-2xl bg-[#e7e5dc] p-4"><p className="font-montserrat text-[8px] font-bold uppercase tracking-[0.1em] text-[#7f817b]">Clinic note</p><p className="mt-2 whitespace-pre-wrap font-montserrat text-[9px] leading-5 text-[#59625b]">{selected.notes || "No clinic note added."}</p></div></div>}
                {tab === "history" && <div className="mt-5 space-y-5">
                  <section><h3 className="font-montserrat text-[9px] font-bold uppercase tracking-[0.12em] text-[#667068]">Visit history · {completedBookings.length}</h3><div className="mt-3 space-y-3">{completedBookings.length ? completedBookings.map((booking) => <History key={booking.id} date={dateLabel(booking.date)} title={booking.treatment || "Treatment"} detail={`${booking.doctor || "Not assigned"} · ${booking.id}`} />) : <p className="font-montserrat text-[9px] text-[#8a9089]">No completed visits yet.</p>}</div></section>
                  <section><h3 className="font-montserrat text-[9px] font-bold uppercase tracking-[0.12em] text-[#667068]">Scheduled bookings · {scheduledBookings.length}</h3><div className="mt-3 space-y-3">{scheduledBookings.length ? scheduledBookings.map((booking) => <History key={booking.id} date={dateLabel(booking.date)} title={booking.treatment || "Appointment"} detail={`${booking.doctor || "Not assigned"} · ${booking.status || "Pending"} · ${booking.id}`} />) : <p className="font-montserrat text-[9px] text-[#8a9089]">No scheduled appointments.</p>}</div></section>
                  <section><h3 className="font-montserrat text-[9px] font-bold uppercase tracking-[0.12em] text-[#667068]">Other booking history</h3><div className="mt-3 space-y-3">{selectedBookings.filter((booking) => ["cancelled", "no-show"].includes(booking.status.toLowerCase())).map((booking) => <History key={booking.id} date={dateLabel(booking.date)} title={booking.treatment} detail={`${booking.status} · ${booking.id}`} />)}</div></section>
                  <section><h3 className="font-montserrat text-[9px] font-bold uppercase tracking-[0.12em] text-[#667068]">Link a website booking</h3>{setup.links ? <p className="mt-2 font-montserrat text-[9px] text-[#8d4a40]">Booking links need database setup before they can be used.</p> : <p className="mt-2 font-montserrat text-[9px] text-[#8a9089]">Contact matches are suggestions. Confirm each booking before linking.</p>}<input type="search" value={bookingQuery} onChange={(event) => setBookingQuery(event.target.value)} placeholder="Search unlinked bookings" aria-label="Search unlinked bookings" className="mt-3 min-h-10 w-full rounded-xl border border-[#334b39]/15 bg-white px-3 font-montserrat text-[9px]" /><div className="mt-3 space-y-2">{availableBookings.map((booking) => <div key={booking.id} className="rounded-xl bg-white p-3 font-montserrat text-[9px]"><p>{booking.first_name} {booking.last_name} · {booking.preferred_date} · {booking.treatment || booking.appointment_type}</p><p className="mt-1 text-[#8a9089]">{booking.email} · {booking.phone}</p><button type="button" disabled={saving || setup.links} onClick={() => void changeLink(booking.id, "link")} className="mt-2 font-bold text-[#344c38] underline disabled:opacity-50">Link booking</button></div>)}{!availableBookings.length && !setup.links && <p className="font-montserrat text-[9px] text-[#8a9089]">No unlinked bookings found.</p>}</div></section>
                  {!!selectedBookings.length && <section><h3 className="font-montserrat text-[9px] font-bold uppercase tracking-[0.12em] text-[#667068]">Linked bookings</h3><div className="mt-2 space-y-2">{selectedBookings.map((booking) => <div key={booking.id} className="flex justify-between gap-2 rounded-xl bg-white p-3 font-montserrat text-[8px]"><span>{booking.id}</span><button type="button" disabled={saving} onClick={() => void changeLink(booking.bookingRequestId, "unlink")} className="text-[#8d4a40] underline">Unlink</button></div>)}</div></section>}
                </div>}
                {tab === "photos" && <div className="mt-5 space-y-3">{setup.photos ? <p className="font-montserrat text-[9px] text-[#8d4a40]">Concern photos need database setup before upload.</p> : <><label className="block font-montserrat text-[9px]">Concern photo<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setPhotoFile(event.target.files?.[0] ?? null)} className="mt-2 block w-full" /></label><input value={photoCaption} onChange={(event) => setPhotoCaption(event.target.value)} maxLength={200} placeholder="Photo caption (optional)" className="min-h-10 w-full rounded-xl border border-[#334b39]/15 p-2 font-montserrat text-[9px]" /><button type="button" disabled={!photoFile || saving} onClick={() => void uploadPhoto()} className="rounded-full bg-[#344c38] px-4 py-2 font-montserrat text-[9px] text-white disabled:opacity-50">Upload privately</button></>}{selectedPhotos.map((photo) => <figure key={photo.id} className="rounded-xl bg-white p-3"><Image src={`/api/admin/patients/photos?id=${encodeURIComponent(photo.id)}`} alt={photo.caption || "Patient concern photo"} width={360} height={260} unoptimized className="h-auto w-full rounded-lg object-contain" /><figcaption className="mt-2 flex justify-between gap-2 font-montserrat text-[8px]"><span>{photo.caption || dateLabel(photo.uploaded_at)}</span><button type="button" disabled={saving} onClick={() => void removePhoto(photo.id)} className="text-[#8d4a40] underline">Remove</button></figcaption></figure>)}{!selectedPhotos.length && <p className="font-montserrat text-[9px] text-[#8a9089]">No concern photos uploaded.</p>}</div>}
                {tab === "consent" && <div className="mt-5 space-y-3">{setup.consents ? <p className="font-montserrat text-[9px] text-[#8d4a40]">Consent records need database setup.</p> : selectedConsents.length ? selectedConsents.map((consent) => <div key={consent.id} className="rounded-xl bg-white p-3 font-montserrat text-[9px]"><p className="font-semibold">{consent.target_kind} · {consent.status}</p><p className="mt-1">Signed: {dateLabel(consent.signed_at)} · Website use: {consent.website_use ? "Yes" : "No"}</p></div>) : <p className="font-montserrat text-[9px] text-[#8a9089]">No verified consent recorded. Do not publish patient content without valid consent.</p>}<Link href={workspaceHref("/admin/consents")} className="inline-block font-montserrat text-[9px] text-[#344c38] underline">Manage consent</Link></div>}
              </> : <p className="font-seasons text-xl">Select a patient record</p>}
            </aside>
          </div>
        </section>
      </div>
      {editor && <PatientEditor patient={editingPatient} saving={saving} onClose={() => setEditor(null)} onSubmit={(input) => void savePatient(input)} />}
    </main>
  );
}

function History({ date, title, detail }: { date: string; title: string; detail: string }) {
  return <div className="rounded-2xl border border-[#334b39]/10 bg-white/70 p-4"><p className="font-montserrat text-[8px] uppercase text-[#92978f]">{date}</p><p className="mt-2 font-montserrat text-[10px] font-semibold text-[#3e4c42]">{title}</p><p className="mt-1 font-montserrat text-[8px] text-[#8a9089]">{detail}</p></div>;
}
