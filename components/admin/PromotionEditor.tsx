"use client";

import Image from "next/image";
import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { PromoCardItem, PromoModal } from "@/app/promos/PromosList";
import { editablePromotionPriceLabel, formatPromotionMoney, inferPromotionPriceMode, promotionEditorValues, preparePromotionForm, promotionCategories, promotionFormDefaults, promotionPriceSummary, type PromotionPriceMode } from "@/lib/promotion-form";
import type { PromoCard } from "@/types/promo";

type Values = Omit<PromoCard, "id">;
export type PromotionSaveIntent = "draft" | "published";
const input = "min-h-11 w-full rounded-xl border border-[#80755F]/25 bg-[#FFFCF3] px-3 py-2.5 font-montserrat text-xs text-[#4C5534] outline-none focus:border-[#4C5534] focus:ring-2 focus:ring-[#4C5534]/15 disabled:opacity-60";
const secondary = "min-h-11 rounded-full border border-[#4C5534]/30 px-5 font-montserrat text-[11px] font-semibold text-[#4C5534] hover:bg-[#E8EEE3] disabled:opacity-50";
const priceModes: { value: PromotionPriceMode; label: string }[] = [
  { value: "fixed", label: "Fixed price" }, { value: "starting", label: "Starting price" },
  { value: "range", label: "Price range" }, { value: "inquiry", label: "Price upon inquiry" },
];

function Field({ label, children, wide = false }: { label: string; children: ReactNode; wide?: boolean }) {
  return <label className={`block min-w-0 ${wide ? "sm:col-span-2" : ""}`}><span className="mb-2 block font-montserrat text-[10px] font-semibold text-[#80755F]">{label}</span>{children}</label>;
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return <section className="rounded-2xl border border-[#80755F]/20 bg-[#F7F1E6] p-4 sm:p-6"><h3 className="mb-5 font-seasons text-2xl">{title}</h3>{children}</section>;
}

