export type AdminRole = "superadmin" | "admin" | "marketing";

export const ADMIN_MODULES = [
  "overview", "appointments", "calendar", "availability", "patients", "homepage", "doctors", "treatments",
  "promotions", "results", "testimonials", "about", "content", "reports",
  "users", "settings", "audit-logs",
] as const;
export type AdminModule = typeof ADMIN_MODULES[number];

export const ROLE_MODULES: Record<AdminRole, readonly AdminModule[]> = {
  superadmin: ADMIN_MODULES,
  admin: ["overview", "appointments", "calendar", "availability", "patients"],
  marketing: ["promotions", "results", "testimonials", "about", "content"],
};

export const ROLE_ROOTS: Record<AdminRole, string> = {
  superadmin: "/superadmin",
  admin: "/admin",
  marketing: "/marketing",
};

export function moduleHref(role: AdminRole, moduleName: AdminModule) {
  const root = ROLE_ROOTS[role];
  return moduleName === "overview" || (role === "marketing" && moduleName === "promotions")
    ? root : `${root}/${moduleName}`;
}

/** UI route policy only. Protected API requests have separate server checks. */
export function roleCanOpenPath(role: AdminRole, path: string) {
  const root = ROLE_ROOTS[role];
  if (path === root) return true;
  if (path === `${root}/profile`) return true;
  const moduleName = path.startsWith(`${root}/`) ? path.slice(root.length + 1) : "";
  return ROLE_MODULES[role].includes(moduleName as AdminModule);
}

export function isAdminNavigationActive(href: string, path: string) {
  if (href === "/admin" || href === "/superadmin") return path === href || path === `${href}/overview`;
  if (href === "/marketing") return path === href || path === "/marketing/promotions";
  return path === href;
}

export function clinicWorkspaceHref(href: string, currentPath: string) {
  return currentPath.startsWith("/superadmin") && (href === "/admin" || href.startsWith("/admin/") || href.startsWith("/admin?"))
    ? `/superadmin${href.slice("/admin".length)}` : href;
}
