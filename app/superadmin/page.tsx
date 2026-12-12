import Overview from "@/app/admin/page";
import { requireSuperAdmin } from "@/lib/superadmin-auth";
export const instant = false;

export default async function SuperAdminPage() {
  await requireSuperAdmin();
  return <Overview />;
}
