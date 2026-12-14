"use client";

import AdminDropdown from "@/components/admin/AdminDropdown";

import AdminCloseButton from "@/components/admin/AdminCloseButton";

import Image from "next/image";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import type { ManagedTreatment, ManagedTreatmentInput } from "@/types/managed-treatment";
import { treatmentCategories } from "@/data/treatments";

type Props = { initialTreatments: ManagedTreatment[] };

const blank: ManagedTreatmentInput = {
  slug: "", name: "", cardDescription: "", description: "", collection: undefined, price: "", packagePrice: "",
  priceNote: "", priceLabel: "Per session", image: "", imageAvailable: false,
  benefits: [], duration: "Confirmed during consultation",
  sessions: "Personalized after assessment", downtime: "Discussed before treatment",
  categorySlug: "skin-enhancements", categoryName: "Skin Enhancements",
  groupSlug: "premium-elite-facials", groupName: "Premium & Elite Facials", isAvailable: true, sortOrder: 9999,
};

const categories = treatmentCategories.map((category) => ({
  slug: category.slug,
  name: category.name,
  groups: category.groups.map((group) => ({ slug: group.slug, title: group.title })),
}));

function splitLines(value: string) {
  return value.split("\n").map((line) => line.trim()).filter(Boolean);
}
function joinLines(value: string[]) {
  return value.join("\n");
}
function Icon({ children }: { children: React.ReactNode }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">{children}</svg>;
}

