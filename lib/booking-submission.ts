const uncertainMessage = "We couldn’t confirm receipt. Try again to check the same request without creating another booking.";
const storageKey = "aesthera-pending-booking";

export async function pendingBookingReference(payload: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(payload));
  const fingerprint = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  const id = crypto.randomUUID();
  try {
    const previous = JSON.parse(sessionStorage.getItem(storageKey) ?? "null") as { fingerprint?: string; id?: string } | null;
    if (previous?.fingerprint === fingerprint && previous.id) return previous.id;
    sessionStorage.setItem(storageKey, JSON.stringify({ fingerprint, id }));
  } catch { /* The current dialog can still retry with the same reference. */ }
  return id;
}

export function clearPendingBookingReference(id: string) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey) ?? "null") as { id?: string } | null;
    if (saved?.id === id) sessionStorage.removeItem(storageKey);
  } catch { /* The server has already confirmed receipt. */ }
}

export async function sendBookingSubmission(
  payload: string, id: string, fetchRequest: typeof fetch = fetch,
) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    let response: Response;
    let result: { id?: string; error?: string } | null;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12_000);
    try {
      response = await fetchRequest("/api/booking-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": id },
        body: payload,
        signal: controller.signal,
      });
      result = await response.json();
    } catch {
      continue;
    } finally {
      clearTimeout(timeout);
    }
    if ((response.status === 201 || response.status === 200) && result?.id === id) return id;
    if (response.status >= 400 && response.status < 500 && typeof result?.error === "string") {
      throw new Error(result.error);
    }
  }
  throw new Error(uncertainMessage);
}
