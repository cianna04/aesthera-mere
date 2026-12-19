"use client";

import AdminDropdown from "@/components/admin/AdminDropdown";

import AdminModalPortal from "@/components/admin/AdminModalPortal";

import AdminCloseButton from "@/components/admin/AdminCloseButton";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { TestimonialRecord, TestimonialStatus } from "@/types/testimonial";

type FormState = Omit<TestimonialRecord, "id">;
const emptyForm: FormState = { quote: "", name: "", detail: "", status: "pending", isFeatured: false };
const inputClass = "min-h-11 w-full rounded-xl border border-[#4C5534]/20 bg-[#FFFCF3] px-3 font-montserrat text-xs outline-none focus:border-[#71835E]";
const labelClass = "mb-1.5 block font-montserrat text-[9px] font-semibold uppercase text-[#80755F]";
const secondaryButton = "min-h-9 rounded-full border border-[#4C5534]/20 px-4 font-montserrat text-[9px] font-bold uppercase text-[#4C5534] disabled:opacity-50";

export default function TestimonialsWorkspace({ initialTestimonials }: { initialTestimonials: TestimonialRecord[] }) {
  const router = useRouter();
  const [items, setItems] = useState(initialTestimonials);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | TestimonialStatus>("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [pendingDelete, setPendingDelete] = useState<TestimonialRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");

  const visible = useMemo(() => items.filter((item) =>
    (filter === "all" || item.status === filter) &&
    (!query.trim() || [item.name, item.quote, item.detail].some((text) => text.toLowerCase().includes(query.trim().toLowerCase()))),
  ), [items, filter, query]);

  function openForm(item?: TestimonialRecord) {
    setEditingId(item?.id ?? null);
    setForm(item ? { quote: item.quote, name: item.name, detail: item.detail, rating: item.rating, status: item.status, isFeatured: item.isFeatured } : emptyForm);
    setNotice(""); setFormOpen(true);
  }
  function closeForm() { setFormOpen(false); setEditingId(null); setForm(emptyForm); }
  function update<K extends keyof FormState>(key: K, value: FormState[K]) { setForm((current) => ({ ...current, [key]: value,
    ...((key === "name" || key === "quote") && value !== current[key] ? { status: "pending" as const } : {}),
  })); }

  async function persist(record: FormState, id?: string): Promise<TestimonialRecord> {
    const response = await fetch("/api/admin/testimonials", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, testimonial: record }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Unable to save the testimonial.");
    return result.testimonial as TestimonialRecord;
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true);
    try {
      const saved = await persist(form, editingId ?? undefined);
      setItems((current) => editingId ? current.map((item) => item.id === editingId ? saved : item) : [...current, saved]);
      closeForm(); setNotice(saved.status === "approved" ? "Testimonial saved and published on the homepage." : "Testimonial saved to Supabase.");
      router.refresh();
    } catch (error) { setNotice(error instanceof Error ? error.message : "Unable to save the testimonial."); }
    finally { setSaving(false); }
  }

  async function changeStatus(item: TestimonialRecord, status: TestimonialStatus) {
    setSaving(true); setNotice("");
    try {
      const saved = await persist({ ...item, status }, item.id);
      setItems((current) => current.map((entry) => entry.id === item.id ? saved : entry));
      setNotice(status === "approved" ? "Testimonial published on the homepage." : "Testimonial hidden from the homepage.");
      router.refresh();
    } catch (error) { setNotice(error instanceof Error ? error.message : "Unable to update the testimonial."); }
    finally { setSaving(false); }
  }

  async function remove() {
    if (!pendingDelete) return;
    setSaving(true); setNotice("");
    try {
      const response = await fetch("/api/admin/testimonials", {
        method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: pendingDelete.id }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to remove the testimonial.");
      setItems((current) => current.filter((item) => item.id !== pendingDelete.id));
      setPendingDelete(null); setNotice("Testimonial removed from Supabase and the homepage.");
      router.refresh();
    } catch (error) { setNotice(error instanceof Error ? error.message : "Unable to remove the testimonial."); }
    finally { setSaving(false); }
  }

  return <main className="min-h-screen bg-[#FFFCF3] pb-16 text-[#4C5534]">
    <header className="border-b border-[#80755F]/15 bg-[#F1EBDD] px-6 py-7 md:px-10"><div className="mx-auto max-w-[1280px]">
      <p className="font-montserrat text-[9px] font-semibold uppercase tracking-[0.18em] text-[#80755F]">Website management</p>
      <h1 className="mt-2 font-seasons text-[clamp(2.2rem,4vw,3.2rem)] leading-none">Testimonials</h1>
    </div></header>
    <div className="mx-auto max-w-[1280px] px-6 pt-7 md:px-10">
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4" aria-label="Testimonial summary">
        {([ ["Total entries", items.length], ["Needs review", items.filter((item) => item.status === "pending").length], ["Approved", items.filter((item) => item.status === "approved").length], ["Hidden", items.filter((item) => item.status === "hidden").length] ] as const).map(([label, count]) =>
          <div key={label} className="rounded-[20px] border border-[#334b39]/10 bg-white/75 p-5"><p className="font-seasons text-3xl">{count}</p><p className="mt-2 font-montserrat text-[10px] font-semibold text-[#80755f]">{label}</p></div>)}
      </div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">{([ ["all", "All"], ["pending", "Needs review"], ["approved", "Approved"], ["hidden", "Hidden"] ] as const).map(([value, label]) =>
          <button key={value} type="button" onClick={() => setFilter(value)} aria-pressed={filter === value} className={`min-h-9 rounded-full border px-4 font-montserrat text-[9px] font-semibold uppercase ${filter === value ? "border-[#4C5534] bg-[#4C5534] text-white" : "border-[#80755F]/20 bg-white text-[#80755F]"}`}>{label}</button>)}</div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto"><label className="min-w-[220px] flex-1"><span className="sr-only">Search testimonials</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name or review..." className={inputClass} /></label><button type="button" disabled={saving} onClick={() => openForm()} className="min-h-11 rounded-full bg-[#4C5534] px-5 font-montserrat text-[9px] font-bold uppercase text-white disabled:opacity-50">Add testimonial</button></div>
      </div>
      {visible.length ? <div className="grid gap-4 xl:grid-cols-2">{visible.map((item) =>
        <article key={item.id} className="rounded-[20px] border border-[#80755F]/15 bg-white p-5 shadow-[0_12px_32px_-28px_rgba(35,54,40,0.55)] sm:p-6">
          <div className="flex items-start justify-between gap-3"><div><h2 className="font-seasons text-xl">{item.name}</h2><p className="mt-1 font-montserrat text-[9px] text-[#80755F]">{item.isFeatured ? "Featured review" : "Supporting review"}{item.rating ? ` · ${item.rating}/5 stars` : ""}</p></div><span className="rounded-full bg-[#E8EEE3] px-3 py-1.5 font-montserrat text-[8px] font-bold uppercase">{item.status}</span></div>
          <blockquote className="mt-4 border-l-2 border-[#B59A67]/60 pl-4 font-montserrat text-[11px] leading-6 text-[#5F695A]">“{item.quote}”</blockquote>
          {item.detail && <p className="mt-3 font-montserrat text-[9px] uppercase text-[#80755F]">{item.detail}</p>}
          <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-[#80755F]/12 pt-4"><button type="button" disabled={saving} onClick={() => openForm(item)} className={secondaryButton}>Edit</button>
            {item.status === "approved" ? <button type="button" disabled={saving} onClick={() => changeStatus(item, "hidden")} className={secondaryButton}>Hide</button> : <button type="button" disabled={saving} onClick={() => changeStatus(item, "approved")} className="min-h-9 rounded-full bg-[#4C5534] px-4 font-montserrat text-[9px] font-bold uppercase text-white disabled:opacity-50">Approve</button>}
            <button type="button" disabled={saving} onClick={() => { setNotice(""); setPendingDelete(item); }} className="min-h-9 rounded-full border border-[#8A5148]/20 px-4 font-montserrat text-[9px] font-bold uppercase text-[#8A5148] disabled:opacity-50">Delete</button>
          </div>
        </article>)}</div> : <p className="rounded-[22px] border border-dashed border-[#80755F]/25 bg-[#F8F4EB] px-6 py-16 text-center font-seasons text-2xl">No testimonials found</p>}
    </div>

    {formOpen && <AdminModalPortal><div className="fixed inset-0 z-[80] flex items-center justify-center bg-[#25291f]/55 px-4 py-6 backdrop-blur-sm" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) closeForm(); }}><section role="dialog" aria-modal="true" aria-labelledby="testimonial-form-title" className="scrollbar-hidden max-h-[calc(100dvh-3rem)] w-full max-w-[760px] overflow-y-auto rounded-[24px] bg-[#FFFEFA] p-5 shadow-2xl sm:p-7">
      <div className="flex justify-between gap-4 border-b border-[#4C5534]/12 pb-4"><h2 id="testimonial-form-title" className="font-seasons text-2xl">{editingId ? "Edit testimonial" : "Add testimonial"}</h2><AdminCloseButton disabled={saving} onClick={closeForm} /></div>
      {notice && <p role="alert" className="mt-4 rounded-xl bg-[#f7e9e5] px-4 py-3 font-montserrat text-xs text-[#8d4a40]">{notice}</p>}
      <form onSubmit={save} className="mt-6 grid gap-4 md:grid-cols-2">
        <label><span className={labelClass}>Display name *</span><input required maxLength={180} value={form.name} onChange={(event) => update("name", event.target.value)} className={inputClass} /></label>
        <label><span className={labelClass}>Detail shown under name</span><input maxLength={300} value={form.detail} onChange={(event) => update("detail", event.target.value)} placeholder="e.g. Client Review" className={inputClass} /></label>
        <label className="md:col-span-2"><span className={labelClass}>Review text *</span><textarea required maxLength={5000} rows={5} value={form.quote} onChange={(event) => update("quote", event.target.value)} className={`${inputClass} py-3 leading-6`} /></label>
        <label><span className={labelClass}>Rating (optional)</span><AdminDropdown value={form.rating ?? ""} onChange={(event) => update("rating", event.target.value ? Number(event.target.value) : undefined)} className={inputClass}><option value="">Not provided</option>{[1,2,3,4,5].map((rating) => <option key={rating} value={rating}>{`${rating} / 5`}</option>)}</AdminDropdown></label>
        <label className="flex min-h-11 items-center gap-3 rounded-xl border border-[#4C5534]/15 bg-[#F8F4EB] px-4"><input type="checkbox" checked={form.isFeatured} onChange={(event) => update("isFeatured", event.target.checked)} className="h-4 w-4 accent-[#4C5534]" /><span className="font-montserrat text-[10px] font-semibold">Show in featured review card</span></label>
        <div className="flex justify-end border-t border-[#4C5534]/12 pt-4 md:col-span-2"><button type="submit" disabled={saving} className="min-h-11 rounded-full bg-[#4C5534] px-6 font-montserrat text-[10px] font-semibold uppercase text-white disabled:opacity-50">{saving ? "Saving…" : editingId ? "Save changes" : "Add testimonial"}</button></div>
      </form>
    </section></div></AdminModalPortal>}

    {pendingDelete && <AdminModalPortal><div className="fixed inset-0 z-[90] flex items-center justify-center bg-[#172119]/55 px-5 py-8 backdrop-blur-sm" role="presentation"><section role="alertdialog" aria-modal="true" aria-labelledby="delete-testimonial-title" className="w-full max-w-[420px] rounded-[24px] bg-[#FFFCF3] p-6 shadow-2xl"><h2 id="delete-testimonial-title" className="font-seasons text-2xl">Delete this testimonial?</h2><p className="mt-3 font-montserrat text-xs leading-6 text-[#80755F]">This removes {pendingDelete.name} from the homepage and admin list.</p>{notice && <p role="alert" className="mt-4 font-montserrat text-xs text-[#8A5148]">{notice}</p>}<div className="mt-6 flex justify-end gap-2"><button type="button" disabled={saving} onClick={() => setPendingDelete(null)} className={secondaryButton}>Cancel</button><button type="button" disabled={saving} onClick={remove} className="min-h-10 rounded-full bg-[#8A5148] px-5 font-montserrat text-[9px] font-semibold uppercase text-white disabled:opacity-50">{saving ? "Deleting…" : "Delete"}</button></div></section></div></AdminModalPortal>}
    {notice && !formOpen && !pendingDelete && <div role="status" className="fixed bottom-5 right-5 z-[95] max-w-sm rounded-2xl border border-[#80755F]/15 bg-[#F7F2E8] px-5 py-4 font-montserrat text-[10px] text-[#4F6442] shadow-xl">{notice}</div>}
  </main>;
}