export default function TreatmentsWorkspace({ initialTreatments }: Props) {
  const [items, setItems] = useState(initialTreatments);
  const [saving, setSaving] = useState(false);
  const [storageError, setStorageError] = useState("");
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "available" | "unavailable">("all");
  const [showAll, setShowAll] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ManagedTreatmentInput>(blank);
  const [benefitsDraft, setBenefitsDraft] = useState("");
  const [imagePreview, setImagePreview] = useState("");
  const [notice, setNotice] = useState("");
  const [pendingDelete, setPendingDelete] = useState<ManagedTreatment | null>(null);

  useEffect(() => {
    if (!formOpen && !pendingDelete) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previousOverflow; };
  }, [formOpen, pendingDelete]);

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    return items.filter((item) =>
      (!term || [item.name, item.description, item.groupName].some((value) => value.toLowerCase().includes(term))) &&
      (categoryFilter === "all" || item.categorySlug === categoryFilter) &&
      (statusFilter === "all" || (statusFilter === "available" ? item.isAvailable : !item.isAvailable)),
    ).sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));
  }, [items, query, categoryFilter, statusFilter]);

  function openNew() {
    setEditingId(null); setForm({ ...blank, sortOrder: Math.min(100_000, Math.max(-1, ...items.map((item) => item.sortOrder)) + 1) }); setBenefitsDraft(""); setImagePreview(""); setNotice(""); setFormOpen(true);
  }
  function closeForm() {
    setFormOpen(false); setEditingId(null); setForm(blank); setBenefitsDraft(""); setImagePreview(""); setNotice("");
  }
  function edit(item: ManagedTreatment) {
    setEditingId(item.id);
    setForm(Object.fromEntries(Object.entries(item).filter(([key]) => !["id", "createdAt", "updatedAt"].includes(key))) as ManagedTreatmentInput);
    setBenefitsDraft(joinLines(item.benefits));
    setImagePreview(item.image);
    setNotice("");
    setFormOpen(true);
  }
  function update<K extends keyof ManagedTreatmentInput>(key: K, value: ManagedTreatmentInput[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }
  function chooseCategory(slug: string) {
    const selected = categories.find((category) => category.slug === slug) ?? categories[0];
    const firstGroup = selected.groups[0];
    update("categorySlug", selected.slug);
    update("categoryName", selected.name);
    update("groupSlug", firstGroup?.slug ?? "");
    update("groupName", firstGroup?.title ?? "");
  }

  function chooseGroup(slug: string) {
    const selectedCategory = categories.find((category) => category.slug === form.categorySlug) ?? categories[0];
    const selectedGroup = selectedCategory.groups.find((group) => group.slug === slug);
    update("groupSlug", selectedGroup?.slug ?? "");
    update("groupName", selectedGroup?.title ?? "");
  }
  function handleImage(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) { setNotice("Choose a JPG, PNG, or WebP image."); return; }
    if (file.size > 5 * 1024 * 1024) { setNotice("Choose an image under 5 MB."); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const value = typeof reader.result === "string" ? reader.result : "";
      setImagePreview(value); update("image", value); update("imageAvailable", true);
      setNotice("Treatment image selected.");
    };
    reader.readAsDataURL(file);
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form.name.trim() || !form.slug.trim() || !form.groupName.trim()) {
      setNotice("Treatment name, slug, and collection are required."); return;
    }
    const id = editingId ?? `${form.categorySlug}-${form.groupSlug}-${form.slug}`;
    const previous = items.find((item) => item.id === id);
    if (!editingId && previous) { setNotice("A treatment with this slug already exists in this collection."); return; }
    setSaving(true);
    try {
      const response = await fetch("/api/admin/treatments", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ treatment: { ...form, id, createdAt: previous?.createdAt ?? "", updatedAt: previous?.updatedAt ?? "" } }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to save treatment.");
      const saved = payload.treatment as ManagedTreatment;
      setItems((current) => editingId ? current.map((item) => item.id === editingId ? saved : item) : [...current, saved]);
      setStorageError("");
      closeForm();
      setNotice(editingId ? "Treatment updated on the website." : "Treatment added to the website.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Unable to save treatment."); }
    finally { setSaving(false); }
  }
  async function toggleAvailability(item: ManagedTreatment) {
    try {
      const response = await fetch("/api/admin/treatments", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ treatment: { ...item, isAvailable: !item.isAvailable } }) });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to update availability.");
      setItems((current) => current.map((entry) => entry.id === item.id ? payload.treatment as ManagedTreatment : entry));
      setNotice(`${item.name} marked ${item.isAvailable ? "unavailable" : "available"} on the website.`);
    } catch (error) { setNotice(error instanceof Error ? error.message : "Unable to update availability."); }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    try {
      const response = await fetch("/api/admin/treatments", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: pendingDelete.id }) });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to remove treatment.");
      setItems((current) => current.filter((item) => item.id !== pendingDelete.id));
      if (editingId === pendingDelete.id) closeForm();
      setPendingDelete(null);
      setNotice("Treatment removed from the website.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Unable to remove treatment."); }
  }

  return (
    <main className="min-h-screen bg-[#FFFCF3] px-5 pb-16 pt-7 text-[#4C5534] sm:px-8 lg:px-10 lg:pt-8">
      <div className="mx-auto max-w-[1460px]">
        {storageError && <p role="alert" className="mb-4 rounded-xl border border-[#9a4d42]/20 bg-[#f7e9e5] px-4 py-3 font-montserrat text-[10px] text-[#8d4a40]">{storageError}</p>}
        <header className="rounded-[22px] border border-[#80755F]/15 bg-[#F1EBDD] px-6 py-6 sm:px-8">
          <p className="font-montserrat text-[9px] font-semibold uppercase tracking-[0.18em] text-[#80755F]">Website management</p>
          <h1 className="mt-2 font-seasons text-[clamp(2.2rem,4vw,3.2rem)] leading-none text-[#4C5534]">Treatments</h1>
        </header>

        <section className="mt-5 grid gap-3 sm:grid-cols-4 sm:items-stretch" aria-label="Treatment summary">
          <article className="rounded-[18px] border border-[#80755F]/15 bg-[#F7F2E8] px-5 py-4"><p className="font-seasons text-3xl text-[#4C5534]">{items.length}</p><p className="mt-1 font-montserrat text-[9px] font-semibold uppercase tracking-wide text-[#80755F]">Total treatments</p></article>
          <article className="rounded-[18px] border border-[#80755F]/15 bg-[#E8EEE3] px-5 py-4"><p className="font-seasons text-3xl text-[#4C5534]">{items.filter((item) => item.isAvailable).length}</p><p className="mt-1 font-montserrat text-[9px] font-semibold uppercase tracking-wide text-[#4F6442]">Available</p></article>
          <article className="rounded-[18px] border border-[#80755F]/15 bg-[#F3EAE3] px-5 py-4"><p className="font-seasons text-3xl text-[#4C5534]">{items.filter((item) => !item.isAvailable).length}</p><p className="mt-1 font-montserrat text-[9px] font-semibold uppercase tracking-wide text-[#8A6653]">Unavailable</p></article>
          <div className="flex items-center"><button type="button" onClick={openNew} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[18px] bg-[#4C5534] px-4 font-montserrat text-[9px] font-semibold uppercase tracking-[0.08em] text-white transition-colors hover:bg-[#35452F]"><Icon><path d="M12 5v14M5 12h14" /></Icon> Add treatment</button></div>
        </section>

        <section className="mt-5 overflow-hidden rounded-[24px] border border-[#80755F]/15 bg-[#F3F0E6]">
          <div className="grid gap-3 border-b border-[#334b39]/10 p-4 lg:grid-cols-[1fr_220px_auto] lg:items-center sm:p-5">
            <label className="flex min-h-11 items-center gap-2 rounded-xl border border-[#80755F]/20 bg-[#F8F4EB] px-3"><Icon><circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" /></Icon><span className="sr-only">Search treatments</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search treatments..." className="min-w-0 flex-1 bg-transparent font-montserrat text-[10px] outline-none" /></label>
            <AdminDropdown value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} className="min-h-11 rounded-xl border border-[#334b39]/10 bg-[#f5f1e7] px-3 font-montserrat text-[10px] text-[#4c5534] outline-none"><option value="all">All categories</option>{categories.map((category) => <option key={category.slug} value={category.slug}>{category.name}</option>)}</AdminDropdown>
            <div className="flex rounded-full bg-[#edf0e8] p-1">{(["all", "available", "unavailable"] as const).map((status) => <button key={status} type="button" onClick={() => setStatusFilter(status)} className={`min-h-9 rounded-full px-3 font-montserrat text-[8px] font-bold uppercase tracking-[0.08em] ${statusFilter === status ? "bg-white text-[#36513c] shadow-sm" : "text-[#858c85]"}`}>{status}</button>)}</div>
          </div>
          <div className="p-4 sm:p-5">
            {visible.length ? (
              <>
                <div className="grid items-start gap-3 md:grid-cols-3">
                  {visible.slice(0, showAll ? visible.length : 9).map((item) => (
                    <article key={item.id} className="overflow-hidden rounded-[20px] border border-[#80755F]/15 bg-[#F8F4EB] shadow-[0_10px_28px_-24px_rgba(35,54,40,0.5)] transition-shadow hover:shadow-[0_16px_34px_-24px_rgba(35,54,40,0.45)]">
                      <div className="relative aspect-[4/3] overflow-hidden bg-[#E8E4DC]">
                        {item.image && item.image.startsWith("/") ? <Image src={item.image} alt={item.name} fill sizes="(max-width: 768px) 90vw, 28vw" className="object-cover" /> : item.image ? <Image src={item.image} alt={item.name} fill sizes="(max-width: 768px) 90vw, 30vw" className="object-cover" unoptimized /> : <div className="grid h-full place-items-center bg-[#E8EEE3] font-seasons text-4xl text-[#4C5534]">{item.name.slice(0,1)}</div>}
                      </div>
                      <div className="p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className={`rounded-full px-2.5 py-1 font-montserrat text-[8px] font-bold uppercase tracking-wide ${item.isAvailable ? "bg-[#E8EEE3] text-[#4F6442]" : "bg-[#F3EAE3] text-[#8A6653]"}`}>{item.isAvailable ? "Available" : "Unavailable"}</span>
                          <span className="font-montserrat text-[8px] font-semibold uppercase tracking-wide text-[#80755F]">{item.categoryName}</span>
                        </div>
                        <h2 className="mt-2 line-clamp-2 min-h-[2.5rem] font-seasons text-lg leading-tight text-[#4C5534]">{item.name}</h2>
                        <p className="mt-1 line-clamp-1 font-montserrat text-[9px] text-[#80755F]">{item.groupName}</p>
                        <p className="mt-3 font-montserrat text-xs font-semibold text-[#4F6442]">{item.price || "Price upon inquiry"}</p>
                        <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[#80755F]/15 pt-3">
                          <button type="button" onClick={() => edit(item)} className="min-h-8 flex-1 rounded-full border border-[#4C5534]/20 px-2 font-montserrat text-[7px] font-bold uppercase text-[#4C5534] transition-colors hover:bg-[#E8EEE3]">Edit</button>
                          <button type="button" onClick={() => toggleAvailability(item)} className="min-h-8 flex-1 rounded-full border border-[#80755F]/25 px-2 font-montserrat text-[7px] font-bold uppercase text-[#80755F] transition-colors hover:bg-[#F1EBDD]">{item.isAvailable ? "Mark unavailable" : "Mark available"}</button>
                          <button type="button" onClick={() => setPendingDelete(item)} aria-label={"Remove " + item.name} className="grid h-8 w-8 place-items-center rounded-full border border-[#8A5148]/20 text-[#8A5148] transition-colors hover:bg-[#F3EAE3]"><Icon><path d="M4 7h16M10 11v6M14 11v6M5 7l1 14h12l1-14M9 7V4h6v3" /></Icon></button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
                {visible.length > 9 && <div className="flex justify-center pt-6"><button type="button" onClick={() => setShowAll((current) => !current)} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-[#4C5534]/25 bg-[#F1EBDD] px-6 font-montserrat text-[9px] font-semibold uppercase tracking-[0.08em] text-[#4C5534] transition-colors hover:bg-[#E8EEE3]">{showAll ? "Show less" : `Show more (${visible.length - 9})`}<Icon><path d={showAll ? "m6 15 6-6 6 6" : "m6 9 6 6 6-6"} /></Icon></button></div>}
              </>
            ) : <p className="px-6 py-14 text-center font-montserrat text-xs text-[#80755F]">No treatments match your filters.</p>}
          </div>        </section>

        {formOpen && createPortal(
          <div className="fixed inset-0 z-[80] flex items-center justify-center bg-[#25291f]/55 px-4 py-6 backdrop-blur-sm" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeForm(); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="treatment-form-title" className="scrollbar-hidden max-h-[calc(100dvh-3rem)] w-full max-w-[860px] overflow-y-auto rounded-[24px] border border-[#80755F]/20 bg-[#F8F4EB] p-5 shadow-2xl sm:p-7">
            <div className="flex items-start justify-between gap-3"><div><p className="font-montserrat text-[9px] font-semibold uppercase tracking-[0.16em] text-[#80755f]">{editingId ? "Edit treatment" : "New treatment"}</p><h2 id="treatment-form-title" className="font-seasons mt-2 text-2xl text-[#4c5534]">{editingId ? "Update treatment details" : "Add a treatment"}</h2></div><AdminCloseButton onClick={closeForm} /></div>
            <form onSubmit={save} className="mt-5 grid gap-4 md:grid-cols-2">
              <label className="block"><span className="mb-1.5 block font-montserrat text-[9px] font-semibold uppercase text-[#80755f]">Treatment name *</span><input required value={form.name} onChange={(event) => update("name", event.target.value)} className="min-h-11 w-full rounded-xl border border-[#334b39]/15 bg-[#fffcf3] px-3 font-montserrat text-xs outline-none" /></label>
              <label className="block"><span className="mb-1.5 block font-montserrat text-[9px] font-semibold uppercase text-[#80755f]">Slug *</span><input required value={form.slug} onChange={(event) => update("slug", event.target.value)} className="min-h-11 w-full rounded-xl border border-[#334b39]/15 bg-[#fffcf3] px-3 font-montserrat text-xs outline-none" placeholder="e.g. aqua-reset-facial" /></label>
              <label className="block"><span className="mb-1.5 block font-montserrat text-[9px] font-semibold uppercase text-[#80755f]">Category</span><AdminDropdown value={form.categorySlug} onChange={(event) => chooseCategory(event.target.value)} className="min-h-11 w-full rounded-xl border border-[#334b39]/15 bg-[#fffcf3] px-3 font-montserrat text-xs">{categories.map((category) => <option key={category.slug} value={category.slug}>{category.name}</option>)}</AdminDropdown></label>
              <label className="block"><span className="mb-1.5 block font-montserrat text-[9px] font-semibold uppercase text-[#80755f]">Collection *</span><AdminDropdown required value={form.groupSlug} onChange={(event) => chooseGroup(event.target.value)} className="min-h-11 w-full rounded-xl border border-[#334b39]/15 bg-[#fffcf3] px-3 font-montserrat text-xs">{(categories.find((category) => category.slug === form.categorySlug)?.groups ?? []).map((group) => <option key={group.slug} value={group.slug}>{group.title}</option>)}</AdminDropdown></label>
              <label className="block md:col-span-2"><span className="mb-1.5 block font-montserrat text-[9px] font-semibold uppercase text-[#80755f]">Description</span><textarea rows={3} value={form.description} onChange={(event) => update("description", event.target.value)} className="w-full rounded-xl border border-[#334b39]/15 bg-[#fffcf3] px-3 py-3 font-montserrat text-xs leading-6" /></label>
              <label className="block md:col-span-2"><span className="mb-1.5 block font-montserrat text-[9px] font-semibold uppercase text-[#80755f]">Treatment card description</span><textarea rows={2} value={form.cardDescription ?? ""} onChange={(event) => update("cardDescription", event.target.value)} className="w-full rounded-xl border border-[#334b39]/15 bg-[#fffcf3] px-3 py-3 font-montserrat text-xs leading-6" /></label>
              <label className="block"><span className="mb-1.5 block font-montserrat text-[9px] font-semibold uppercase text-[#80755f]">Facial selection</span><AdminDropdown value={form.collection ?? ""} onChange={(event) => update("collection", event.target.value ? event.target.value as ManagedTreatmentInput["collection"] : undefined)} className="min-h-11 w-full rounded-xl border border-[#334b39]/15 bg-[#fffcf3] px-3 font-montserrat text-xs"><option value="">None</option><option>Premium Facial Selections</option><option>Elite Facial Selections</option></AdminDropdown></label>
              <label className="flex items-center gap-2 font-montserrat text-[9px] font-semibold uppercase text-[#80755f]"><input type="checkbox" checked={form.imageAvailable ?? true} onChange={(event) => update("imageAvailable", event.target.checked)} />Image available on website</label>
              <label className="block"><span className="mb-1.5 block font-montserrat text-[9px] font-semibold uppercase text-[#80755f]">Price</span><input value={form.price} onChange={(event) => update("price", event.target.value)} className="min-h-11 w-full rounded-xl border border-[#334b39]/15 bg-[#fffcf3] px-3 font-montserrat text-xs" placeholder="₱1,280" /></label>
              <label className="block"><span className="mb-1.5 block font-montserrat text-[9px] font-semibold uppercase text-[#80755f]">Price label</span><AdminDropdown value={form.priceLabel} onChange={(event) => update("priceLabel", event.target.value as ManagedTreatmentInput["priceLabel"])} className="min-h-11 w-full rounded-xl border border-[#334b39]/15 bg-[#fffcf3] px-3 font-montserrat text-xs"><option>Per session</option><option>Starting price</option><option>Package</option><option>Price</option></AdminDropdown></label>
              <label className="block"><span className="mb-1.5 block font-montserrat text-[9px] font-semibold uppercase text-[#80755f]">Package price</span><input value={form.packagePrice ?? ""} onChange={(event) => update("packagePrice", event.target.value)} className="min-h-11 w-full rounded-xl border border-[#334b39]/15 bg-[#fffcf3] px-3 font-montserrat text-xs" /></label>
              <label className="block"><span className="mb-1.5 block font-montserrat text-[9px] font-semibold uppercase text-[#80755f]">Price note</span><input value={form.priceNote ?? ""} onChange={(event) => update("priceNote", event.target.value)} className="min-h-11 w-full rounded-xl border border-[#334b39]/15 bg-[#fffcf3] px-3 font-montserrat text-xs" /></label>
              <label className="block"><span className="mb-1.5 block font-montserrat text-[9px] font-semibold uppercase text-[#80755f]">Display order (lower appears first)</span><input type="number" min={0} max={100000} required value={form.sortOrder} onChange={(event) => update("sortOrder", Number(event.target.value))} className="min-h-11 w-full rounded-xl border border-[#334b39]/15 bg-[#fffcf3] px-3 font-montserrat text-xs" /></label>
              <label className="block md:col-span-2"><span className="mb-1.5 block font-montserrat text-[9px] font-semibold uppercase text-[#80755f]">Benefits (one per line)</span><textarea rows={3} value={benefitsDraft} onChange={(event) => { setBenefitsDraft(event.target.value); update("benefits", splitLines(event.target.value)); }} className="w-full rounded-xl border border-[#334b39]/15 bg-[#fffcf3] px-3 py-3 font-montserrat text-xs leading-6" /></label>
              <label className="block"><span className="mb-1.5 block font-montserrat text-[9px] font-semibold uppercase text-[#80755f]">Duration</span><input value={form.duration} onChange={(event) => update("duration", event.target.value)} className="min-h-11 w-full rounded-xl border border-[#334b39]/15 bg-[#fffcf3] px-3 font-montserrat text-xs" /></label>
              <label className="block"><span className="mb-1.5 block font-montserrat text-[9px] font-semibold uppercase text-[#80755f]">Sessions</span><input value={form.sessions} onChange={(event) => update("sessions", event.target.value)} className="min-h-11 w-full rounded-xl border border-[#334b39]/15 bg-[#fffcf3] px-3 font-montserrat text-xs" /></label>
              <label className="block md:col-span-2"><span className="mb-1.5 block font-montserrat text-[9px] font-semibold uppercase text-[#80755f]">Downtime / recovery</span><input value={form.downtime} onChange={(event) => update("downtime", event.target.value)} className="min-h-11 w-full rounded-xl border border-[#334b39]/15 bg-[#fffcf3] px-3 font-montserrat text-xs" /></label>
              <div className="md:col-span-2 rounded-2xl border border-dashed border-[#334b39]/20 bg-[#fffcf3] p-4"><p className="font-montserrat text-[9px] font-semibold uppercase text-[#80755f]">Treatment image</p>{imagePreview && <div className="relative mt-3 h-36 w-36 overflow-hidden rounded-xl"><Image src={imagePreview} alt="Treatment preview" fill sizes="144px" className="object-cover" unoptimized /></div>}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleImage} className="mt-3 block w-full font-montserrat text-[10px] text-[#80755f] file:mr-3 file:rounded-full file:border-0 file:bg-[#4c5534] file:px-4 file:py-2 file:font-montserrat file:text-[9px] file:font-semibold file:text-white" /></div>
              <div className="md:col-span-2 flex flex-wrap items-center justify-end gap-3 border-t border-[#334b39]/10 pt-4"><button type="submit" disabled={saving} className="min-h-11 rounded-full bg-[#4c5534] px-6 font-montserrat text-[10px] font-semibold uppercase tracking-[0.1em] text-white disabled:opacity-50">{saving ? "Saving…" : editingId ? "Save changes" : "Add treatment"}</button></div>
            </form>
          </section>
          </div>, document.body
        )}
      </div>

      {pendingDelete && createPortal(
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-[#172119]/55 px-5 py-8 backdrop-blur-sm" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setPendingDelete(null); }}>
          <section role="alertdialog" aria-modal="true" aria-labelledby="delete-treatment-title" className="w-full max-w-[440px] rounded-[24px] border border-[#334b39]/10 bg-[#fffcf3] p-6 shadow-2xl sm:p-7">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#f3e8e2] text-[#8a5148]"><Icon><path d="M3 6h18M8 6V4h8v2m-9 0 1 14h8l1-14M10 10v6m4-6v6" /></Icon></div>
            <p className="mt-5 font-montserrat text-[9px] font-semibold uppercase tracking-[0.18em] text-[#8a5148]">Remove treatment</p>
            <h2 id="delete-treatment-title" className="font-seasons mt-2 text-2xl text-[#4c5534]">Are you sure?</h2>
            <p className="mt-3 font-montserrat text-xs leading-6 text-[#80755f]">Remove <strong className="font-semibold text-[#4c5534]">{pendingDelete.name}</strong> from the treatment list?</p>
            <div className="mt-7 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button type="button" onClick={() => setPendingDelete(null)} className="min-h-11 rounded-full border border-[#334b39]/20 px-5 font-montserrat text-[9px] font-semibold uppercase text-[#526557]">Cancel</button><button type="button" onClick={confirmDelete} className="min-h-11 rounded-full bg-[#8d5148] px-5 font-montserrat text-[9px] font-semibold uppercase text-white">Yes, remove</button></div>
          </section>
        </div>, document.body
      )}
      {notice && <div role="status" className="fixed bottom-5 right-5 z-[60] max-w-sm rounded-2xl border border-[#334b39]/10 bg-white px-5 py-4 font-montserrat text-[10px] leading-5 text-[#4f6442] shadow-xl">{notice}</div>}
    </main>
  );
}
