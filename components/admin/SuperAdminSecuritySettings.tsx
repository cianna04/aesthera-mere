"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

const input = "mt-2 min-h-11 w-full rounded-xl border border-[#334b39]/15 bg-[#faf9f5] px-3.5 font-montserrat text-xs";

export default function SuperAdminSecuritySettings() {
  const router = useRouter();
  const [currentEmail, setCurrentEmail] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [emailPassword, setEmailPassword] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/superadmin/session", { cache: "no-store" }).then((response) => response.json())
      .then((result: { email?: string }) => { if (active) setCurrentEmail(result.email ?? null); })
      .catch(() => { if (active) setCurrentEmail(null); });
    return () => { active = false; };
  }, []);

  async function updateEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setNotice("");
    try {
      const response = await fetch("/api/superadmin/recovery-email", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password: emailPassword }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "Could not update recovery email.");
      setNotice("Check the verification email. The new address becomes active only after verification.");
      setEmail(""); setEmailPassword("");
    } catch (cause) { setNotice(cause instanceof Error ? cause.message : "Could not update recovery email."); }
    finally { setBusy(false); }
  }

  async function updatePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (newPassword !== confirm) { setNotice("New passwords do not match."); return; }
    setBusy(true); setNotice("");
    try {
      const response = await fetch("/api/superadmin/password", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "Could not change password.");
      router.replace("/superadmin/login"); router.refresh();
    } catch (cause) { setNotice(cause instanceof Error ? cause.message : "Could not change password."); }
    finally { setBusy(false); setCurrentPassword(""); setNewPassword(""); setConfirm(""); }
  }

  return <section className="max-w-[720px] space-y-5">
      <form onSubmit={updatePassword} className="space-y-4 rounded-[24px] border border-[#334b39]/10 bg-white/80 p-6 sm:p-8">
        <h3 className="font-seasons text-xl">Change password</h3>
        <p className="font-montserrat text-[10px] text-[#667068]">Use at least 16 characters with upper and lower case, a number, and a symbol.</p>
        <label className="block font-montserrat text-[10px] font-semibold">Current password<input type="password" autoComplete="current-password" required disabled={busy} value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} className={input} /></label>
        <label className="block font-montserrat text-[10px] font-semibold">New password<input type="password" autoComplete="new-password" required disabled={busy} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} className={input} /></label>
        <label className="block font-montserrat text-[10px] font-semibold">Confirm new password<input type="password" autoComplete="new-password" required disabled={busy} value={confirm} onChange={(event) => setConfirm(event.target.value)} className={input} /></label>
        <button type="submit" disabled={busy} className="min-h-11 rounded-full bg-[#344c38] px-6 font-montserrat text-[9px] font-bold uppercase text-white disabled:opacity-40">Change password</button>
      </form>
      <form onSubmit={updateEmail} className="space-y-4 rounded-[24px] border border-[#334b39]/10 bg-white/80 p-6 sm:p-8">
        <h3 className="font-seasons text-xl">Change recovery email</h3>
        <p className="font-montserrat text-[10px] text-[#667068]">Verified email: {currentEmail ?? "Not available"}</p>
        <label className="block font-montserrat text-[10px] font-semibold">New email<input type="email" autoComplete="email" required disabled={busy} value={email} onChange={(event) => setEmail(event.target.value)} className={input} /></label>
        <label className="block font-montserrat text-[10px] font-semibold">Current password<input type="password" autoComplete="current-password" required disabled={busy} value={emailPassword} onChange={(event) => setEmailPassword(event.target.value)} className={input} /></label>
        <button type="submit" disabled={busy} className="min-h-11 rounded-full bg-[#344c38] px-6 font-montserrat text-[9px] font-bold uppercase text-white disabled:opacity-40">Send verification</button>
      </form>
    {notice && <p role="status" className="rounded-xl bg-[#e8eee6] px-4 py-3 font-montserrat text-xs">{notice}</p>}
  </section>;
}
