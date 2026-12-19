"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import AboutPageContent from "@/components/AboutPageContent";
import AdminModalPortal from "@/components/admin/AdminModalPortal";
import { aboutFields, aboutImageMaxBytes, parseAboutChanges, validAboutDestination } from "@/lib/about-content";
import type { ContentEntry } from "@/types/content";

const inputClass = "mt-2 min-h-11 w-full rounded-xl border border-[#80755F]/25 bg-[#FFFCF3] px-4 py-3 text-sm outline-none focus:border-[#4C5534] focus:ring-2 focus:ring-[#4C5534]/15";

function EditableText({ value, label, children, block, disabled, onChange }: {
  value: string; label: string; children?: ReactNode; block: boolean; disabled: boolean; onChange: (value: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const Tag = block ? "div" : "span";
  // Keep React from replacing the focused DOM selection as the draft updates.
  const [initial] = useState(() => children ?? value);
  useEffect(() => {
    if (ref.current && document.activeElement !== ref.current && ref.current.innerText !== value) {
      ref.current.innerText = value;
    }
  }, [value]);
  return <Tag ref={ref} role="textbox" aria-label={label} aria-multiline={block} aria-disabled={disabled}
    contentEditable={!disabled} suppressContentEditableWarning spellCheck
    data-about-editable="true" title={`Click to edit: ${label}`}
    onInput={(event) => onChange(event.currentTarget.innerText.replace(/\r\n/g, "\n"))}
    onPaste={(event) => {
      event.preventDefault();
      const text = event.clipboardData.getData("text/plain");
      const selection = window.getSelection();
      if (!selection?.rangeCount) return;
      const range = selection.getRangeAt(0);
      range.deleteContents();
      const node = document.createTextNode(text);
      range.insertNode(node); range.setStartAfter(node); range.collapse(true);
      selection.removeAllRanges(); selection.addRange(range);
      onChange(event.currentTarget.innerText);
    }}
    className={`${block ? "block [&>p+p]:mt-5" : "inline"} whitespace-pre-wrap rounded-sm outline-1 outline-offset-4 outline-transparent transition-[outline-color,background-color] hover:bg-[#B59A67]/10 hover:outline-[#B59A67]/70 focus:bg-[#B59A67]/10 focus:outline-2 focus:outline-[#B59A67]`}
  >{initial}</Tag>;
}

export default function AboutWorkspace({ initialEntries, phoneHref }: { initialEntries: ContentEntry[]; phoneHref: string }) {
  const [entries, setEntries] = useState(initialEntries);
  const [saved, setSaved] = useState(initialEntries);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [images, setImages] = useState<Record<string, { dataUrl: string; name: string }>>({});
  const [photoDraft, setPhotoDraft] = useState<{ id: string; title: string; dataUrl?: string; name?: string } | null>(null);
  const [readingImage, setReadingImage] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const changed = (entry: ContentEntry) => {
    const original = saved.find((item) => item.id === entry.id);
    return !!images[entry.id] || !original || entry.title !== original.title || entry.body !== original.body;
  };
  const dirty = entries.some(changed);
  const selected = entries.find((entry) => entry.id === selectedId);
  const field = selectedId ? aboutFields.get(selectedId) : undefined;
  const settingsIds = selectedId?.startsWith("about-home-") ? ["about-home-heading", "about-home-body"] : selectedId ? [selectedId] : [];
  const previewEntries = entries.map((entry) => images[entry.id] ? { ...entry, body: images[entry.id].dataUrl } : entry.id.startsWith("about-image-") &&
    !validAboutDestination(entry.body, true, process.env.NEXT_PUBLIC_SUPABASE_URL)
    ? { ...entry, body: saved.find((item) => item.id === entry.id)!.body } : entry);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  useEffect(() => {
    if (!selectedId) return;
    closeRef.current?.focus();
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !readingImage && !saving) { setSelectedId(null); setPhotoDraft(null); returnFocus.current?.focus(); }
      if (event.key === "Tab") {
        const modal = document.querySelector("[data-about-photo-dialog]");
        const controls = modal?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), [tabindex="0"]');
        if (!controls?.length) return;
        const first = controls[0], last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [selectedId, readingImage, saving]);

  function select(id: string) {
    returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setSelectedId(id); setError("");
    if (aboutFields.get(id)?.kind === "image") {
      setPhotoDraft({ id, title: entries.find((entry) => entry.id === id)!.title, ...images[id] });
    }
  }
  function close() { if (readingImage) return; setSelectedId(null); setPhotoDraft(null); returnFocus.current?.focus(); }
  function update(id: string, key: "title" | "body", value: string) {
    setEntries((current) => current.map((entry) => entry.id === id ? { ...entry, [key]: value } : entry));
    setNotice(""); setError("");
  }

  async function choosePhoto(file: File | undefined) {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || !file.size || file.size > aboutImageMaxBytes) {
      setError("Choose a JPG, PNG, or WebP image up to 1 MB."); return;
    }
    setReadingImage(true); setError("");
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error());
        reader.onerror = () => reject(new Error());
        reader.readAsDataURL(file);
      });
      const image = new window.Image(); image.src = dataUrl;
      await image.decode();
      setPhotoDraft((current) => current ? { ...current, dataUrl, name: file.name } : null);
    } catch { setError("This image could not be opened. Please choose another file."); }
    finally { setReadingImage(false); }
  }

  async function save() {
    const changes = entries.filter(changed);
    if (!changes.length || readingImage) return;
    const invalid = changes.find((entry) => !parseAboutChanges([entry], process.env.NEXT_PUBLIC_SUPABASE_URL));
    if (invalid) {
      const descriptor = aboutFields.get(invalid.id)!;
      if (descriptor.kind || invalid.id === "about-seo" || invalid.id.startsWith("about-home-")) select(invalid.id);
      else document.querySelector<HTMLElement>(`[aria-label="${descriptor.titleLabel && (!invalid.title.trim() || invalid.title.length > 180) ? descriptor.titleLabel : descriptor.bodyLabel} — ${descriptor.label}"]`)?.focus();
      setError(`Check ${descriptor.label}: text is required, titles must be under 181 characters, and image or button destinations must be valid.`);
      return;
    }
    setSaving(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/admin/about", {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ entries: changes, images: Object.fromEntries(Object.entries(images).map(([id, image]) => [id, image.dataUrl])) }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to save. Please try again.");
      const updates = result.content as ContentEntry[];
      const merge = (current: ContentEntry[]) => current.map((entry) => updates.find((item) => item.id === entry.id) ?? entry);
      setSaved(merge); setEntries(merge);
      setImages({});
      setNotice("Changes saved and published. Refresh the public page to see them.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to save. Your changes are still here."); }
    finally { setSaving(false); }
  }

  return (
    <main className="min-h-screen bg-[#F1EBDD] text-[#4C5534]">
      <header className="sticky top-0 z-40 border-b border-[#80755F]/20 bg-[#FFFCF3]/95 px-5 py-4 shadow-sm backdrop-blur sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-seasons text-3xl">Edit About Us</h1>
            <p className="mt-1 font-montserrat text-xs leading-6 text-[#687260]">Click any text below and type to edit. Click a photo or button to change its details.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 font-montserrat text-xs">
            <span role="status" className="mr-2 hidden text-[#80755F] sm:inline">{saving ? "Publishing…" : dirty ? "Unsaved changes" : "All changes saved"}</span>
            <button type="button" disabled={saving || readingImage || !dirty} onClick={() => { setEntries(saved); setImages({}); setError(""); setNotice(""); }} className="min-h-11 rounded-full border border-[#80755F]/25 px-4 disabled:opacity-40">Discard changes</button>
            <button type="button" disabled={saving || readingImage || !dirty} onClick={() => void save()} className="min-h-11 rounded-full bg-[#4C5534] px-5 font-semibold text-white disabled:opacity-40">{saving ? "Saving…" : "Save & publish"}</button>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 font-montserrat text-[11px]">
          <span className="hidden rounded-full bg-[#E8EEE3] px-3 py-1 font-semibold sm:inline">Public page layout · editable preview</span>
          <a href="/about" target="_blank" rel="noreferrer" className="min-h-8 content-center underline underline-offset-4">View published page ↗</a>
        </div>
        {error && !selected && <p role="alert" className="mt-3 font-montserrat text-xs leading-6 text-[#8A5148]">{error}</p>}
        {notice && <p role="status" className="mt-3 font-montserrat text-xs leading-6">{notice}</p>}
      </header>

      <div className="mx-auto max-w-[1440px] bg-[#FFFCF3] shadow-sm" aria-label="Editable About Us page">
        <AboutPageContent entries={previewEntries} phoneHref={phoneHref}
          renderText={(id, key, children) => {
            const descriptor = aboutFields.get(id)!;
            const entry = entries.find((item) => item.id === id)!;
            return <EditableText key={`${id}-${key}`} value={entry[key]} label={`${key === "title" ? descriptor.titleLabel : descriptor.bodyLabel} — ${descriptor.label}`} block={id === "about-story" && key === "body"} disabled={saving} onChange={(value) => update(id, key, value)}>{children}</EditableText>;
          }}
          onEditAsset={select} />
      </div>

      {selected && field && field.kind !== "image" && <aside role="dialog" aria-labelledby="about-detail-title" className="fixed inset-y-3 right-3 z-50 flex w-[calc(100%-1.5rem)] max-w-[390px] flex-col overflow-hidden rounded-[24px] border border-[#80755F]/25 bg-[#FFFCF3] shadow-2xl sm:inset-y-5 sm:right-5">
        <header className="flex items-start justify-between gap-3 border-b border-[#80755F]/20 p-5">
          <div><h2 id="about-detail-title" className="font-seasons text-2xl">{selectedId?.startsWith("about-home-") ? "Homepage About" : field.label}</h2><p className="mt-2 font-montserrat text-xs leading-5 text-[#687260]">Changes appear in the preview. Save & publish when ready.</p></div>
          <button ref={closeRef} type="button" onClick={close} aria-label="Close editing panel" className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-[#80755F]/20">✕</button>
        </header>
        {error && <p role="alert" className="px-5 pt-4 font-montserrat text-xs leading-6 text-[#8A5148]">{error}</p>}
        <fieldset disabled={saving} className="flex-1 space-y-6 overflow-y-auto p-5">
          {settingsIds.map((id) => {
            const entry = entries.find((item) => item.id === id)!;
            const descriptor = aboutFields.get(id)!;
            return <div key={id}>
              {descriptor.hint && <p className="mb-4 font-montserrat text-xs leading-6 text-[#687260]">{descriptor.hint}</p>}
              {id.startsWith("about-home-") && <p className="mb-4 font-montserrat text-xs leading-6 text-[#687260]">This content appears on the homepage only.</p>}
              {descriptor.titleLabel && <label className="block font-montserrat text-xs font-semibold">{descriptor.titleLabel}<input aria-label={descriptor.titleLabel} required maxLength={180} value={entry.title} onChange={(event) => update(id, "title", event.target.value)} className={inputClass} /></label>}
              {id === "about-verification" && <label className="mt-5 flex items-center gap-3 font-montserrat text-xs"><input type="checkbox" checked={entry.body === "clinic-phone"} onChange={(event) => update(id, "body", event.target.checked ? "clinic-phone" : "/contact")} />Call the current clinic phone number</label>}
              {!(id === "about-verification" && entry.body === "clinic-phone") && <label className="mt-5 block font-montserrat text-xs font-semibold">{descriptor.bodyLabel}<textarea aria-label={descriptor.bodyLabel} required rows={descriptor.kind ? 3 : 5} maxLength={10000} value={entry.body} onChange={(event) => update(id, "body", event.target.value)} className={`${inputClass} font-normal leading-6`} /></label>}
              {descriptor.kind === "link" && id !== "about-verification" && <p className="mt-3 font-montserrat text-xs leading-6 text-[#687260]">Use a page path such as /contact, an HTTPS URL, tel: or mailto: link.</p>}
            </div>;
          })}
        </fieldset>
        <footer className="border-t border-[#80755F]/20 p-5"><button type="button" onClick={close} className="min-h-11 w-full rounded-full bg-[#4C5534] px-5 font-montserrat text-xs font-semibold text-white">Done editing</button></footer>
      </aside>}
      {selected && field?.kind === "image" && photoDraft && <AdminModalPortal>
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-[#25291f]/55 p-4 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) close(); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="about-photo-title" data-about-photo-dialog className="max-h-[90dvh] w-full max-w-[560px] overflow-y-auto rounded-[24px] bg-[#FFFCF3] p-6 text-[#4C5534] shadow-2xl sm:p-8">
            <header className="flex items-start justify-between gap-4">
              <div><h2 id="about-photo-title" className="font-seasons text-3xl">Edit photo</h2><p className="mt-2 font-montserrat text-xs text-[#687260]">{field.label}</p></div>
              <button ref={closeRef} type="button" disabled={readingImage || saving} onClick={close} aria-label="Close photo editor" className="grid h-10 w-10 place-items-center rounded-full border border-[#80755F]/25">✕</button>
            </header>
            <p className="mt-4 font-montserrat text-xs leading-6 text-[#687260]">{field.hint}</p>
            <Image src={photoDraft.dataUrl ?? selected.body} alt={photoDraft.title} width={800} height={520} unoptimized={!!photoDraft.dataUrl} className="mt-4 max-h-[32dvh] w-full rounded-2xl bg-[#E6E1D5] object-contain" />
            <label className="mt-5 block font-montserrat text-xs font-semibold">Upload image
              <input type="file" accept="image/jpeg,image/png,image/webp" disabled={readingImage || saving} aria-label="Upload image" onChange={(event) => { void choosePhoto(event.target.files?.[0]); event.currentTarget.value = ""; }} className="mt-2 block w-full text-xs file:mr-3 file:min-h-11 file:rounded-full file:border-0 file:bg-[#4C5534] file:px-5 file:text-xs file:font-semibold file:text-white" />
            </label>
            {readingImage && <p role="status" className="mt-3 font-montserrat text-xs">Opening image…</p>}
            {photoDraft.name && <p className="mt-3 break-words font-montserrat text-xs text-[#687260]">Selected: {photoDraft.name}</p>}
            <label className="mt-5 block font-montserrat text-xs font-semibold">Image description (accessibility)<input aria-label="Image description (accessibility)" maxLength={180} disabled={saving || readingImage} value={photoDraft.title} onChange={(event) => setPhotoDraft({ ...photoDraft, title: event.target.value })} className={inputClass} /></label>
            {error && <p role="alert" className="mt-4 font-montserrat text-xs leading-6 text-[#8A5148]">{error}</p>}
            <footer className="mt-6 flex justify-end gap-3 border-t border-[#80755F]/20 pt-5">
              <button type="button" disabled={saving || readingImage} onClick={close} className="min-h-11 rounded-full border border-[#80755F]/25 px-5 font-montserrat text-xs">Cancel</button>
              <button type="button" disabled={saving || readingImage || !photoDraft.title.trim()} onClick={() => {
                if (photoDraft.dataUrl) setImages((current) => ({ ...current, [photoDraft.id]: { dataUrl: photoDraft.dataUrl!, name: photoDraft.name! } }));
                update(photoDraft.id, "title", photoDraft.title.trim()); close();
              }} className="min-h-11 rounded-full bg-[#4C5534] px-5 font-montserrat text-xs font-semibold text-white disabled:opacity-40">Apply photo</button>
            </footer>
          </section>
        </div>
      </AdminModalPortal>}
    </main>
  );
}
