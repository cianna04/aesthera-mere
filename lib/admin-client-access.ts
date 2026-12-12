"use client";

/** HttpOnly Supabase Auth session cookies are sent automatically with same-origin requests. */
export async function adminRequestHeaders(): Promise<Record<string, string> | null> {
  const response = await fetch("/api/staff/session", { cache: "no-store" });
  return response.ok && (await response.json() as { authenticated?: boolean }).authenticated ? {} : null;
}
