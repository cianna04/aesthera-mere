"use client";

import ResultImageField from "@/components/admin/ResultImageField";
import HomepageResultsArranger from "@/components/admin/HomepageResultsArranger";
import type { HomepageComparisonRef } from "@/lib/homepage-result-order";

import AdminModalPortal from "@/components/admin/AdminModalPortal";

import AdminCloseButton from "@/components/admin/AdminCloseButton";
import AdminDropdown from "@/components/admin/AdminDropdown";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import type { TreatmentResult } from "@/data/results";
import { compareHomepageOrder } from "@/lib/home-results";

type ResultEntry = { id: string; groupId: string; photoIndex: number; title: string; view: string; before: string; after: string; isPublished: boolean; showOnHomepage: boolean; homepageOrder?: number; layout?: "stacked"; combined?: boolean; homepageTitle?: string; homepageBefore?: string; homepageAfter?: string };
type ImageSide = "before" | "after" | "homepageBefore" | "homepageAfter";
type FormState = Omit<ResultEntry, "id" | "groupId" | "photoIndex" | "isPublished" | "showOnHomepage" | "homepageOrder">;
const emptyForm: FormState = { title: "", view: "Front view", before: "", after: "" };

const resultEntries = (results: TreatmentResult[]): ResultEntry[] => results.flatMap((result) =>
  result.photos.map((photo, index) => ({
    id: `${result.id}-${index}`,
    groupId: result.id,
    photoIndex: index,
    title: result.title,
    view: photo.view,
    before: photo.before,
    after: photo.after,
    isPublished: result.isPublished === true,
    showOnHomepage: photo.showOnHomepage === true,
    homepageOrder: photo.homepageOrder,
    layout: photo.layout, combined: photo.combined,
    homepageTitle: photo.homepageTitle, homepageBefore: photo.homepageBefore, homepageAfter: photo.homepageAfter,
  })),
);

function Icon({ children }: { children: React.ReactNode }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">{children}</svg>;
}

