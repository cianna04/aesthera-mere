"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { ContentEntry } from "@/types/content";

const fields = [
  { id: "contact-address", label: "Clinic address", section: "details", multiline: true, hint: "Use a new line where the website should break the address." },
  { id: "contact-phone", label: "Phone number", section: "details", multiline: false, hint: "Shown as a tap-to-call link on the website." },
  { id: "clinic-hours-regular", label: "Regular opening hours", section: "hours", multiline: true, hint: "First line: days. Second line: opening time. Example: Monday–Tuesday & Thursday–Sunday, then 10:00 AM–8:00 PM." },
  { id: "clinic-hours-closed", label: "Closed hours", section: "hours", multiline: false, hint: "Example: Wednesday · Closed" },
  { id: "contact-facebook", label: "Facebook URL", section: "social", multiline: false, hint: "" },
  { id: "contact-instagram", label: "Instagram URL", section: "social", multiline: false, hint: "" },
  { id: "contact-tiktok", label: "TikTok URL", section: "social", multiline: false, hint: "" },
] as const;

type FieldId = (typeof fields)[number]["id"];
type Values = Record<FieldId, string>;
type Props = { initialEntries: ContentEntry[] };

function valuesFrom(entries: ContentEntry[]): Values {
  return Object.fromEntries(fields.map(({ id }) => {
    const entry = entries.find((item) => item.id === id && item.status === "published");
    if (!entry) throw new Error(`Published website setting is missing: ${id}`);
    return [id, entry.body];
  })) as Values;
}

function validHttps(value: string) {
  try { return new URL(value).protocol === "https:"; } catch { return false; }
}

const inputClass = "mt-2 min-h-11 w-full rounded-xl border border-[#334b39]/15 bg-[#faf9f5] px-3.5 py-2.5 font-montserrat text-xs text-[#354239] outline-none focus:border-[#344b38]/40 focus:ring-2 focus:ring-[#344b38]/10";
const labelClass = "block font-montserrat text-[10px] font-semibold text-[#536057]";

export default function SettingsWorkspace({ initialEntries }: Props) {
  const router = useRouter();
  const [values, setValues] = useState(() => valuesFrom(initialEntries));
  const [saved, setSaved] = useState(() => valuesFrom(initialEntries));
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const dirty = fields.some(({ id }) => values[id] !== saved[id]);

  function update(id: FieldId, value: string) {
    setValues((current) => ({ ...current, [id]: value }));
    setNotice("");
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const regularHours = values["clinic-hours-regular"].split("\n").map((line) => line.trim()).filter(Boolean);
    if (regularHours.length !== 2) { setNotice("Enter regular opening hours on two lines: days, then time."); return; }
    if (!/^\+?[\d\s()\-]{7,30}$/.test(values["contact-phone"].trim())) { setNotice("Enter a valid phone number."); return; }
    for (const id of ["contact-facebook", "contact-instagram", "contact-tiktok"] as const) {
      if (!validHttps(values[id].trim())) { setNotice(`Enter a valid HTTPS link for ${id.replace("contact-", "")}.`); return; }
    }
    setSaving(true);
    try {
      const changes = Object.fromEntries(fields.filter(({ id }) => values[id] !== saved[id]).map(({ id }) => [id, values[id]]));
      const response = await fetch("/api/admin/content", {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(changes),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to save clinic details.");
      const entries = result.content as ContentEntry[];
      if (!Array.isArray(entries) || entries.length !== Object.keys(changes).length) throw new Error("The saved settings could not be verified.");
      const next = { ...saved };
      for (const entry of entries) {
        if (!(entry.id in changes)) throw new Error("The saved settings could not be verified.");
        next[entry.id as FieldId] = entry.body;
      }
      setSaved(next);
      setValues(next);
      setNotice("Clinic details saved to Supabase and the website.");
      router.refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to save clinic details.");
    } finally { setSaving(false); }
  }

  function section(name: string, heading: string, description?: string) {
    return <section className="rounded-[24px] border border-[#334b39]/10 bg-white/80 p-5 sm:p-7">
      <h2 className="font-seasons text-2xl text-[#2e4433]">{heading}</h2>
      {description && <p className="mt-1 font-montserrat text-[10px] leading-5 text-[#667068]">{description}</p>}
      <div className={`${description ? "mt-6" : "mt-4"} grid gap-5 md:grid-cols-2`}>
        {fields.filter((field) => field.section === name).map((field) =>
          <label key={field.id} className={`${labelClass} ${field.multiline ? "md:col-span-2" : ""}`}>
            {field.label}
            {field.multiline ? <textarea required disabled={saving} rows={field.id === "contact-address" ? 3 : 2} value={values[field.id]} onChange={(event) => update(field.id, event.target.value)} className={inputClass} />
              : <input required disabled={saving} type={field.id.startsWith("contact-") && field.id !== "contact-phone" ? "url" : field.id === "contact-phone" ? "tel" : "text"} value={values[field.id]} onChange={(event) => update(field.id, event.target.value)} className={inputClass} />}
            {field.hint && <span className="mt-1.5 block font-montserrat text-[9px] font-normal leading-4 text-[#7a8079]">{field.hint}</span>}
          </label>)}
      </div>
    </section>;
  }

  return <main className="px-5 pb-16 pt-7 sm:px-8 lg:px-10 lg:pt-10"><div className="mx-auto max-w-[1200px]">
    <header><p className="font-montserrat text-[10px] font-semibold uppercase tracking-[0.2em] text-[#7a8079]">Administration</p><h1 className="font-seasons mt-3 text-[clamp(2.4rem,4vw,3.7rem)] leading-none text-[#2e4433]">Settings</h1></header>
    <form onSubmit={save} className="mt-8 space-y-5">
      {section("details", "Clinic details")}
      {section("hours", "Opening hours", "Keep the days and times in the same format used on the public website.")}
      {section("social", "Social media")}
      {notice && <p role="status" className="rounded-xl bg-[#e8eee6] px-4 py-3 font-montserrat text-[10px] text-[#405745]">{notice}</p>}
      <div className="flex flex-wrap justify-end gap-2"><button type="button" disabled={!dirty || saving} onClick={() => { setValues(saved); setNotice(""); }} className="min-h-11 rounded-full border border-[#334b39]/15 px-5 font-montserrat text-[9px] font-bold uppercase text-[#536057] disabled:opacity-40">Discard changes</button><button type="submit" disabled={!dirty || saving} className="min-h-11 rounded-full bg-[#344c38] px-6 font-montserrat text-[9px] font-bold uppercase text-white disabled:opacity-40">{saving ? "Saving…" : "Save settings"}</button></div>
    </form>
  </div></main>;
}
