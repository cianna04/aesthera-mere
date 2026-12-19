"use client";

import AdminDropdown from "@/components/admin/AdminDropdown";
import AdminModalPortal from "@/components/admin/AdminModalPortal";
import AdminCloseButton from "@/components/admin/AdminCloseButton";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { AdminLoadingCards, AdminLoadingRows } from "@/components/admin/AdminLoadingPlaceholders";

type Role = "superadmin" | "admin" | "marketing";
type Staff = { id: string; name: string; email: string; role: Role; active: boolean; verified: boolean; localTest: boolean };
type Form = { name: string; email: string; role: "admin" | "marketing"; active: boolean };
const blank: Form = { name: "", email: "", role: "admin", active: true };
const input = "min-h-11 w-full rounded-xl border border-[#334b39]/15 bg-[#faf9f5] px-3.5 font-montserrat text-xs text-[#354239] outline-none focus:border-[#344b38]/40 focus:ring-2 focus:ring-[#344b38]/10";

export default function UsersWorkspace() {
  const [staff, setStaff] = useState<Staff[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All staff");
  const [editing, setEditing] = useState<Staff | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Form>(blank);
  const [notice, setNotice] = useState("");

  async function load() {
    setLoading(true);
    try {
      const response = await fetch("/api/superadmin/staff", { cache: "no-store" });
      const result = await response.json() as { staff?: Staff[]; error?: string };
      if (!response.ok || !Array.isArray(result.staff)) throw new Error(result.error || "Could not load staff accounts.");
      setStaff(result.staff);
    } catch (cause) { setNotice(cause instanceof Error ? cause.message : "Could not load staff accounts."); }
    finally { setLoading(false); }
  }
  useEffect(() => { queueMicrotask(() => { void load(); }); }, []);

  const visible = useMemo(() => staff.filter((person) =>
    (filter === "All staff" || (filter === "Active" ? person.active : !person.active)) &&
    (!query.trim() || `${person.name} ${person.email} ${person.role}`.toLowerCase().includes(query.trim().toLowerCase()))
  ), [staff, filter, query]);

  function beginAdd() { setEditing(null); setForm(blank); setNotice(""); setOpen(true); }
  function beginEdit(person: Staff) {
    if (person.role === "superadmin") return;
    setEditing(person); setForm({ name: person.name, email: person.email, role: person.role, active: person.active });
    setNotice(""); setOpen(true);
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setNotice("");
    try {
      const response = await fetch("/api/superadmin/staff", {
        method: editing ? "PATCH" : "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, ...(editing ? { id: editing.id } : {}) }),
      });
      const result = await response.json() as { error?: string; warning?: string };
      if (!response.ok) throw new Error(result.error || "Account could not be saved.");
      setOpen(false); setNotice(result.warning || (editing ? "Account updated." : "Account created."));
      await load();
    } catch (cause) { setNotice(cause instanceof Error ? cause.message : "Account could not be saved."); }
    finally { setBusy(false); }
  }
  async function changeStatus(person: Staff) {
    if (person.role === "superadmin") return;
    if (!window.confirm(`${person.active ? "Deactivate" : "Reactivate"} ${person.name || person.email}?`)) return;
    setBusy(true); setNotice("");
    try {
      const response = await fetch("/api/superadmin/staff", { method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: person.id, name: person.name, email: person.email, role: person.role, active: !person.active }) });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "Account status could not be changed.");
      setNotice(person.active ? "Account deactivated." : "Account reactivated."); await load();
    } catch (cause) { setNotice(cause instanceof Error ? cause.message : "Account status could not be changed."); }
    finally { setBusy(false); }
  }
  async function resetPassword(person: Staff) {
    if (person.role === "superadmin") return;
    if (!window.confirm(`Reset ${person.name || person.email}'s password?`)) return;
    setBusy(true); setNotice("");
    try {
      const response = await fetch("/api/superadmin/staff", { method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: person.id, action: "reset" }) });
      const result = await response.json() as { error?: string; localTest?: boolean };
      if (!response.ok) throw new Error(result.error || "Password reset failed.");
      setNotice(result.localTest ? "Local test password restored for this role." : "Password reset email sent to the verified account address.");
    } catch (cause) { setNotice(cause instanceof Error ? cause.message : "Password reset failed."); }
    finally { setBusy(false); }
  }

  return <main className="px-5 pb-16 pt-7 sm:px-8 lg:px-10 lg:pt-10"><div className="mx-auto max-w-[1460px]">
    <header className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end"><div><p className="font-montserrat text-[10px] font-semibold uppercase tracking-[0.2em] text-[#7a8079]">Administration</p><h1 className="font-seasons mt-3 text-[clamp(2.4rem,4vw,3.7rem)] leading-none text-[#2e4433]">Users &amp; roles</h1></div><button type="button" onClick={beginAdd} className="min-h-11 rounded-full bg-[#344c38] px-6 font-montserrat text-[10px] font-bold uppercase tracking-[0.1em] text-white">Add staff</button></header>
    <section aria-label="Staff summary" className="mt-8">{loading && !staff.length ? <AdminLoadingCards label="staff summary" /> : <div className="grid gap-3 sm:grid-cols-3">{[["Staff members", staff.length], ["Active accounts", staff.filter((person) => person.active).length], ["Inactive accounts", staff.filter((person) => !person.active).length]].map(([label, value]) => <div key={label} className="rounded-[22px] border border-[#334b39]/10 bg-white/75 p-5"><p className="font-seasons text-3xl text-[#2e4433]">{value}</p><p className="mt-2 font-montserrat text-[10px] font-semibold text-[#667068]">{label}</p></div>)}</div>}</section>
    <section className="mt-5 rounded-[24px] border border-[#334b39]/10 bg-white/80 shadow-[0_14px_38px_-30px_rgba(35,54,40,0.45)]"><div className="flex flex-col gap-4 border-b border-[#334b39]/10 p-5 sm:flex-row sm:items-center sm:justify-between"><h2 className="font-seasons text-2xl text-[#2e4433]">Staff directory</h2><div className="flex gap-2"><input aria-label="Search staff" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search staff" className={`${input} max-w-52`} /><AdminDropdown aria-label="Filter staff" value={filter} onChange={(event) => setFilter(event.target.value)} className={`${input} max-w-36`}><option>All staff</option><option>Active</option><option>Inactive</option></AdminDropdown></div></div>
      <div className="divide-y divide-[#334b39]/8">{visible.map((person) => <div key={person.id} className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between"><div className="flex min-w-0 items-center gap-3"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#e4ebe1] font-seasons text-lg text-[#405b45]">{(person.name || person.email).split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</span><div className="min-w-0"><p className="truncate font-montserrat text-xs font-semibold text-[#354239]">{person.name || "Unnamed account"}</p><p className="mt-1 truncate font-montserrat text-[10px] text-[#8b918b]">{person.email}</p><div className="mt-2 flex flex-wrap gap-1.5"><span className="rounded-full bg-[#e9eee7] px-2.5 py-1 font-montserrat text-[9px] font-semibold capitalize text-[#45614a]">{person.role === "superadmin" ? "Super Admin" : person.role}</span><span className={`rounded-full px-2.5 py-1 font-montserrat text-[9px] font-semibold ${person.active ? "bg-[#e3efe2] text-[#4d7453]" : "bg-[#eee9e4] text-[#7d7167]"}`}>{person.active ? "Active" : "Inactive"}</span>{!person.verified && <span className="rounded-full bg-[#f3eadd] px-2.5 py-1 font-montserrat text-[9px] text-[#886a45]">Email unverified</span>}</div></div></div>{person.role !== "superadmin" && <details className="group relative z-10 self-end font-montserrat text-xs open:z-30 sm:self-center"><summary onClick={(event) => { if (busy) event.preventDefault(); }} aria-label={`Actions for ${person.name || person.email}`} className="flex min-h-11 min-w-32 cursor-pointer list-none items-center justify-center gap-2 rounded-full border border-[#344b38]/20 bg-[#fffefa] px-4 font-semibold text-[#344b38] hover:bg-[#f3f5ef] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#526b56] group-open:rounded-b-none group-open:rounded-t-xl [&::-webkit-details-marker]:hidden">Actions <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" className="size-4 transition-transform group-open:rotate-180"><path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg></summary><div className="absolute right-0 top-full -mt-px min-w-44 rounded-b-xl border border-t-0 border-[#344b38]/20 bg-[#fffefa] p-1 shadow-lg"><button type="button" disabled={busy} onClick={(event) => { event.currentTarget.closest("details")?.removeAttribute("open"); beginEdit(person); }} className="block min-h-11 w-full rounded-lg px-3 text-left font-semibold text-[#344b38] hover:bg-[#eef1e9] disabled:opacity-50">Edit</button><button type="button" disabled={busy} onClick={(event) => { event.currentTarget.closest("details")?.removeAttribute("open"); void resetPassword(person); }} className="block min-h-11 w-full rounded-lg px-3 text-left font-semibold text-[#344b38] hover:bg-[#eef1e9] disabled:opacity-50">Reset password</button><button type="button" disabled={busy} onClick={(event) => { event.currentTarget.closest("details")?.removeAttribute("open"); void changeStatus(person); }} className="block min-h-11 w-full rounded-lg px-3 text-left font-semibold text-[#85463a] hover:bg-[#fcf3ef] disabled:opacity-50">{person.active ? "Deactivate" : "Reactivate"}</button></div></details>}</div>)}{!loading && !visible.length && <div className="p-12 text-center font-seasons text-2xl text-[#405745]">{staff.length ? "No matching staff" : "No accounts found"}</div>}{loading && !staff.length && <AdminLoadingRows label="staff accounts" count={3} />}</div>
    </section>
    {notice && !open && <p role="status" className="mt-4 rounded-xl bg-[#e8eee6] px-4 py-3 font-montserrat text-xs text-[#405745]">{notice}</p>}
  </div>
  {open && <AdminModalPortal>
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-[#172119]/55 px-4 py-6 backdrop-blur-sm" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setOpen(false); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="staff-form-title" className="scrollbar-hidden relative max-h-[calc(100dvh-3rem)] w-full max-w-lg overflow-y-auto rounded-[28px] bg-[#fbfaf6] p-6 shadow-2xl sm:p-7">
        <div className="flex items-center justify-between gap-4"><h2 id="staff-form-title" className="font-seasons text-3xl text-[#334b38]">{editing ? "Edit staff" : "Add staff"}</h2><AdminCloseButton disabled={busy} onClick={() => setOpen(false)} label="Close staff form" /></div>
        {notice && <p role="alert" className="mt-4 rounded-xl bg-[#f7e9e5] px-4 py-3 font-montserrat text-xs text-[#8a5148]">{notice}</p>}
        <form onSubmit={save} className="mt-6 space-y-4"><label className="block font-montserrat text-[10px] font-semibold text-[#536057]">Full name<input required autoFocus maxLength={80} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className={`${input} mt-2`} /></label><label className="block font-montserrat text-[10px] font-semibold text-[#536057]">Email address<input required type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} className={`${input} mt-2`} /></label><label className="block font-montserrat text-[10px] font-semibold text-[#536057]">Role<AdminDropdown value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value as Form["role"] })} className={`${input} mt-2`}><option value="admin">Admin</option><option value="marketing">Marketing</option></AdminDropdown></label><div className="flex justify-end gap-2 border-t border-[#334b39]/10 pt-4"><button type="button" disabled={busy} onClick={() => setOpen(false)} className="min-h-11 rounded-full border border-[#334b39]/15 px-5 font-montserrat text-[9px] font-bold uppercase text-[#536057]">Cancel</button><button type="submit" disabled={busy} className="min-h-11 rounded-full bg-[#344c38] px-6 font-montserrat text-[9px] font-bold uppercase text-white disabled:opacity-50">{busy ? "Saving…" : "Save changes"}</button></div></form>
      </section>
    </div>
  </AdminModalPortal>}
  </main>;
}
