"use client";

import AdminDropdown from "@/components/admin/AdminDropdown";
import PromotionEditor, { type PromotionSaveIntent } from "./PromotionEditor";


import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { PromoCard, PromoCampaignSettings } from "@/types/promo";
import PromoCampaignHero from "@/components/promos/PromoCampaignHero";
import PromotionPackagesEditor from "@/components/admin/PromotionPackagesEditor";
import type { MenuCategory } from "@/app/promos/holidayMenu";

type Props = { initialPromos: PromoCard[]; initialCampaign: PromoCampaignSettings; initialPackages: MenuCategory[] };
type PromoForm = Omit<PromoCard, "id">;

const blank: PromoForm = {
  title: "", category: "facials", categoryLabel: "", badge: "", subtitle: "",
  promoPrice: undefined, promoPriceLabel: "", regularPrice: undefined, regularPriceLabel: "",
  savings: "", description: "", recommendedFor: [], inclusions: [], image: "",
  bonusText: "", complimentaryServices: [], validity: "", validUntil: "", terms: [], sessions: "",
  publishedAt: new Date(0).toISOString(), isActive: true, pricing: { mode: "fixed" },
};

function isExpired(promo: PromoCard, todayDate: string | null) {
  return Boolean(todayDate && promo.validUntil && promo.validUntil < todayDate);
}

function Icon({ children }: { children: React.ReactNode }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">{children}</svg>;
}

