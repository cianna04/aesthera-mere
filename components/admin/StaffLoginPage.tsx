"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import AuthFrame from "@/components/admin/AuthFrame";

export default function StaffLoginPage({ role }: { role: "admin" | "marketing" }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/staff/session", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role, password }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "Could not sign in.");
      router.replace(`/${role}`);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not sign in.");
    } finally { setPassword(""); setBusy(false); }
  }

  return <AuthFrame title={role === "admin" ? "Admin" : "Marketing"}>
      <form onSubmit={signIn}>
        <label htmlFor="staff-password" className="font-montserrat text-xs font-semibold">Password</label>
        <div className="relative mt-3">
          <input id="staff-password" type={showPassword ? "text" : "password"} autoComplete="current-password" required value={password}
            onChange={(event) => setPassword(event.target.value)} className="min-h-12 w-full rounded-xl border border-[#334b39]/20 px-4 pr-14" />
          <button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Hide password" : "Show password"}
            className="absolute inset-y-0 right-2 flex w-10 items-center justify-center rounded-lg text-[#45584a] hover:bg-[#344b38]/10">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5"><path d="M2.5 12C3.5 9.5 7 5 12 5s8.5 4.5 9.5 7c-1 2.5-4.5 7-9.5 7S3.5 14.5 2.5 12Z" /><circle cx="12" cy="12" r="3" />{!showPassword && <path d="M3 3l18 18" />}</svg>
          </button>
        </div>
        {error && <p role="alert" className="mt-3 font-montserrat text-xs text-[#8d4a40]">{error}</p>}
        <button type="submit" disabled={busy} className="mt-6 min-h-12 w-full rounded-full bg-[#344b38] px-6 font-montserrat text-xs font-semibold text-white disabled:opacity-50">{busy ? "Signing in…" : "Sign in"}</button>
      </form>
  </AuthFrame>;
}
