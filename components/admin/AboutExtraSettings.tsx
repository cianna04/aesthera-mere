"use client";

import { useEffect, useState } from "react";
import { aboutSections } from "@/lib/about-content";
import type { ContentEntry } from "@/types/content";

export default function AboutExtraSettings({ initialEntries, sectionId }: { initialEntries: ContentEntry[]; sectionId: "homepage" | "seo" }) {
  const section = aboutSections.find((item) => item.id === sectionId)!;
  const [entries, setEntries] = useState(initialEntries.filter((entry) => section.fields.some((field) => field.id === entry.id)));
  const [saved, setSaved] = useState(entries);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const dirty = entries.some((entry) => { const original = saved.find((item) => item.id === entry.id)!; return entry.title !== original.title || entry.body !== original.body; });
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  function update(id: string, key: "title" | "body", value: string) {
    setEntries((current) => current.map((entry) => entry.id === id ? { ...entry, [key]: value } : entry));
    setError(""); setNotice("");
  }
  return <section id={sectionId === "homepage" ? "homepage-about" : "about-search-settings"} className="bg-[#FFFCF3] px-5 pb-12 sm:px-8 lg:px-10">
    <form className="mx-auto max-w-[1460px] rounded-[24px] border border-[#80755F]/20 bg-[#F7F2E8] p-6 sm:p-8" onSubmit={async (event) => {
      event.preventDefault(); setBusy(true); setError(""); setNotice("");
      try {
        const response = await fetch("/api/admin/about", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ entries }) });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Unable to save.");
        setEntries(result.content); setSaved(result.content); setNotice("Changes saved and published.");
      } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to save."); }
      finally { setBusy(false); }
    }}>
      <h2 className="font-seasons text-3xl">{sectionId === "seo" ? "About Us — search appearance" : "Homepage About section"}</h2>
      <p className="mt-3 font-montserrat text-xs leading-6 text-[#687260]">{section.description}</p>
      <fieldset disabled={busy} className="mt-6 grid gap-5 md:grid-cols-2">
        {section.fields.map((field) => {
          const entry = entries.find((item) => item.id === field.id)!;
          const classes = "mt-2 w-full rounded-xl border border-[#80755F]/25 bg-[#FFFCF3] px-4 py-3 font-montserrat text-sm font-normal leading-6 outline-none focus:border-[#4C5534]";
          return <div key={field.id}>
            {field.titleLabel && <label className="mb-5 block font-montserrat text-xs font-semibold">{field.titleLabel}<input required maxLength={180} value={entry.title} onChange={(event) => update(entry.id, "title", event.target.value)} className={classes} /></label>}
            <label className="block font-montserrat text-xs font-semibold">{field.bodyLabel}<textarea required maxLength={10000} rows={4} value={entry.body} onChange={(event) => update(entry.id, "body", event.target.value)} className={classes} /></label>
          </div>;
        })}
      </fieldset>
      {error && <p role="alert" className="mt-4 font-montserrat text-xs text-[#8A5148]">{error}</p>}
      {notice && <p role="status" className="mt-4 font-montserrat text-xs">{notice}</p>}
      <div className="mt-6 flex gap-3"><button type="button" disabled={!dirty || busy} onClick={() => { setEntries(saved); setError(""); setNotice(""); }} className="min-h-11 rounded-full border border-[#80755F]/25 px-5 font-montserrat text-xs disabled:opacity-40">Discard changes</button><button disabled={!dirty || busy} className="min-h-11 rounded-full bg-[#4C5534] px-5 font-montserrat text-xs font-semibold text-white disabled:opacity-40">{busy ? "Saving…" : "Save & publish"}</button></div>
    </form>
  </section>;
}
