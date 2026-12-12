"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

export default function SuperAdminResetPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function requestLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      const response = await fetch("/api/superadmin/reset", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }),
      });
      setMessage(response.status === 429 ? "Too many requests. Try again later." :
        "If this is the verified recovery email, a password reset link has been sent.");
    } catch { setMessage("Could not request a reset link. Please try again."); }
    finally { setBusy(false); setEmail(""); }
  }

  return <main className="grid min-h-dvh place-items-center bg-[#f4f1ea] px-5 py-12 text-[#304534]">
    <section className="w-full max-w-md rounded-[28px] border border-[#334b39]/10 bg-white/85 p-7 shadow-sm sm:p-9">
      <h1 className="font-seasons text-4xl">Reset password</h1>
      <form onSubmit={requestLink} className="mt-7">
        <label htmlFor="recovery-email" className="font-montserrat text-xs font-semibold">Recovery email</label>
        <input id="recovery-email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)}
          className="mt-3 min-h-12 w-full rounded-xl border border-[#334b39]/20 px-4" />
        <button type="submit" disabled={busy} className="mt-6 min-h-12 w-full rounded-full bg-[#344b38] px-6 font-montserrat text-xs font-semibold text-white disabled:opacity-50">
          {busy ? "Sending…" : "Send reset link"}
        </button>
      </form>
      {message && <p role="status" className="mt-4 font-montserrat text-xs leading-5">{message}</p>}
      <Link href="/superadmin/login" className="mt-5 block text-center font-montserrat text-xs underline">Back to sign in</Link>
    </section>
  </main>;
}