export default function PromotionEditor({ initial, editing, saving, onSave, onCancel }: {
  initial: Values; editing: boolean; saving: boolean;
  onSave: (values: Values, intent: PromotionSaveIntent) => Promise<void>; onCancel: () => void;
}) {
  const [form, setForm] = useState<Values>(() => promotionEditorValues(initial));
  const [tab, setTab] = useState<"card" | "details">("card");
  const [error, setError] = useState("");
  const [readingImage, setReadingImage] = useState(false);
  const imageRead = useRef(0);
  const nextRow = useRef(initial.inclusions.length || 1);
  const [rows, setRows] = useState(() => (initial.inclusions.length ? initial.inclusions : [""]).map((value, id) => ({ id, value })));
  const id = useId();
  const mode = inferPromotionPriceMode(form);
  const values = { ...form, inclusions: rows.map((row) => row.value) };
  const prepared = preparePromotionForm(values);
  const preview: PromoCard = { ...prepared, id: "promotion-preview", title: prepared.title || "Your promotion title" };
  const defaults = promotionFormDefaults(values);
  const calculated = promotionPriceSummary(values);
  const busy = saving || readingImage;

  function update<K extends keyof Values>(key: K, value: Values[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function changePrice(key: "promoPrice" | "regularPrice", value: string) {
    setForm((current) => {
      const automatic = promotionFormDefaults(current);
      return { ...current, [key]: value === "" ? undefined : Number(value),
        promoPriceLabel: editablePromotionPriceLabel(current),
        savings: current.savings === automatic.savings ? "" : current.savings,
        discountLabel: current.discountLabel === automatic.discountLabel ? "" : current.discountLabel,
      };
    });
  }

  async function selectImage(file?: File) {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024 || !file.size) {
      setError("Choose a JPG, PNG, or WebP image under 5 MB."); return;
    }
    const sequence = ++imageRead.current;
    setReadingImage(true); setError("");
    const reader = new FileReader();
    reader.onload = () => {
      if (sequence !== imageRead.current) return;
      update("image", String(reader.result)); setReadingImage(false);
    };
    reader.onerror = () => { if (sequence === imageRead.current) { setError("Unable to read this image. Please choose another file."); setReadingImage(false); } };
    reader.readAsDataURL(file);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    const intent: PromotionSaveIntent = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "draft" ? "draft" : "published";
    if (!form.title.trim()) { setError("Enter a promotion title before saving."); return; }
    if (intent === "published") {
      if (!form.image || !form.validUntil || !prepared.inclusions.length) { setError("Add an image, expiry date, and at least one inclusion before publishing."); return; }
      if (mode !== "inquiry" && (typeof form.promoPrice !== "number" || form.promoPrice < 0)) { setError("Enter a valid promotional price."); return; }
      if (mode === "range" && (typeof form.pricing?.maxPrice !== "number" || form.pricing.maxPrice < (form.promoPrice ?? 0))) { setError("The maximum price must be at least the minimum price."); return; }
    }
    await onSave(prepared, intent);
  }

  function priceMode(value: PromotionPriceMode) {
    setForm((current) => ({ ...current, pricing: { mode: value }, promoPriceLabel: "", savings: "", discountLabel: "", ...(value === "range" || value === "inquiry" ? { regularPrice: undefined, regularPriceLabel: "" } : {}) }));
  }

  const optionalText = (label: string, key: "categoryLabel" | "badge" | "subtitle" | "promoPriceLabel" | "regularPriceLabel" | "discountLabel" | "savings" | "validity" | "sessions" | "bonusText", placeholder?: string) =>
    <Field label={label} key={key}><input className={input} value={form[key] ?? ""} placeholder={placeholder} onChange={(event) => update(key, event.target.value)} /></Field>;

  return <section aria-label={editing ? "Edit promotion" : "Add promotion"} className="rounded-[24px] border border-[#80755F]/20 bg-[#FFFCF3] p-4 text-[#4C5534] sm:p-6">
    <header className="mb-6 flex flex-wrap items-start justify-between gap-3 border-b border-[#80755F]/15 pb-5">
      <div><p className="font-montserrat text-[9px] font-semibold uppercase tracking-[0.18em] text-[#80755F]">Marketing studio · {editing ? "Edit promotion" : "New promotion"}</p><h2 className="mt-2 font-seasons text-3xl">{editing ? "Refine your promotion" : "Create a promotion"}</h2><p className="mt-2 font-montserrat text-xs leading-5 text-[#80755F]">Shape your offer and see how it will appear. Fields marked * are required to publish.</p></div>
      <span className="rounded-full bg-[#E8EEE3] px-3 py-1.5 font-montserrat text-[10px]">{initial.publicationStatus === "draft" ? "Draft" : editing ? "Existing promotion" : "Not published"}</span>
    </header>
    <div className="grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(300px,0.85fr)]">
      <form onSubmit={submit} className="min-w-0 space-y-5">
        <fieldset disabled={busy} className="min-w-0 space-y-5">
          <Group title="Promotion details"><div className="grid gap-4 sm:grid-cols-2">
            <Field label="Promotion title *" wide><input required maxLength={180} value={form.title} className={input} placeholder="e.g. Your seasonal glow" onChange={(event) => update("title", event.target.value)} /></Field>
            <Field label="Category *"><select className={input} value={form.category} onChange={(event) => {
              const category = event.target.value as Values["category"];
              setForm((current) => ({ ...current, category, categoryLabel: current.categoryLabel === promotionFormDefaults(current).categoryLabel ? "" : current.categoryLabel }));
            }}>{promotionCategories.map((category) => <option key={category.value} value={category.value}>{category.label}</option>)}</select></Field>
            <Field label="Valid until *"><input type="date" required className={input} value={form.validUntil ?? ""} onChange={(event) => {
              const validUntil = event.target.value;
              setForm((current) => ({ ...current, validUntil, validity: current.validity === promotionFormDefaults(current).validity ? "" : current.validity }));
            }} /></Field>
            <Field label="Description" wide><textarea className={input} rows={3} value={form.description} placeholder="Tell clients what makes this offer special." onChange={(event) => update("description", event.target.value)} /></Field>
          </div></Group>
          <Group title="Pricing"><div className="space-y-4">
            <Field label="Price type"><select value={mode} className={input} onChange={(event) => priceMode(event.target.value as PromotionPriceMode)}>{priceModes.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></Field>
            {mode === "inquiry" ? <p className="font-montserrat text-xs leading-6 text-[#80755F]">Clients will see “Price upon inquiry.” No amount or discount will be displayed.</p> : <div className="grid gap-4 sm:grid-cols-2">
              <Field label={mode === "range" ? "Minimum price (₱) *" : mode === "starting" ? "Starting price (₱) *" : "Promotional price (₱) *"}><input required type="number" min="0" step="0.01" className={input} value={form.promoPrice ?? ""} onChange={(event) => changePrice("promoPrice", event.target.value)} /></Field>
              {mode === "range" ? <Field label="Maximum price (₱) *"><input required type="number" min={form.promoPrice ?? 0} step="0.01" className={input} value={form.pricing?.maxPrice ?? ""} onChange={(event) => setForm((current) => ({ ...current, promoPriceLabel: editablePromotionPriceLabel(current), pricing: { mode, maxPrice: event.target.value === "" ? undefined : Number(event.target.value) } }))} /></Field> : <Field label="Regular price (₱), optional"><input type="number" min="0" step="0.01" className={input} value={form.regularPrice ?? ""} onChange={(event) => changePrice("regularPrice", event.target.value)} /></Field>}
            </div>}
            <div role="status" className="rounded-xl bg-[#E8EEE3] px-4 py-3 font-montserrat text-xs leading-6">{calculated.savings > 0 ? <><strong>{calculated.discount}% off</strong><span className="mx-2">·</span>Clients save {formatPromotionMoney(calculated.savings)}</> : mode === "fixed" ? "Add a higher regular price to calculate the discount and savings." : "Exact discounts and savings are calculated for fixed prices only."}</div>
          </div></Group>
          <Group title="Offer inclusions"><p className="mb-4 font-montserrat text-xs leading-5 text-[#80755F]">Add each treatment, session, or benefit separately. At least one is required to publish.</p><div className="space-y-3">{rows.map((row, index) => <div key={row.id} className="flex items-end gap-2 [&>label]:flex-1"><Field label={`Inclusion ${index + 1}${index === 0 ? " *" : ""}`}><input className={input} required={index === 0} value={row.value} placeholder="e.g. One premium facial session" onChange={(event) => setRows((current) => current.map((item) => item.id === row.id ? { ...item, value: event.target.value } : item))} /></Field><button type="button" className={`${secondary} shrink-0 px-3`} aria-label={`Remove inclusion ${index + 1}`} onClick={() => setRows((current) => current.length === 1 ? [{ ...row, value: "" }] : current.filter((item) => item.id !== row.id))}>×</button></div>)}</div><button type="button" className={`${secondary} mt-4`} onClick={() => setRows((current) => [...current, { id: nextRow.current++, value: "" }])}>+ Add inclusion</button></Group>
          <Group title="Promotion image *"><div className="rounded-xl border border-dashed border-[#80755F]/40 bg-[#FFFCF3] p-4">{form.image && <div className="relative mb-4 aspect-[4/3] max-w-[240px] overflow-hidden rounded-xl"><Image src={form.image} alt="Promotion image preview" fill unoptimized className="object-cover" /></div>}<Field label={form.image ? "Replace image" : "Upload image"}><input className="w-full min-w-0 font-montserrat text-xs file:mr-3 file:rounded-full file:border-0 file:bg-[#4C5534] file:px-4 file:py-3 file:text-xs file:text-white" type="file" required={!form.image} accept="image/jpeg,image/png,image/webp" onChange={(event) => void selectImage(event.target.files?.[0])} /></Field><p className="mt-3 font-montserrat text-[10px] leading-5 text-[#80755F]">JPG, PNG or WebP, under 5 MB. Portrait images work best on promotion cards.</p></div></Group>
          <details className="rounded-2xl border border-[#80755F]/20 bg-[#F7F1E6] p-4 sm:p-6"><summary className="cursor-pointer font-seasons text-xl">Display customization <span className="font-montserrat text-[10px] text-[#80755F]">(optional)</span></summary><p className="mb-4 mt-3 font-montserrat text-[10px] leading-5 text-[#80755F]">Leave labels blank to use automatic values. Custom price labels override the displayed amount. Comparable fixed prices always use calculated discounts and savings.</p><div className="grid gap-4 sm:grid-cols-2">
            {optionalText("Category label", "categoryLabel", defaults.categoryLabel)}{optionalText("Card badge", "badge", "e.g. Limited offer")}{optionalText("Subtitle", "subtitle")}
            {mode !== "inquiry" && <>{optionalText("Promotional price display label", "promoPriceLabel", prepared.promoPriceLabel)}{optionalText("Regular price display label", "regularPriceLabel")}{calculated.savings === 0 && <>{optionalText("Discount label", "discountLabel", defaults.discountLabel)}{optionalText("Savings text", "savings", defaults.savings)}</>}</>}
            {optionalText("Display validity text", "validity", defaults.validity)}{optionalText("Package / sessions", "sessions")}{optionalText("Bonus / free inclusions summary", "bonusText")}
            <Field label="Recommended for (one per line)" wide><textarea rows={2} className={input} value={(form.recommendedFor ?? []).join("\n")} onChange={(event) => update("recommendedFor", event.target.value.split("\n"))} /></Field>
            <Field label="Complimentary services (one per line: name | regular value)" wide><textarea rows={2} className={input} value={(form.complimentaryServices ?? []).map((item) => `${item.name}${item.regularValue ? ` | ${item.regularValue}` : ""}`).join("\n")} onChange={(event) => update("complimentaryServices", event.target.value.split("\n").map((line) => { const [name, ...value] = line.split("|"); return { name, regularValue: value.join("|").trim() || undefined }; }))} /></Field>
            <Field label="Terms and conditions (one per line)" wide><textarea rows={3} className={input} value={(form.terms ?? []).join("\n")} onChange={(event) => update("terms", event.target.value.split("\n"))} /></Field>
          </div></details>
        </fieldset>
        {error && <p role="alert" className="rounded-xl bg-[#F8EDE8] p-4 font-montserrat text-xs leading-5 text-[#8A5148]">{error}</p>}
        <div className="flex flex-wrap gap-3 border-t border-[#80755F]/20 pt-5"><button type="button" disabled={busy} onClick={onCancel} className={secondary}>Cancel</button><button type="submit" value="draft" formNoValidate disabled={busy} className={secondary}>{saving ? "Saving…" : "Save as Draft"}</button><button type="submit" value="published" disabled={busy} className="min-h-11 flex-1 rounded-full bg-[#4C5534] px-5 font-montserrat text-[11px] font-semibold text-white hover:bg-[#35452F] disabled:opacity-50">{readingImage ? "Reading image…" : saving ? "Saving…" : "Publish Promotion"}</button></div>
        <p className="font-montserrat text-[10px] leading-5 text-[#80755F]">Drafts are saved for your team. Saving an existing promotion as a draft removes it from the public page.</p>
      </form>
      <aside aria-label="Live promotion preview" className="min-w-0 rounded-2xl border border-[#80755F]/20 bg-[#F1EBDD] p-4 lg:sticky lg:top-24">
        <div className="mb-4 flex items-center justify-between gap-3"><h3 className="font-seasons text-2xl">Live preview</h3><span className="font-montserrat text-[9px] uppercase tracking-widest text-[#80755F]">Updates as you type</span></div>
        <div role="tablist" aria-label="Preview format" className="mb-4 grid grid-cols-2 gap-1 rounded-full bg-[#E5DFD2] p-1">{(["card", "details"] as const).map((value) => <button type="button" key={value} role="tab" id={`${id}-${value}`} aria-controls={`${id}-panel`} aria-selected={tab === value} tabIndex={tab === value ? 0 : -1} onKeyDown={(event) => { if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) { event.preventDefault(); const next = event.key === "Home" ? "card" : event.key === "End" ? "details" : tab === "card" ? "details" : "card"; setTab(next); document.getElementById(`${id}-${next}`)?.focus(); } }} onClick={() => setTab(value)} className={`min-h-10 rounded-full px-2 font-montserrat text-[11px] font-semibold ${tab === value ? "bg-[#4C5534] text-white" : "text-[#4C5534]"}`}>{value === "card" ? "Promotion Card" : "Full Details"}</button>)}</div>
        <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${tab}`} tabIndex={0} className="max-h-[75dvh] overflow-y-auto rounded-2xl lg:max-h-[calc(100dvh-16rem)]">{tab === "card" ? <PromoCardItem card={preview} index={0} onClick={() => setTab("details")} /> : <PromoModal card={preview} embedded onClose={() => setTab("card")} />}</div>
        <p className="mt-3 font-montserrat text-[10px] leading-5 text-[#80755F]">Preview only · booking is disabled.</p>
      </aside>
    </div>
  </section>;
}