export default function ResultsWorkspace({ initialResults }: { initialResults: TreatmentResult[] }) {
  const router = useRouter();
  const [groups, setGroups] = useState(initialResults);
  const items = useMemo(() => resultEntries(groups), [groups]);
  const [saving, setSaving] = useState(false);
  const [activeCrop, setActiveCrop] = useState<ImageSide | null>(null);
  const [query, setQuery] = useState("");
  const [treatmentFilter, setTreatmentFilter] = useState("");
  const [publicationFilter, setPublicationFilter] = useState<"all" | "published" | "draft">("all");
  const [homepageFilter, setHomepageFilter] = useState<"all" | "selected" | "not-selected">("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [notice, setNotice] = useState("");
  const [pendingDelete, setPendingDelete] = useState<ResultEntry | null>(null);
  const [arrangeOpen, setArrangeOpen] = useState(false);
  const homepageItems = useMemo(() => items.filter((item) => item.showOnHomepage).sort(compareHomepageOrder), [items]);
  const treatmentOptions = useMemo(() => [...new Set(items.map((item) => item.title))].sort((a, b) => a.localeCompare(b)), [items]);

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    return items.filter((item) => {
      const matchesSearch = !term || [item.title, item.view].some((value) => value.toLowerCase().includes(term));
      const matchesTreatment = !treatmentFilter || item.title === treatmentFilter;
      const matchesPublication = publicationFilter === "all" || (publicationFilter === "published" ? item.isPublished : !item.isPublished);
      const matchesHomepage = homepageFilter === "all" || (homepageFilter === "selected" ? item.showOnHomepage : !item.showOnHomepage);
      return matchesSearch && matchesTreatment && matchesPublication && matchesHomepage;
    });
  }, [items, query, treatmentFilter, publicationFilter, homepageFilter]);

  function clearFilters() {
    setQuery("");
    setTreatmentFilter("");
    setPublicationFilter("all");
    setHomepageFilter("all");
  }

  function openAdd() {
    setActiveCrop(null);
    setEditingId(null);
    setForm(emptyForm);
    setNotice("");
    setFormOpen(true);
  }

  function openEdit(item: ResultEntry) {
    setActiveCrop(null);
    setEditingId(item.id);
    setForm({ title: item.title, view: item.view, before: item.before, after: item.after,
      homepageTitle: item.homepageTitle ?? "", homepageBefore: item.homepageBefore ?? "", homepageAfter: item.homepageAfter ?? "" });
    setNotice("");
    setFormOpen(true);
  }

  function closeForm() {
    setActiveCrop(null);
    setEditingId(null);
    setFormOpen(false);
    setForm(emptyForm);
    setNotice("");
  }

  function imageField(side: ImageSide, label: string, previewLabel: string) {
    return <ResultImageField key={side} label={label} previewLabel={previewLabel} src={form[side] ?? ""}
      disabled={saving || (activeCrop !== null && activeCrop !== side)} cropping={activeCrop === side}
      onCropOpen={() => { setNotice(""); setActiveCrop(side); }} onCropClose={() => setActiveCrop(null)}
      onChange={(src) => { setNotice(""); setForm((current) => ({ ...current, [side]: src })); }} onError={setNotice} />;
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (activeCrop) { setNotice("Apply or cancel the current crop before saving the result."); return; }
    if (!form.title.trim() || !form.view.trim() || !form.before || !form.after) {
      setNotice("Treatment name, view, before photo and after photo are required.");
      return;
    }
    if (Boolean(form.homepageBefore) !== Boolean(form.homepageAfter)) {
      setNotice("Choose both homepage pictures, or select Use gallery pictures.");
      return;
    }
    const selected = items.find((item) => item.id === editingId);
    setSaving(true);
    try {
      const response = await fetch("/api/admin/results", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(selected ? { groupId: selected.groupId, photoIndex: selected.photoIndex } : {}),
          entry: form,
        }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Unable to save result.");
      const saved = body.result as TreatmentResult;
      setGroups((current) => selected
        ? current.map((group) => group.id === saved.id ? saved : group)
        : [...current, saved]);
      closeForm();
      setNotice(saved.isPublished ? "Published result updated." : "Result saved as a draft.");
      router.refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to save result.");
    } finally {
      setSaving(false);
    }
  }

  async function changePublication(id: string, publish: boolean) {
    setSaving(true); setNotice("");
    try {
      const response = await fetch("/api/admin/results", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, publish }) });
      const body = await response.json() as { error?: string; result?: TreatmentResult };
      if (!response.ok || !body.result) throw new Error(body.error || "Unable to update publication.");
      setGroups((current) => current.map((group) => group.id === id ? body.result! : group));
      setNotice(publish ? "Result published." : "Result withdrawn from the public gallery.");
      router.refresh();
    } catch (error) { setNotice(error instanceof Error ? error.message : "Unable to update publication."); }
    finally { setSaving(false); }
  }

  async function changeHomepage(item: ResultEntry) {
    setSaving(true); setNotice("");
    try {
      const response = await fetch("/api/admin/results", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.groupId, photoIndex: item.photoIndex, showOnHomepage: !item.showOnHomepage }),
      });
      const body = await response.json() as { error?: string; result?: TreatmentResult };
      if (!response.ok || !body.result) throw new Error(body.error || "Unable to save homepage selection.");
      const saved = body.result;
      setGroups((current) => current.map((group) => group.id === saved.id ? saved : group));
      setNotice(item.showOnHomepage ? "Comparison removed from homepage." :
        saved.isPublished ? "Comparison added to homepage." : "Homepage selection saved. Publish this result to display it.");
      router.refresh();
    } catch (error) { setNotice(error instanceof Error ? error.message : "Unable to save homepage selection."); }
    finally { setSaving(false); }
  }

  async function saveHomepageArrangement(order: HomepageComparisonRef[], previousOrder: HomepageComparisonRef[]) {
    setSaving(true);
    try {
      const response = await fetch("/api/admin/results", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reorder-homepage", order, previousOrder }),
      });
      const body = await response.json() as { error?: string; results?: TreatmentResult[] };
      if (!response.ok || !body.results) throw new Error(body.error || "Unable to save homepage order.");
      const saved = new Map(body.results.map((result) => [result.id, result]));
      setGroups((current) => current.map((group) => saved.get(group.id) ?? group));
      setArrangeOpen(false);
      setNotice("Homepage order saved.");
      router.refresh();
    } finally { setSaving(false); }
  }

  async function removeResult() {
    if (!pendingDelete) return;
    setSaving(true);
    try {
      const response = await fetch("/api/admin/results", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ groupId: pendingDelete.groupId, photoIndex: pendingDelete.photoIndex }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Unable to remove result.");
      setGroups((current) => body.result
        ? current.map((group) => group.id === pendingDelete.groupId ? body.result as TreatmentResult : group)
        : current.filter((group) => group.id !== pendingDelete.groupId));
      if (editingId === pendingDelete.id) closeForm();
      setPendingDelete(null);
      setNotice("Result removed from the workspace and public gallery.");
      router.refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to remove result.");
    } finally {
      setSaving(false);
    }
  }

  const resultForm = formOpen ? (
    <section role="dialog" aria-modal="true" aria-labelledby="result-form-title" className="rounded-[22px] border border-[#4C5534]/12 bg-[#fffefa] p-5 shadow-[0_10px_32px_rgba(51,75,57,0.055)] sm:p-7">
      <div className="flex items-start justify-between gap-4 border-b border-[#4C5534]/12 pb-4">
        <div><p className="font-montserrat text-[9px] font-semibold uppercase tracking-[0.16em] text-[#80755f]">{editingId ? "Edit result" : "New result"}</p><h2 id="result-form-title" className="mt-2 font-seasons text-2xl text-[#4C5534]">{editingId ? "Update result" : "Add a result"}</h2></div>
        <AdminCloseButton onClick={closeForm} />
      </div>
      {notice && <p role="alert" className="mt-4 rounded-xl bg-[#f7e9e5] px-4 py-3 font-montserrat text-xs text-[#8a5148]">{notice}</p>}
      <form onSubmit={save} className="mt-6 grid gap-5 md:grid-cols-2">
        <label className="block"><span className="mb-1.5 block font-montserrat text-[9px] font-semibold uppercase text-[#80755f]">Treatment *</span><input required value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} className="min-h-11 w-full rounded-xl border border-[#4C5534]/18 bg-[#FFFCF3] px-3 font-montserrat text-xs outline-none focus:border-[#71835e] focus:ring-2 focus:ring-[#71835e]/10" placeholder="e.g. Ultraformer MPT" /></label>
        <label className="block"><span className="mb-1.5 block font-montserrat text-[9px] font-semibold uppercase text-[#80755f]">View / area *</span><input required value={form.view} onChange={(event) => setForm((current) => ({ ...current, view: event.target.value }))} className="min-h-11 w-full rounded-xl border border-[#4C5534]/18 bg-[#FFFCF3] px-3 font-montserrat text-xs outline-none focus:border-[#71835e] focus:ring-2 focus:ring-[#71835e]/10" placeholder="e.g. Front view" /></label>
        {imageField("before", "Before photo *", "before result preview")}
        {imageField("after", "After photo *", "after result preview")}
        <details className="rounded-2xl border border-[#4C5534]/12 bg-[#F5F1E7] p-4 md:col-span-2" onToggle={(event) => {
          if (!event.currentTarget.open && (activeCrop === "homepageBefore" || activeCrop === "homepageAfter")) setActiveCrop(null);
        }}>
          <summary className="cursor-pointer font-montserrat text-xs font-semibold text-[#4C5534]">Homepage appearance</summary>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="sm:col-span-2"><span className="mb-1.5 block font-montserrat text-[9px] font-semibold uppercase text-[#80755F]">Homepage title (optional)</span>
              <input value={form.homepageTitle ?? ""} maxLength={180} placeholder={form.title || "Use treatment name"} onChange={(event) => setForm((current) => ({ ...current, homepageTitle: event.target.value }))}
                className="min-h-11 w-full rounded-xl border border-[#4C5534]/18 bg-[#FFFCF3] px-3 font-montserrat text-xs outline-none focus:border-[#71835e]" />
            </label>
            <p className="font-montserrat text-[10px] leading-5 text-[#80755F] sm:col-span-2">Use the gallery pictures or choose a separate before-and-after pair for the homepage.</p>
            {imageField("homepageBefore", "Homepage before picture", "Homepage before preview")}
            {imageField("homepageAfter", "Homepage after picture", "Homepage after preview")}
            {(form.homepageBefore || form.homepageAfter) && <button type="button" disabled={saving || activeCrop !== null} onClick={() => setForm((current) => ({ ...current, homepageBefore: "", homepageAfter: "" }))}
              className="min-h-11 justify-self-start rounded-full border border-[#4C5534]/20 px-4 font-montserrat text-[10px] font-semibold sm:col-span-2">Use gallery pictures</button>}
          </div>
        </details>
        <div className="md:col-span-2 flex justify-end border-t border-[#4C5534]/12 pt-4"><button type="submit" disabled={saving || activeCrop !== null} className="min-h-11 rounded-full bg-[#4c5534] px-6 font-montserrat text-[10px] font-semibold uppercase tracking-[0.1em] text-white transition-colors hover:bg-[#3d472a] disabled:opacity-50">{saving ? "Saving…" : editingId ? "Save changes" : "Add result"}</button></div>
      </form>
    </section>
  ) : null;

  return (
    <main className="min-h-screen bg-[#FFFCF3] px-5 pb-16 pt-7 text-[#4C5534] sm:px-8 lg:px-10 lg:pt-8">
      <div className="mx-auto max-w-[1460px]">
        <header className="mb-7 rounded-[22px] border border-[#80755F]/15 bg-[#F1EBDD] px-6 py-6 sm:px-8">
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div>
              <p className="font-montserrat text-[9px] font-semibold uppercase tracking-[0.18em] text-[#80755F]">Website management</p>
              <h1 className="mt-2 font-seasons text-[clamp(2.2rem,4vw,3.2rem)] leading-none text-[#4C5534]">Results</h1>
            </div>
            <div className="flex flex-wrap items-end gap-6">
              <div><p className="font-seasons text-3xl leading-none text-[#4C5534]">{items.length}</p><p className="mt-1.5 font-montserrat text-[8px] font-semibold uppercase tracking-[0.15em] text-[#80755F]">Comparisons</p></div>
              <div className="h-9 w-px bg-[#80755F]/25" />
              <div><p className="font-seasons text-3xl leading-none text-[#4C5534]">{new Set(items.map((item) => item.title)).size}</p><p className="mt-1.5 font-montserrat text-[8px] font-semibold uppercase tracking-[0.15em] text-[#80755F]">Treatments</p></div>
              <button type="button" onClick={openAdd} disabled={saving} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full bg-[#4C5534] px-5 font-montserrat text-[9px] font-bold uppercase tracking-[0.1em] text-white transition-colors hover:bg-[#35452F] disabled:opacity-50"><Icon><path d="M12 5v14M5 12h14" /></Icon> Add result</button>
            </div>
          </div>
        </header>

        <section className="mb-7 flex flex-wrap items-center justify-between gap-4 rounded-[22px] border border-[#80755F]/15 bg-[#F8F4EB] p-5 sm:p-6">
          <div><h2 className="font-seasons text-2xl">Homepage results</h2><p className="mt-2 font-montserrat text-[10px] leading-5 text-[#80755F]">Arrange all selected comparisons, including drafts. Publish drafts to display them on the homepage.</p><p className="mt-1 font-montserrat text-[10px] text-[#80755F]">{homepageItems.length} selected · {homepageItems.filter((item) => !item.isPublished).length} awaiting publication</p></div>
          <div className="flex flex-wrap gap-3"><a href="/#results" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-full border border-[#4C5534]/20 px-5 font-montserrat text-[10px] font-semibold">View homepage ↗</a><button type="button" disabled={saving || homepageItems.length === 0} onClick={() => { setNotice(""); setArrangeOpen(true); }} className="min-h-11 rounded-full bg-[#4C5534] px-5 font-montserrat text-[10px] font-semibold text-white disabled:opacity-50">Arrange homepage results</button></div>
          {homepageItems.length === 0 && <p className="w-full font-montserrat text-[10px] text-[#80755F]">Select a comparison below to start arranging.</p>}
        </section>

        <section>
          <p className="mb-4 font-montserrat text-[10px] leading-5 text-[#80755F]">Choose which comparisons to show on the homepage. Only published results appear there.</p>
          <p id="result-publication-note" className="mb-4 font-montserrat text-[10px] leading-5 text-[#80755F]">Publishing or unpublishing a result also updates its other views.</p>
          <div className="mb-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <label className="block sm:col-span-2 xl:col-span-1">
              <span className="mb-1.5 block font-montserrat text-[9px] font-semibold text-[#80755F]">Search</span>
              <span className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-[#80755F]/20 bg-[#F7F2E8] px-4">
              <Icon><circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" /></Icon>
              <span className="sr-only">Search results</span>
              <input aria-label="Search results" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search treatment or view..." className="min-w-0 flex-1 bg-transparent font-montserrat text-[10px] outline-none" />
              </span>
            </label>
            <label className="block">
              <span className="mb-1.5 block font-montserrat text-[9px] font-semibold text-[#80755F]">Treatment</span>
              <AdminDropdown aria-label="Filter results by treatment" value={treatmentFilter} onChange={(event) => setTreatmentFilter(event.target.value)}>
                <option value="">All treatments</option>
                {treatmentOptions.map((treatment) => <option key={treatment} value={treatment}>{treatment}</option>)}
              </AdminDropdown>
            </label>
            <label className="block">
              <span className="mb-1.5 block font-montserrat text-[9px] font-semibold text-[#80755F]">Publication status</span>
              <AdminDropdown aria-label="Filter results by publication status" value={publicationFilter} onChange={(event) => setPublicationFilter(event.target.value as typeof publicationFilter)}>
                <option value="all">All statuses</option>
                <option value="published">Published</option>
                <option value="draft">Draft</option>
              </AdminDropdown>
            </label>
            <label className="block">
              <span className="mb-1.5 block font-montserrat text-[9px] font-semibold text-[#80755F]">Homepage selection</span>
              <AdminDropdown aria-label="Filter results by homepage selection" value={homepageFilter} onChange={(event) => setHomepageFilter(event.target.value as typeof homepageFilter)}>
                <option value="all">All comparisons</option>
                <option value="selected">Selected for homepage</option>
                <option value="not-selected">Not selected for homepage</option>
              </AdminDropdown>
            </label>
          </div>
          <div className="mb-5 flex min-h-9 flex-wrap items-center justify-between gap-2">
            <p role="status" className="font-montserrat text-[10px] text-[#80755F]">Showing {visible.length} of {items.length} comparisons</p>
            {(query || treatmentFilter || publicationFilter !== "all" || homepageFilter !== "all") && <button type="button" onClick={clearFilters} className="min-h-9 rounded-full border border-[#4C5534]/20 px-4 font-montserrat text-[10px] font-semibold text-[#4C5534] hover:bg-[#E8EEE3]">Clear filters</button>}
          </div>

          {visible.length > 0 ? (
            <div className="grid items-start gap-5 md:grid-cols-2 xl:grid-cols-3">
              {visible.map((item) => <article key={item.id} className="overflow-hidden rounded-[22px] border border-[#80755F]/15 bg-[#F8F4EB] shadow-[0_12px_32px_-28px_rgba(35,54,40,0.55)] transition-shadow duration-200 hover:shadow-[0_18px_38px_-26px_rgba(35,54,40,0.45)]">
                <div className="bg-[#F1EBDD] p-3">
                  <div className="grid grid-cols-2 gap-2">
                    {[{src:item.before,label:"Before"},{src:item.after,label:"After"}].map((photo) => <figure key={photo.label} className="min-w-0">
                      <div className="relative aspect-[4/5] overflow-hidden rounded-xl bg-[#E8E4DC]"><Image src={photo.src} alt={photo.label + " " + item.title} fill sizes="(max-width: 768px) 45vw, 25vw" className="object-cover" unoptimized /></div>
                      <figcaption className="mt-2 text-center font-montserrat text-[8px] font-bold uppercase tracking-[0.15em] text-[#69745F]">{photo.label}</figcaption>
                    </figure>)}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-3 px-4 py-4">
                  <div className="min-w-0"><h2 className="truncate font-seasons text-xl text-[#4C5534]">{item.title}</h2><p className="mt-1 font-montserrat text-[9px] text-[#80755F]">{item.view} · {item.isPublished ? "Published" : "Draft"}</p></div>
                  <div className="flex shrink-0 gap-2">
                    <button type="button" onClick={() => void changePublication(item.groupId, !item.isPublished)} disabled={saving}
                      aria-describedby="result-publication-note"
                      className="min-h-9 rounded-full border border-[#4C5534]/20 px-3.5 font-montserrat text-[8px] font-bold uppercase text-[#4C5534] disabled:opacity-50">{item.isPublished ? "Unpublish" : "Publish"}</button>
                    <button type="button" onClick={() => openEdit(item)} disabled={saving} className="min-h-9 rounded-full border border-[#4C5534]/20 px-3.5 font-montserrat text-[8px] font-bold uppercase text-[#4C5534] transition-colors hover:bg-[#E8EEE3] disabled:opacity-50">Edit</button>
                    <button type="button" onClick={() => setPendingDelete(item)} disabled={saving} aria-label={"Remove " + item.title + " " + item.view} className="grid h-9 w-9 place-items-center rounded-full border border-[#8A5148]/20 text-[#8A5148] transition-colors hover:bg-[#F5E9E4] disabled:opacity-50"><Icon><path d="M4 7h16M10 11v6M14 11v6M5 7l1 14h12l1-14M9 7V4h6v3" /></Icon></button>
                  </div>
                </div>
                <label className="flex min-h-12 cursor-pointer items-center justify-between gap-3 border-t border-[#80755F]/15 px-4 py-3 font-montserrat text-[10px] font-semibold text-[#4C5534]">
                  <span>Show on homepage</span>
                  <span className="relative inline-flex shrink-0">
                    <input type="checkbox" role="switch" aria-label={`Show ${item.title}: ${item.view} on homepage`}
                      checked={item.showOnHomepage} disabled={saving} onChange={() => void changeHomepage(item)} className="peer sr-only" />
                    <span aria-hidden="true" className="h-6 w-11 rounded-full bg-[#80755F]/25 transition-colors peer-checked:bg-[#4C5534] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#4C5534] peer-disabled:opacity-50" />
                    <span aria-hidden="true" className="pointer-events-none absolute left-1 top-1 h-4 w-4 rounded-full bg-white shadow-sm transition-transform peer-checked:translate-x-5 peer-disabled:opacity-50" />
                  </span>
                </label>
              </article>)}
            </div>
          ) : <div className="rounded-[22px] border border-dashed border-[#80755F]/25 bg-[#F8F4EB] px-6 py-16 text-center"><p className="font-seasons text-2xl text-[#4C5534]">No matching results</p><p className="mt-2 font-montserrat text-[10px] text-[#80755F]">Try another treatment name, view, or filter.</p></div>}
        </section>
      </div>

      {arrangeOpen && <HomepageResultsArranger items={homepageItems} onClose={() => setArrangeOpen(false)} onSave={saveHomepageArrangement} />}

      {formOpen && resultForm && (<AdminModalPortal>
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-[#25291f]/55 px-4 py-6 backdrop-blur-sm" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeForm(); }}>
          <div className="scrollbar-hidden max-h-[calc(100dvh-3rem)] w-full max-w-[760px] overflow-y-auto rounded-[24px] shadow-2xl">
            {resultForm}
          </div>
        </div>
      </AdminModalPortal>
      )}

      {pendingDelete && <AdminModalPortal><div className="fixed inset-0 z-[90] flex items-center justify-center bg-[#172119]/55 px-5 py-8 backdrop-blur-sm" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setPendingDelete(null); }}><section role="alertdialog" aria-modal="true" aria-labelledby="delete-result-title" className="w-full max-w-[420px] rounded-[24px] border border-[#80755F]/20 bg-[#FFFCF3] p-6 shadow-2xl"><p className="font-montserrat text-[9px] font-semibold uppercase tracking-[0.16em] text-[#8A6653]">Confirm removal</p><h2 id="delete-result-title" className="mt-2 font-seasons text-2xl text-[#4C5534]">Remove this result?</h2><p className="mt-3 font-montserrat text-xs leading-6 text-[#80755F]">{pendingDelete.title} · {pendingDelete.view}</p><div className="mt-6 flex justify-end gap-2"><button type="button" onClick={() => setPendingDelete(null)} className="min-h-10 rounded-full border border-[#4C5534]/20 px-5 font-montserrat text-[9px] font-semibold uppercase text-[#4C5534]">Cancel</button><button type="button" onClick={removeResult} className="min-h-10 rounded-full bg-[#8A5148] px-5 font-montserrat text-[9px] font-semibold uppercase text-white">Remove</button></div></section></div></AdminModalPortal>}
      {notice && <div role="status" className="fixed bottom-5 right-5 z-[95] max-w-sm rounded-2xl border border-[#80755F]/15 bg-[#F7F2E8] px-5 py-4 font-montserrat text-[10px] leading-5 text-[#4F6442] shadow-xl">{notice}</div>}
    </main>
  );
}
