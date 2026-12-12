"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";

type Patient = { id: string; name: string };
type Target = { id: string; title?: string; name?: string; is_published: boolean; status?: string };
type Consent = { id: string; patient_id: string; target_kind: "result" | "testimonial"; target_id: string;
  signed_at: string; website_use: boolean; social_use: boolean; status: "pending" | "verified" | "revoked";
  created_at: string; verified_at: string | null; revoked_at: string | null };
type ReviewItem = { targetKind: "result" | "testimonial"; targetId: string; title: string; published: boolean; needsConsent: boolean };
type Data = { patients: Patient[]; results: Target[]; testimonials: Target[]; consents: Consent[]; review: ReviewItem[] };
const field = "min-h-11 w-full rounded-xl border border-[#4C5534]/20 bg-[#FFFCF3] px-3 font-montserrat text-xs outline-none focus:border-[#71835e]";
const label = "mb-1.5 block font-montserrat text-[10px] font-semibold text-[#80755f]";

export default function ConsentsWorkspace() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [kind, setKind] = useState<"result" | "testimonial">("result");
  const [patientId, setPatientId] = useState("");
  const [targetId, setTargetId] = useState("");
  const [signedAt, setSignedAt] = useState("");
  const [websiteUse, setWebsiteUse] = useState(false);
  const [socialUse, setSocialUse] = useState(false);
  const [document, setDocument] = useState<File | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/consents", { cache: "no-store" });
      const payload = await response.json() as Data & { error?: string };
      if (!response.ok) throw new Error(payload.error || "Consent records are unavailable.");
      setData(payload); setError("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Consent records are unavailable."); }
  }, []);
  useEffect(() => { queueMicrotask(() => { void load(); }); }, [load]);
  const targets = useMemo(() => kind === "result" ? data?.results ?? [] : data?.testimonials ?? [], [kind, data]);
  const patientNames = useMemo(() => new Map((data?.patients ?? []).map((person) => [person.id, person.name])), [data]);
  const targetNames = useMemo(() => new Map([...data?.results ?? [], ...data?.testimonials ?? []]
    .map((item) => [item.id, item.title || item.name || item.id])), [data]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setNotice("");
    try {
      if (!document) throw new Error("Attach the signed consent document.");
      const body = new FormData();
      body.set("patientId", patientId); body.set("targetKind", kind); body.set("targetId", targetId);
      body.set("signedAt", signedAt); body.set("websiteUse", String(websiteUse)); body.set("socialUse", String(socialUse));
      body.set("document", document);
      const response = await fetch("/api/admin/consents", { method: "POST", body });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "Unable to save consent.");
      setNotice("Signed document saved for review. Verify it before publishing.");
      setTargetId(""); setSignedAt(""); setWebsiteUse(false); setSocialUse(false); setDocument(null);
      const input = globalThis.document.getElementById("signed-consent-document") as HTMLInputElement | null;
      if (input) input.value = "";
      await load();
    } catch (cause) { setNotice(cause instanceof Error ? cause.message : "Unable to save consent."); }
    finally { setBusy(false); }
  }

  async function act(id: string, action: "verify" | "revoke") {
    setBusy(true); setNotice("");
    try {
      const response = await fetch("/api/admin/consents", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, action }) });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "Unable to update consent.");
      setNotice(action === "verify" ? "Consent verified. The matching content can now be published." : "Consent revoked. Published content was withdrawn.");
      await load();
    } catch (cause) { setNotice(cause instanceof Error ? cause.message : "Unable to update consent."); }
    finally { setBusy(false); }
  }

  return <main className="min-h-screen bg-[#FFFCF3] pb-16 text-[#4C5534]">
    <header className="border-b border-[#80755F]/15 bg-[#F1EBDD] px-6 py-7 md:px-10"><div className="mx-auto max-w-[1280px]"><p className="font-montserrat text-[9px] font-semibold uppercase tracking-[0.18em] text-[#80755f]">Clinic operations</p><h1 className="mt-2 font-seasons text-[clamp(2.2rem,4vw,3.2rem)]">Patient consent</h1></div></header>
    <div className="mx-auto grid max-w-[1280px] gap-6 px-6 pt-7 lg:grid-cols-[minmax(280px,380px)_1fr] md:px-10">
      <section className="h-fit rounded-[22px] border border-[#4C5534]/12 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="font-seasons text-2xl">Add signed permission</h2>
        <p className="mt-2 font-montserrat text-xs leading-5 text-[#6e786a]">Choose the patient and exact result or testimonial covered by the signed document.</p>
        <form onSubmit={submit} className="mt-5 grid gap-4">
          <label><span className={label}>Patient</span><select required className={field} value={patientId} onChange={(event) => setPatientId(event.target.value)}><option value="">Select patient</option>{data?.patients.map((person) => <option key={person.id} value={person.id}>{person.name} ({person.id})</option>)}</select></label>
          <label><span className={label}>Content type</span><select className={field} value={kind} onChange={(event) => { setKind(event.target.value as "result" | "testimonial"); setTargetId(""); }}><option value="result">Before and after result</option><option value="testimonial">Testimonial</option></select></label>
          <label><span className={label}>Specific content</span><select required className={field} value={targetId} onChange={(event) => setTargetId(event.target.value)}><option value="">Select content</option>{targets.map((item) => <option key={item.id} value={item.id}>{item.title || item.name || item.id} ({item.id})</option>)}</select></label>
          <label><span className={label}>Date signed</span><input required type="date" max={new Date().toISOString().slice(0, 10)} className={field} value={signedAt} onChange={(event) => setSignedAt(event.target.value)} /></label>
          <label><span className={label}>Signed PDF or image</span><input id="signed-consent-document" required type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(event) => setDocument(event.target.files?.[0] ?? null)} className="block w-full font-montserrat text-xs" /></label>
          <label className="flex gap-2 font-montserrat text-xs"><input required type="checkbox" checked={websiteUse} onChange={(event) => setWebsiteUse(event.target.checked)} /> Signed permission includes website use</label>
          <label className="flex gap-2 font-montserrat text-xs"><input type="checkbox" checked={socialUse} onChange={(event) => setSocialUse(event.target.checked)} /> Signed permission includes social media use</label>
          <button disabled={busy} type="submit" className="min-h-11 rounded-full bg-[#4C5534] px-5 font-montserrat text-xs font-semibold text-white disabled:opacity-50">Save for review</button>
        </form>
      </section>
      <section className="min-w-0 rounded-[22px] border border-[#4C5534]/12 bg-white p-5 shadow-sm sm:p-6">
        <div className="rounded-2xl border border-[#b89a6d]/25 bg-[#f7f0e2] p-4">
          <h2 className="font-seasons text-xl">Clinic review needed</h2>
          <p className="mt-1 font-montserrat text-[10px] leading-5 text-[#766b58]">These entries have no verified signed website permission. Existing published content remains visible for clinic review. New or changed comparisons and testimonial text require consent before publication.</p>
          <div className="mt-3 grid gap-2">{data?.review.length ? data.review.map((item) => <div key={`${item.targetKind}-${item.targetId}`} className="rounded-xl bg-white/75 px-3 py-2 font-montserrat text-[10px]"><strong>{item.title}</strong><span className="ml-2 text-[#80755f]">{item.targetKind} · {item.published ? "currently published — review" : "not published"}</span></div>) : <p className="font-montserrat text-[10px] text-[#80755f]">No entries awaiting review.</p>}</div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-seasons text-2xl">Consent records</h2><button type="button" onClick={() => void load()} className="rounded-full border border-[#4C5534]/20 px-4 py-2 font-montserrat text-xs">Refresh</button></div>
        {error && <p role="alert" className="mt-4 font-montserrat text-xs text-[#9b473c]">{error}</p>}
        {notice && <p role="status" className="mt-4 font-montserrat text-xs text-[#4C5534]">{notice}</p>}
        <div className="mt-5 grid gap-3">{data?.consents.length ? data.consents.map((item) => <article key={item.id} className="rounded-2xl border border-[#4C5534]/12 bg-[#F8F4EB] p-4">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-seasons text-lg">{targetNames.get(item.target_id) || item.target_id}</h3><p className="font-montserrat text-[10px] text-[#6e786a]">{patientNames.get(item.patient_id) || item.patient_id} · {item.target_kind} · signed {item.signed_at}</p></div><span className="rounded-full bg-white px-3 py-1 font-montserrat text-[10px] font-semibold uppercase">{item.status}</span></div>
          <p className="mt-2 font-montserrat text-[10px] text-[#6e786a]">Website: {item.website_use ? "yes" : "no"} · Social media: {item.social_use ? "yes" : "no"}</p>
          <div className="mt-4 flex flex-wrap gap-2"><a href={`/api/admin/consents?document=${encodeURIComponent(item.id)}`} className="rounded-full border border-[#4C5534]/20 px-4 py-2 font-montserrat text-[10px]">Download signed document</a>{item.status === "pending" && <button disabled={busy} onClick={() => void act(item.id, "verify")} className="rounded-full bg-[#4C5534] px-4 py-2 font-montserrat text-[10px] text-white disabled:opacity-50">Verify</button>}{item.status !== "revoked" && <button disabled={busy} onClick={() => void act(item.id, "revoke")} className="rounded-full border border-[#a04f46]/30 px-4 py-2 font-montserrat text-[10px] text-[#914b42] disabled:opacity-50">Revoke</button>}</div>
        </article>) : <p className="py-10 text-center font-montserrat text-xs text-[#80755f]">No signed consent records yet.</p>}</div>
      </section>
    </div>
  </main>;
}
