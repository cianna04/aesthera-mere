import "server-only";

import { serviceClient } from "@/lib/superadmin-auth";
import { authorizeStaff } from "@/lib/staff-auth";

/** Patient and appointment data is available only to clinic operations roles. */
export async function authorizeBookingAdmin(request: Request) {
  return await authorizeStaff(request, ["superadmin", "admin"]) ? serviceClient() : null;
}