export default function PromotionsWorkspace({ initialPromos, initialCampaign, initialPackages }: Props) {
  const router = useRouter();
  const [promos, setPromos] = useState(initialPromos);
  const [saving, setSaving] = useState(false);
  const [campaign, setCampaign] = useState(initialCampaign);
  const [todayDate, setTodayDate] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"all" | "active" | "inactive" | "expired" | "draft">("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<PromoForm>(blank);
  const [notice, setNotice] = useState("");
  const [pendingDelete, setPendingDelete] = useState<PromoCard | null>(null);

  useEffect(() => {
    queueMicrotask(() => setTodayDate(new Date().toISOString().slice(0, 10)));
  }, []);

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    return promos.filter((promo) => {
      const matchesText = !term || [promo.title, promo.subtitle, promo.categoryLabel].some((value) => value.toLowerCase().includes(term));
      const current = promo.publicationStatus !== "draft" && !isExpired(promo, todayDate) && promo.isActive !== false;
      const matchesStatus = status === "all" || (status === "draft" ? promo.publicationStatus === "draft" : promo.publicationStatus !== "draft" && (status === "active" ? current : status === "expired" ? isExpired(promo, todayDate) : promo.isActive === false && !isExpired(promo, todayDate)));
      return matchesText && matchesStatus;
    });
  }, [promos, query, status, todayDate]);

  function openNew() {
    setEditingId(null);
    setForm({ ...blank, publishedAt: new Date().toISOString() });
    setNotice("");
    setFormOpen(true);
  }

  function closeForm() {
    setFormOpen(false);
    setEditingId(null);
    setForm(blank);
  }

  function edit(promo: PromoCard) {
    const { id, ...values } = promo;
    setEditingId(id);
    setForm({ ...values, recommendedFor: values.recommendedFor ?? [], inclusions: values.inclusions ?? [], terms: values.terms ?? [] });
    setNotice("");
    setFormOpen(true);
  }

  async function persistPromo(promo: PromoCard): Promise<PromoCard> {
    const response = await fetch("/api/admin/promotions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ promo }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Unable to save promotion.");
    return result.promo as PromoCard;
  }

  async function save(values: PromoForm, intent: PromotionSaveIntent) {
    setSaving(true);
    try {
      const saved = await persistPromo({ ...values, id: editingId ?? `promo-${Date.now()}`, publicationStatus: intent, isActive: intent === "published", publishedAt: intent === "published" && (!editingId || form.publicationStatus === "draft") ? new Date().toISOString() : values.publishedAt });
      setPromos((current) => editingId
        ? current.map((item) => item.id === editingId ? saved : item)
        : [...current, saved]);
      closeForm();
      setNotice(intent === "draft" ? "Draft saved. This promotion is not visible to clients." : "Promotion published. Reload the public page to see the change.");
      router.refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to save promotion.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(promo: PromoCard) {
    setSaving(true);
    try {
      const saved = await persistPromo({ ...promo, isActive: promo.isActive === false });
      setPromos((current) => current.map((item) => item.id === promo.id ? saved : item));
      setNotice(`${promo.title} saved as ${saved.isActive === false ? "inactive" : "active"} in Supabase.`);
      router.refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to update promotion.");
    } finally {
      setSaving(false);
    }
  }

  async function saveCampaign(next: PromoCampaignSettings) {
    setSaving(true);
    try {
      const response = await fetch("/api/admin/promotion-campaign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campaign: next }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to save the campaign.");
      setCampaign(result.campaign as PromoCampaignSettings);
      setNotice("Campaign saved to Supabase. Reload the public Promotions page to see the change.");
      router.refresh();
      return true;
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to save the campaign.");
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setSaving(true);
    try {
      const response = await fetch("/api/admin/promotions", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: pendingDelete.id }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to remove promotion.");
      setPromos((current) => current.filter((item) => item.id !== pendingDelete.id));
      setPendingDelete(null);
      setNotice("Promotion removed from the public website and Supabase list.");
      router.refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to remove promotion.");
    } finally {
      setSaving(false);
    }
  }

  const activeCount = promos.filter((promo) => promo.publicationStatus !== "draft" && !isExpired(promo, todayDate) && promo.isActive !== false).length;
  const inactiveCount = promos.filter((promo) => promo.publicationStatus !== "draft" && promo.isActive === false && !isExpired(promo, todayDate)).length;
  const expiredCount = promos.filter((promo) => promo.publicationStatus !== "draft" && isExpired(promo, todayDate)).length;

  const promotionForm = formOpen ? <PromotionEditor key={editingId ?? "new"} initial={form} editing={Boolean(editingId)} saving={saving} onSave={save} onCancel={closeForm} /> : null;

  return (
    <>
      <style jsx>{`
        @keyframes promoFormReveal { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
        .promo-form-reveal { animation: promoFormReveal 220ms ease-out both; }
        @media (prefers-reduced-motion: reduce) { .promo-form-reveal { animation: none; } }
      `}</style>
    <main className="min-h-screen bg-[#FFFCF3] text-[#4C5534]">
      <header className="border-b border-[#80755F]/15 bg-[#F1EBDD] px-6 py-7 md:px-10">
        <div className="mx-auto flex max-w-[1280px] flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <p className="font-montserrat text-[9px] font-semibold uppercase tracking-[0.18em] text-[#80755F]">Website management</p>
            <h1 className="mt-2 font-seasons text-[clamp(2.2rem,4vw,3.2rem)] leading-none text-[#4C5534]">Promotions</h1>
          </div>

        </div>
      </header>
      <PromoCampaignHero campaign={campaign} editable onSave={saveCampaign} saving={saving} />
      <section className="mx-auto max-w-[1280px] px-6 py-7 md:px-10">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <article className="rounded-[18px] border border-[#80755F]/15 bg-[#F7F2E8] px-5 py-4">
            <p className="font-seasons text-3xl text-[#4C5534]">{promos.length}</p><p className="mt-1 font-montserrat text-[9px] font-semibold uppercase tracking-wide text-[#80755F]">Total offers</p>
          </article>
          <article className="rounded-[18px] border border-[#80755F]/15 bg-[#F7F2E8] px-5 py-4">
            <p className="font-seasons text-3xl text-[#4C5534]">{activeCount}</p><p className="mt-1 font-montserrat text-[9px] font-semibold uppercase tracking-wide text-[#80755F]">Active offers</p>
          </article>
          <article className="rounded-[18px] border border-[#80755F]/15 bg-[#F7F2E8] px-5 py-4">
            <p className="font-seasons text-3xl text-[#4C5534]">{inactiveCount}</p><p className="mt-1 font-montserrat text-[9px] font-semibold uppercase tracking-wide text-[#80755F]">Inactive offers</p>
          </article>
          <article className="rounded-[18px] border border-[#80755F]/15 bg-[#F7F2E8] px-5 py-4">
            <p className="font-seasons text-3xl text-[#4C5534]">{expiredCount}</p><p className="mt-1 font-montserrat text-[9px] font-semibold uppercase tracking-wide text-[#80755F]">Expired offers</p>
          </article>
        </div>

        <div className="mt-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex flex-1 flex-col gap-2 sm:flex-row">
            <label className="flex min-h-10 max-w-md flex-1 items-center gap-2 rounded-full border border-[#80755F]/20 bg-[#F7F2E8] px-4">
              <Icon><circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" /></Icon>
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search promotions..." className="min-w-0 flex-1 bg-transparent font-montserrat text-[10px] outline-none" />
            </label>
            <AdminDropdown value={status} onChange={(event) => setStatus(event.target.value as typeof status)} className="min-h-10 rounded-full border border-[#80755F]/20 bg-[#F7F2E8] px-4 font-montserrat text-[10px] text-[#4C5534]">
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="draft">Drafts ({promos.filter((promo) => promo.publicationStatus === "draft").length})</option>
              <option value="expired">Expired</option>
            </AdminDropdown>
          </div>
          <button type="button" onClick={openNew} className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-full bg-[#4C5534] px-6 font-montserrat text-[9px] font-semibold uppercase tracking-[0.08em] text-white transition-colors hover:bg-[#35452F] sm:self-auto"><Icon><path d="M12 5v14M5 12h14" /></Icon> Add promotion</button>
        </div>

        {formOpen && !editingId && promotionForm && <div className="mt-5">{promotionForm}</div>}

        <div className="mt-5 rounded-[20px] border border-[#80755F]/15 bg-[#F2EBDD]">
          {visible.length ? visible.map((promo) => {
            const expired = isExpired(promo, todayDate);
            const draft = promo.publicationStatus === "draft";
            const active = !draft && !expired && promo.isActive !== false;
            const price = promo.promoPriceLabel || (typeof promo.promoPrice === "number" ? new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 0 }).format(promo.promoPrice) : "Price upon inquiry");
            return (
              <div key={promo.id} className="border-b border-[#80755F]/15 last:border-b-0">
              <article className="grid gap-4 bg-[#F8F4EB] p-4 sm:grid-cols-[92px_minmax(0,1fr)_auto] sm:items-center sm:p-5">
                <div className="relative h-[104px] w-[92px] overflow-hidden rounded-xl bg-[#F5F1E7]">
                  {promo.image && <Image src={promo.image} alt={promo.title} fill sizes="92px" className="object-cover" unoptimized={!promo.image.startsWith("/")} />}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-2.5 py-1 font-montserrat text-[8px] font-bold uppercase tracking-wide ${expired ? "bg-[#F1EEE6] text-[#80755F]" : active ? "bg-[#E8EEE3] text-[#4F6442]" : "bg-[#F5EDE7] text-[#8A6653]"}`}>{draft ? "Draft" : expired ? "Expired" : active ? "Active" : "Inactive"}</span>
                    <span className="font-montserrat text-[8px] font-semibold uppercase tracking-wide text-[#80755F]">{promo.categoryLabel}</span>
                    {promo.badge && <span className="rounded-full bg-[#F5F1E7] px-2.5 py-1 font-montserrat text-[8px] font-semibold text-[#80755F]">{promo.badge}</span>}
                  </div>
                  <h2 className="mt-2 font-seasons text-xl leading-tight text-[#4C5534]">{promo.title}</h2>
                  {promo.subtitle && <p className="mt-1 line-clamp-1 font-montserrat text-[10px] text-[#80755F]">{promo.subtitle}</p>}
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-montserrat text-xs font-semibold text-[#4C5534]">{price}</span>
                    {promo.regularPriceLabel && <span className="font-montserrat text-[10px] text-[#80755F] line-through">{promo.regularPriceLabel}</span>}
                    {promo.validUntil && <span className="font-montserrat text-[9px] text-[#80755F]">Until {new Date(promo.validUntil + "T12:00:00").toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" })}</span>}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                  <button type="button" onClick={() => edit(promo)} className="min-h-9 rounded-full border border-[#4C5534]/20 px-4 font-montserrat text-[8px] font-bold uppercase text-[#4C5534] hover:bg-[#F5F1E7]">Edit details</button>
                  <button type="button" onClick={() => toggleActive(promo)} disabled={draft || expired || saving} className="min-h-9 rounded-full border border-[#4C5534]/20 px-4 font-montserrat text-[8px] font-bold uppercase text-[#4C5534] hover:bg-[#F5F1E7] disabled:cursor-not-allowed disabled:opacity-40">{draft ? "Draft" : promo.isActive === false ? "Activate" : "Deactivate"}</button>
                  <button type="button" onClick={() => setPendingDelete(promo)} disabled={saving} className="min-h-9 rounded-full border border-[#8A5148]/20 px-4 font-montserrat text-[8px] font-bold uppercase text-[#8A5148] hover:bg-[#FBF0ED] disabled:opacity-40">Remove</button>
                </div>
              </article>
              {editingId === promo.id && promotionForm && <div className="bg-[#F2EBDD] p-4 sm:p-5">{promotionForm}</div>}
              </div>
            );
          }) : <p className="px-6 py-14 text-center font-montserrat text-xs text-[#80755F]">No promotions found for this search or status.</p>}
        </div>

      </section>
      <PromotionPackagesEditor initialMenu={initialPackages} />
      {pendingDelete && <div className="fixed inset-0 z-[70] flex items-center justify-center bg-[#172119]/55 px-5 py-8 backdrop-blur-sm" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setPendingDelete(null); }}><section role="alertdialog" aria-modal="true" aria-labelledby="delete-promo-title" className="w-full max-w-[440px] rounded-[24px] border border-[#4C5534]/10 bg-[#FFFCF3] p-6 shadow-2xl"><p className="font-montserrat text-[9px] font-semibold uppercase tracking-[0.18em] text-[#8A5148]">Remove promotion</p><h2 id="delete-promo-title" className="font-seasons mt-2 text-2xl">Are you sure?</h2><p className="mt-3 font-montserrat text-xs leading-6 text-[#80755F]">Remove <strong>{pendingDelete.title}</strong> from the promotions list?</p><div className="mt-7 flex justify-end gap-2"><button type="button" onClick={() => setPendingDelete(null)} className="min-h-11 rounded-full border border-[#4C5534]/20 px-5 font-montserrat text-[9px] font-semibold uppercase">Cancel</button><button type="button" onClick={confirmDelete} className="min-h-11 rounded-full bg-[#8A5148] px-5 font-montserrat text-[9px] font-semibold uppercase text-white">Remove</button></div></section></div>}
      {notice && <div role="status" className="fixed bottom-5 right-5 z-[60] max-w-sm rounded-2xl border border-[#80755F]/15 bg-[#F7F2E8] px-5 py-4 font-montserrat text-[10px] leading-5 text-[#4F6442] shadow-xl">{notice}</div>}
    </main>
    </>
  );
}
