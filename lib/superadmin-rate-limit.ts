import "server-only";

const attempts = new Map<string, { count: number; resetAt: number }>();
const WINDOW_MS = 15 * 60_000;
const MAX_ATTEMPTS = 5;

function key(request: Request, action: string) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return `${action}:${forwarded || "unknown"}`;
}

export function rateLimited(request: Request, action: string, now = Date.now()) {
  const value = attempts.get(key(request, action));
  if (!value || now >= value.resetAt) return false;
  return value.count >= MAX_ATTEMPTS;
}

export function recordFailure(request: Request, action: string, now = Date.now()) {
  const id = key(request, action);
  const current = attempts.get(id);
  attempts.set(id, current && now < current.resetAt
    ? { ...current, count: current.count + 1 }
    : { count: 1, resetAt: now + WINDOW_MS });
}

export function clearFailures(request: Request, action: string) {
  attempts.delete(key(request, action));
}
