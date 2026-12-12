"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import AuthFrame from "@/components/admin/AuthFrame";

export default function StaffNewPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password !== confirm) { setError("Passwords do not match."); return; }
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/staff/reset", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password }) });
      const result = await response.json() as { error?: string; role?: string };
      if (!response.ok) throw new Error(result.error || "Could not set password.");
      router.replace(result.role === "marketing" ? "/marketing/login" : "/admin/login"); router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not set password."); }
    finally { setBusy(false); setPassword(""); setConfirm(""); }
  }
  return <AuthFrame title="Choose a password"><p className="font-montserrat text-xs leading-6 text-[#667068]">Use at least 16 characters with upper and lower case, a number, and a symbol.</p><form onSubmit={save} className="mt-5 space-y-4"><label className="block font-montserrat text-xs font-semibold">New password<input type="password" autoComplete="new-password" required value={password} onChange={(event) => setPassword(event.target.value)} className="mt-2 min-h-12 w-full rounded-xl border border-[#334b39]/20 px-4" /></label><label className="block font-montserrat text-xs font-semibold">Confirm password<input type="password" autoComplete="new-password" required value={confirm} onChange={(event) => setConfirm(event.target.value)} className="mt-2 min-h-12 w-full rounded-xl border border-[#334b39]/20 px-4" /></label>{error && <p role="alert" className="font-montserrat text-xs text-[#8d4a40]">{error}</p>}<button type="submit" disabled={busy} className="min-h-12 w-full rounded-full bg-[#344b38] px-6 font-montserrat text-xs font-semibold text-white disabled:opacity-50">{busy ? "Saving…" : "Save password"}</button></form></AuthFrame>;
}
