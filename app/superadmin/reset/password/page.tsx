"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export default function SetNewPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password !== confirm) { setMessage("Passwords do not match."); return; }
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/superadmin/reset", {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "Could not reset password.");
      router.replace("/superadmin/login");
      router.refresh();
    } catch (cause) { setMessage(cause instanceof Error ? cause.message : "Could not reset password."); }
    finally { setBusy(false); setPassword(""); setConfirm(""); }
  }

  return <main className="grid min-h-dvh place-items-center bg-[#f4f1ea] px-5 py-12 text-[#304534]">
    <section className="w-full max-w-md rounded-[28px] border border-[#334b39]/10 bg-white/85 p-7 shadow-sm sm:p-9">
      <h1 className="font-seasons text-4xl">Choose a new password</h1>
      <p className="mt-3 font-montserrat text-xs leading-5">Use at least 16 characters with upper and lower case, a number, and a symbol.</p>
      <form onSubmit={save} className="mt-6 space-y-4">
        <label className="block font-montserrat text-xs font-semibold">New password<input type="password" autoComplete="new-password" required value={password} onChange={(event) => setPassword(event.target.value)} className="mt-2 min-h-12 w-full rounded-xl border border-[#334b39]/20 px-4" /></label>
        <label className="block font-montserrat text-xs font-semibold">Confirm password<input type="password" autoComplete="new-password" required value={confirm} onChange={(event) => setConfirm(event.target.value)} className="mt-2 min-h-12 w-full rounded-xl border border-[#334b39]/20 px-4" /></label>
        {message && <p role="alert" className="font-montserrat text-xs text-[#8d4a40]">{message}</p>}
        <button type="submit" disabled={busy} className="min-h-12 w-full rounded-full bg-[#344b38] px-6 font-montserrat text-xs font-semibold text-white disabled:opacity-50">{busy ? "Saving…" : "Save new password"}</button>
      </form>
    </section>
  </main>;
}
