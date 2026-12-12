"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AuthFrame from "@/components/admin/AuthFrame";

export default function StaffResetConfirmPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const input = { accessToken: hash.get("access_token") || undefined,
      tokenHash: params.get("token_hash") || undefined, type: params.get("type") || "recovery" };
    fetch("/api/staff/reset/confirm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) })
      .then(async (response) => { const result = await response.json() as { error?: string }; if (!response.ok) throw new Error(result.error || "Link expired.");
        window.history.replaceState(null, "", "/staff/reset/confirm"); router.replace("/staff/reset/password"); })
      .catch((cause) => setError(cause instanceof Error ? cause.message : "Link expired."));
  }, [router]);
  return <AuthFrame title="Verify account"><p role={error ? "alert" : "status"} className="font-montserrat text-xs leading-6 text-[#536057]">{error || "Checking your secure link…"}</p></AuthFrame>;
}
