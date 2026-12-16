"use client";

import AdminDropdown from "@/components/admin/AdminDropdown";
import styles from "./AdminNativeInput.module.css";

import { useEffect, type FormEvent, type ReactNode } from "react";
import { PATIENT_STATUSES, type PatientInput, type PatientRecord } from "@/lib/patient-records";

const inputClass = "min-h-11 w-full min-w-0 max-w-full rounded-xl border border-[#334b39]/10 bg-[#f7f6f1] px-3.5 font-montserrat text-[10px] text-[#354239] outline-none focus:border-[#344b38]/35 focus:ring-3 focus:ring-[#344b38]/8";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="grid min-w-0 grid-cols-1 gap-2"><span className="font-montserrat text-[8px] font-bold uppercase tracking-[0.1em] text-[#667068]">{label}</span>{children}</label>;
}

export default function PatientEditor({ patient, saving, onClose, onSubmit }: {
  patient?: PatientRecord | null;
  saving: boolean;
  onClose: () => void;
  onSubmit: (input: PatientInput) => void;
}) {
  useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === "Escape" && !saving) onClose(); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onClose, saving]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    onSubmit({
      name: String(data.get("name") ?? "").trim(),
      phone: String(data.get("phone") ?? "").trim(),
      email: String(data.get("email") ?? "").trim(),
      birthday: String(data.get("birthday") ?? "") || null,
      status: String(data.get("status")) as PatientRecord["status"],
      source: String(data.get("source") ?? "").trim(),
      notes: String(data.get("notes") ?? "").trim(),
    });
  }

  return (
    <div className="fixed inset-0 z-[70] grid place-items-center overflow-y-auto p-4" role="dialog" aria-modal="true" aria-label={patient ? "Edit patient" : "Add patient"}>
      <button type="button" onClick={onClose} disabled={saving} className="fixed inset-0 bg-[#172119]/55 backdrop-blur-sm" aria-label="Close patient form" />
      <section className="relative my-5 w-full max-w-2xl rounded-[28px] bg-[#fbfaf6] p-6 shadow-2xl sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div><p className="font-montserrat text-[8px] font-bold uppercase tracking-[0.14em] text-[#8a918a]">{patient ? "Update record" : "Create record"}</p><h2 className="font-seasons mt-2 text-3xl text-[#334b38]">{patient ? "Edit patient" : "Add patient"}</h2></div>
          <button type="button" onClick={onClose} disabled={saving} className="grid h-9 w-9 place-items-center rounded-full bg-[#edf0e9] text-[#536057]" aria-label="Close">×</button>
        </div>
        <form onSubmit={submit} onInput={(event) => (event.target as HTMLInputElement).setCustomValidity("")} className="mt-6 grid gap-4 sm:grid-cols-2">
          <Field label="Full name"><input name="name" required autoFocus maxLength={160} autoComplete="name" defaultValue={patient?.name} className={inputClass} /></Field>
          <Field label="Status"><AdminDropdown name="status" defaultValue={patient?.status ?? "New"} className={inputClass}>{PATIENT_STATUSES.map((status) => <option key={status}>{status}</option>)}</AdminDropdown></Field>
          <Field label="Phone"><input name="phone" type="tel" maxLength={32} autoComplete="tel" defaultValue={patient?.phone} placeholder="+63 9…" className={inputClass} /></Field>
          <Field label="Email"><input name="email" type="email" maxLength={254} autoComplete="email" defaultValue={patient?.email} placeholder="patient@example.com" className={inputClass} /></Field>
          <Field label="Birthday"><input name="birthday" type="date" defaultValue={patient?.birthday ?? ""} className={`${inputClass} ${styles.nativeInput}`} /></Field>
          <Field label="Referral source"><input name="source" maxLength={80} defaultValue={patient?.source} placeholder="Website, referral, walk-in…" className={inputClass} /></Field>
          <div className="sm:col-span-2"><Field label="Clinic note"><textarea name="notes" rows={4} maxLength={2000} defaultValue={patient?.notes} className={`${inputClass} py-3`} /></Field></div>
          <div className="sm:col-span-2 flex flex-col-reverse gap-2 border-t border-[#334b39]/8 pt-4 sm:flex-row sm:justify-end">
            <button type="button" onClick={onClose} disabled={saving} className="min-h-11 rounded-full border border-[#334b39]/15 px-5 font-montserrat text-[9px] font-bold uppercase text-[#536057]">Discard</button>
            <button type="submit" disabled={saving} className="min-h-11 rounded-full bg-[#344c38] px-6 font-montserrat text-[9px] font-bold uppercase tracking-[0.1em] text-white disabled:opacity-50">{saving ? "Saving…" : patient ? "Save changes" : "Add patient"}</button>
          </div>
        </form>
      </section>
    </div>
  );
}
