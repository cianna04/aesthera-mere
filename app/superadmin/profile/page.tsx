import AdminProfileWorkspace from "@/components/admin/AdminProfileWorkspace";
import { requireSuperAdmin } from "@/lib/superadmin-auth";
export const instant = false;

export default async function SuperAdminProfilePage() {
  const user = await requireSuperAdmin();
  return <AdminProfileWorkspace role="superadmin" email={user.email ?? undefined} />;
}
