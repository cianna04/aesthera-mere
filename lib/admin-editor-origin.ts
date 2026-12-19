import "server-only";

import { authorizeStaff } from "@/lib/staff-auth";
import type { AdminRole } from "@/lib/admin-role-access";

/** Mutating editor routes require both a same-origin request and a verified role. */
export async function isAdminEditorRequest(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return false;
  const segment = new URL(request.url).pathname.split("/")[3];
  const marketingModules = new Set(["promotions", "promotion-packages", "promotion-campaign", "results", "testimonials", "content", "about"]);
  const roles: AdminRole[] = marketingModules.has(segment) && !(segment === "content" && request.method === "PATCH")
    ? ["superadmin", "marketing"] : ["superadmin"];
  return Boolean(await authorizeStaff(request, roles));
}
