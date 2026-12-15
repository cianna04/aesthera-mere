"use client";

import AdminDropdown from "@/components/admin/AdminDropdown";

import { useEffect, useMemo, useState } from "react";
import { AdminLoadingRows } from "@/components/admin/AdminLoadingPlaceholders";

type AuditEvent = {
  id: string; occurred_at: string; actor_user_id: string; actor_role: string;
  actor_name: string | null; action: string; entity_kind: string; entity_id: string;
};

export default function AuditLogsWorkspace() {
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("all");

  async function load() {
    setState("loading");
    try {
      const response = await fetch("/api/admin/audit-logs", { cache: "no-store" });
      if (!response.ok) throw new Error("Audit history is unavailable.");
      const data = await response.json() as { events?: AuditEvent[] };
      if (!Array.isArray(data.events)) throw new Error("Invalid audit history.");
      setEvents(data.events);
      setState("ready");
    } catch { setEvents([]); setState("error"); }
  }

  useEffect(() => { queueMicrotask(() => { void load(); }); }, []);
  const visible = useMemo(() => events.filter((event) => {
    const term = query.trim().toLowerCase();
    return (role === "all" || event.actor_role === role) &&
      (!term || [event.action, event.entity_kind, event.entity_id, event.actor_role, event.actor_name ?? ""]
        .some((value) => value.toLowerCase().includes(term)));
  }), [events, query, role]);

  return <main className="px-5 pb-16 pt-7 text-[#304534] sm:px-8 lg:px-10 lg:pt-10"><div className="mx-auto max-w-[1200px]">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><p className="font-montserrat text-[10px] uppercase tracking-[0.2em] text-[#7a8079]">Administration</p><h1 className="font-seasons mt-3 text-[clamp(2.4rem,4vw,3.7rem)] leading-none">Audit Logs</h1></div></header>
    <section className="mt-8 overflow-hidden rounded-[24px] border border-[#334b39]/10 bg-white/80">
      <div className="flex flex-wrap gap-3 border-b border-[#334b39]/10 p-5"><input aria-label="Search audit history" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search action or record ID" className="min-h-11 min-w-[220px] flex-1 rounded-xl border border-[#334b39]/15 bg-[#faf9f5] px-4 font-montserrat text-xs" /><AdminDropdown aria-label="Filter staff role" value={role} onChange={(event) => setRole(event.target.value)} className="min-h-11 rounded-xl border border-[#334b39]/15 bg-[#faf9f5] px-4 font-montserrat text-xs"><option value="all">All roles</option><option value="superadmin">Super Admin</option><option value="admin">Admin</option><option value="marketing">Marketing</option></AdminDropdown></div>
      {state === "loading" && <AdminLoadingRows label="audit history" count={5} />}
      {state === "error" && <p role="alert" className="p-8 font-montserrat text-xs text-[#8A5148]">Audit history could not be loaded. Check the database setup and try again. <button type="button" onClick={() => void load()} className="ml-1 min-h-11 rounded px-2 font-semibold underline">Try again</button></p>}
      {state === "ready" && !visible.length && <p className="p-8 font-montserrat text-xs">No recorded activity matches this view.</p>}
      {state === "ready" && visible.length > 0 && <div className="divide-y divide-[#334b39]/10">{visible.map((event) => <article key={event.id} className="grid gap-2 px-5 py-4 font-montserrat text-xs sm:grid-cols-[170px_1fr_220px] sm:items-center"><time className="text-[#7a8079]" dateTime={event.occurred_at}>{new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" }).format(new Date(event.occurred_at))}</time><div><strong className="font-semibold text-[#304534]">{event.action}</strong><span className="mt-1 block text-[#667068]">{event.entity_kind} · {event.entity_id}</span></div><span className="break-all text-[#667068] sm:text-right"><strong className="font-semibold text-[#304534]">{event.actor_name || "Unknown staff"}</strong><small className="mt-1 block text-[9px]">{event.actor_role} · {event.actor_user_id}</small></span></article>)}</div>}
    </section>
  </div></main>;
}
