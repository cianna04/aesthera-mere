"use client";

import Image from "next/image";
import { ChevronRightIcon } from "@/components/Icons";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode, type SVGProps } from "react";
import ConnectedAdminHeaderTools from "@/components/admin/ConnectedAdminHeaderTools";
import "@/components/admin/admin-liquid-glass.css";
import { isAdminNavigationActive, moduleHref, ROLE_MODULES, ROLE_ROOTS, type AdminModule, type AdminRole } from "@/lib/admin-role-access";

type IconProps = SVGProps<SVGSVGElement>;

function Icon({ children, ...props }: IconProps) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      {children}
    </svg>
  );
}

const dashboardIcon = <Icon><rect x="3" y="3" width="7" height="7" rx="2" /><rect x="14" y="3" width="7" height="7" rx="2" /><rect x="3" y="14" width="7" height="7" rx="2" /><rect x="14" y="14" width="7" height="7" rx="2" /></Icon>;
const calendarIcon = <Icon><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M8 3v4M16 3v4M3 10h18" /></Icon>;
const peopleIcon = <Icon><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /></Icon>;
const contentIcon = <Icon><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M7 8h10M7 12h10M7 16h6" /></Icon>;
const settingsIcon = <Icon><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-2.83 2.83-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 .6 1.7 1.7 0 0 0-.4 1.1V21h-4v-.09A1.7 1.7 0 0 0 8.6 19.4a1.7 1.7 0 0 0-1.88.34l-.06.06-2.83-2.83.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-.6-1 1.7 1.7 0 0 0-1.1-.4H3v-4h.09A1.7 1.7 0 0 0 4.6 8.6a1.7 1.7 0 0 0-.34-1.88l-.06-.06 2.83-2.83.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-.6 1.7 1.7 0 0 0 .4-1.1V3h4v.09A1.7 1.7 0 0 0 15.4 4.6a1.7 1.7 0 0 0 1.88-.34l.06-.06 2.83 2.83-.06.06A1.7 1.7 0 0 0 19.4 9c.14.38.35.72.6 1 .3.29.68.43 1.1.4H21v4h-.09A1.7 1.7 0 0 0 19.4 15Z" /></Icon>;

const navigationSections = [
  {
    label: "Workspace",
    items: [
      { label: "Overview", href: "/admin", icon: dashboardIcon },
      { label: "Appointments", href: "/admin/appointments", icon: calendarIcon },
      { label: "Calendar", href: "/admin/calendar", icon: calendarIcon },
      { label: "Patients", href: "/admin/patients", icon: peopleIcon },
      { label: "Patient consent", href: "/admin/consents", icon: contentIcon },
    ],
  },
  {
    label: "Website", 
    items: [
      { label: "Homepage", href: "/admin/homepage", icon: <Icon><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z" /></Icon> },
      { label: "Doctors", href: "/admin/doctors", icon: peopleIcon },
      { label: "Treatments", href: "/admin/treatments", icon: <Icon><circle cx="12" cy="12" r="9" /><path d="M12 7v10M7 12h10" /></Icon> },
      { label: "Promotions", href: "/admin/promotions", icon: <Icon><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7M2 7h20v5H2zM12 7v14" /></Icon> },
      { label: "Results", href: "/admin/results", icon: <Icon><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="m21 15-5-5L5 21" /></Icon> },
      { label: "Testimonials", href: "/admin/testimonials", icon: <Icon><path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4Z" /></Icon> },
      { label: "Content", href: "/admin/content", icon: contentIcon },
    ],

  },
  {
    label: "Administration",
    items: [
      { label: "Reports", href: "/admin/reports", icon: <Icon><path d="M4 19V9M10 19V5M16 19v-7M22 19V3" /></Icon> },
      { label: "Users & roles", href: "/admin/users", icon: peopleIcon },
      { label: "Settings", href: "/admin/settings", icon: settingsIcon },
      { label: "Audit logs", href: "/admin/audit-logs", icon: <Icon><path d="M9 12l2 2 4-4" /><path d="M12 22a10 10 0 1 0-9.5-7" /></Icon> },
    ],
  },
];

type WorkspaceRole = AdminRole;
type AdminTheme = "classic" | "glass";

function ThemeToggle({ theme, onChange, surface }: { theme: AdminTheme; onChange: (theme: AdminTheme) => void; surface: "header" | "sidebar" }) {
  return <div role="group" aria-label="Dashboard appearance" data-theme-toggle-surface={surface} className="admin-theme-toggle inline-flex items-center gap-0.5 rounded-full p-1 font-montserrat text-[10px] font-semibold">
    <button type="button" aria-pressed={theme === "classic"} onClick={() => onChange("classic")} className="rounded-full px-3 py-2 transition-colors">Classic</button>
    <button type="button" aria-pressed={theme === "glass"} onClick={() => onChange("glass")} className="rounded-full px-3 py-2 transition-colors">Liquid Glass</button>
  </div>;
}

function visibleNavigation(role: WorkspaceRole) {
  return navigationSections.map((section) => ({
    ...section,
    items: section.items.filter((item) => {
      const moduleName = item.href === "/admin" ? "overview" : item.href.slice("/admin/".length);
      return ROLE_MODULES[role].includes(moduleName as AdminModule);
    }).map((item) => ({
      ...item,
      href: moduleHref(role, (item.href === "/admin" ? "overview" : item.href.slice("/admin/".length)) as AdminModule),
    })),
  })).filter((section) => section.items.length > 0);
}

function SidebarContent({ onNavigate, onSignOut, role, photoUrl, profileName, profileInitials, theme, onThemeChange }: { onNavigate?: () => void; onSignOut: () => void; role: WorkspaceRole; photoUrl: string | null; profileName: string | null; profileInitials: string; theme: AdminTheme; onThemeChange: (theme: AdminTheme) => void }) {
  const pathname = usePathname();

  return (
    <div className="admin-sidebar-surface flex h-full flex-col bg-[#29382b] text-[#f8f4eb]">
      <div className="flex h-[86px] items-center justify-between gap-3 border-b border-white/10 px-5 xl:px-7">
        <Link href={ROLE_ROOTS[role]} onClick={onNavigate} className="inline-flex items-center gap-3 focus-visible:rounded focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
          <Image src="/images/brand/logo_white.png" alt="" width={42} height={42} className="h-10 w-10 object-contain" priority />
          <span>
            <span className="font-seasons block text-[22px] leading-none tracking-[0.01em]">Aesthera Mère</span>
            <span className="mt-1.5 block font-montserrat text-[8px] font-medium uppercase tracking-[0.28em] text-[#cdbd9f]">{role === "superadmin" ? "Super admin studio" : role === "marketing" ? "Marketing studio" : "Admin studio"}</span>
          </span>
        </Link>
        {onNavigate && (
          <button type="button" onClick={onNavigate} aria-label="Close admin navigation" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/15 text-white/75 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
            <Icon className="h-5 w-5"><path d="M6 6l12 12M18 6 6 18" /></Icon>
          </button>
        )}
      </div>

      <nav aria-label="Admin navigation" className="scrollbar-hidden flex-1 overflow-y-auto px-4 py-6">
        {visibleNavigation(role).map((section, index) => (
          <div key={section.label} className={index === 0 ? "" : "mt-6"}>
            <p className="px-3 font-montserrat text-[9px] font-semibold uppercase tracking-[0.24em] text-white/40">{section.label}</p>
            <div className="mt-2 space-y-0.5">
              {section.items.map((item) => {
                const active = isAdminNavigationActive(item.href, pathname);
                return (
                  <Link
                    key={item.label}
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={`group flex min-h-10 items-center gap-3 rounded-xl px-3 font-montserrat text-[11px] font-medium transition-colors ${active ? "bg-white text-[#29382b]" : "text-white/70 hover:bg-white/8 hover:text-white"}`}
                  >
                    <span className={`h-[17px] w-[17px] shrink-0 ${active ? "text-[#58705a]" : "text-[#cdbd9f]"}`}>{item.icon}</span>
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="shrink-0 p-4 pt-0">
        {onNavigate && <div className="mb-3 xl:hidden"><ThemeToggle theme={theme} onChange={onThemeChange} surface="sidebar" /></div>}
        <div className="rounded-2xl border border-white/10 bg-white/[0.055] p-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#d8c7a7] font-seasons text-base font-semibold text-[#29382b]">{photoUrl ? <Image src={photoUrl} alt="" width={36} height={36} unoptimized className="h-full w-full object-cover" /> : profileInitials}</span>
            <span className="min-w-0">
              <span className="block truncate font-montserrat text-[11px] font-semibold">{profileName || (role === "superadmin" ? "Super admin" : role === "marketing" ? "Marketing" : "Clinic administrator")}</span>
              <span className="mt-0.5 block font-montserrat text-[9px] text-white/45">{role === "superadmin" ? "All modules" : role === "marketing" ? "Website content" : "Clinic workspace"}</span>
            </span>
          </div>
          <Link href="/" onClick={onNavigate} className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 font-montserrat text-[10px] font-semibold uppercase tracking-[0.12em] text-[#d8c7a7] transition-colors hover:text-white">
            View website
            <ChevronRightIcon className="h-4 w-4" />
          </Link>
        </div>
        <button type="button" onClick={onSignOut} className="mt-3 w-full rounded-xl border border-white/10 px-4 py-3 text-left font-montserrat text-[10px] font-semibold uppercase tracking-[0.12em] text-[#d8c7a7] transition-colors hover:bg-white/10 hover:text-white">Log out</button>
      </div>
    </div>
  );
}

export default function AdminShell({ children, role = "admin" }: { children: ReactNode; role?: WorkspaceRole }) {
  return <AdminWorkspaceShell role={role}>{children}</AdminWorkspaceShell>;
}

function AdminWorkspaceShell({ children, role }: { children: ReactNode; role: WorkspaceRole }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [profileName, setProfileName] = useState<string | null>(null);
  const [theme, setTheme] = useState<AdminTheme>("classic");
  const router = useRouter();
  const pathname = usePathname();
  const profileInitials = profileName
    ? profileName.split(" ").slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") : "AM";

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try { if (window.localStorage.getItem("am-admin-theme") === "glass") setTheme("glass"); }
      catch { /* Classic remains available if browser storage is blocked. */ }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  function changeTheme(nextTheme: AdminTheme) {
    setTheme(nextTheme);
    try { window.localStorage.setItem("am-admin-theme", nextTheme); }
    catch { /* Keep the selected theme for this page. */ }
  }

  useEffect(() => {
    if (pathname === `/${role}/login` || pathname.startsWith("/superadmin/reset")) return;
    let active = true;
    const refreshPhoto = () => {
      fetch("/api/staff/profile", { cache: "no-store" })
        .then(async (response) => response.ok ? response.json() as Promise<{ hasPhoto: boolean; name: string }> : Promise.reject())
        .then((result) => { if (active) { setPhotoUrl(result.hasPhoto ? `/api/staff/profile/photo?v=${Date.now()}` : null); setProfileName(result.name === "Set your name" ? null : result.name); } })
        .catch(() => { if (active) { setPhotoUrl(null); setProfileName(null); } });
    };
    refreshPhoto();
    window.addEventListener("admin-profile-updated", refreshPhoto);
    return () => { active = false; window.removeEventListener("admin-profile-updated", refreshPhoto); };
  }, [role, pathname]);

  async function signOut() {
    try {
      const response = await fetch("/api/staff/session", { method: "DELETE" });
      if (!response.ok) throw new Error("Sign out failed");
      router.replace(`/${role}/login`);
      router.refresh();
    } catch {
      window.alert("Could not sign out. Please try again.");
    }
  }

  useEffect(() => {
    if (!menuOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [menuOpen]);

  if (pathname === `/${role}/login` || (role === "superadmin" && pathname.startsWith("/superadmin/reset"))) return <>{children}</>;

  return (
    <div className="admin-shell min-h-dvh bg-[#f4f1ea] text-[#28332b]" data-admin-theme={theme} suppressHydrationWarning>
      <script dangerouslySetInnerHTML={{ __html: 'try{if(localStorage.getItem("am-admin-theme")==="glass")document.currentScript.parentElement.dataset.adminTheme="glass"}catch{}' }} />
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[252px] xl:block">
        <SidebarContent role={role} photoUrl={photoUrl} profileName={profileName} profileInitials={profileInitials} theme={theme} onThemeChange={changeTheme} onSignOut={() => void signOut()} />
      </aside>

      {menuOpen && (
        <div className="fixed inset-0 z-50 xl:hidden" role="dialog" aria-modal="true" aria-label="Admin navigation">
          <button type="button" className="absolute inset-0 bg-[#172119]/55 backdrop-blur-sm" aria-label="Close admin navigation" onClick={() => setMenuOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-[min(86vw,320px)] shadow-2xl">
            <SidebarContent role={role} photoUrl={photoUrl} profileName={profileName} profileInitials={profileInitials} theme={theme} onThemeChange={changeTheme} onNavigate={() => setMenuOpen(false)} onSignOut={() => void signOut()} />
          </aside>
        </div>
      )}

      <div className="xl:pl-[252px]">
        <header className="admin-topbar sticky top-0 z-30 flex h-[72px] items-center border-b border-[#2f4434]/10 bg-[#f4f1ea]/90 px-5 backdrop-blur-xl sm:px-8 lg:px-10 xl:h-[86px]">
          <button type="button" onClick={() => setMenuOpen(true)} className="mr-4 flex h-10 w-10 items-center justify-center rounded-full border border-[#2f4434]/15 bg-white text-[#344b38] xl:hidden" aria-label="Open admin navigation">
            <Icon className="h-5 w-5"><path d="M4 7h16M4 12h16M4 17h16" /></Icon>
          </button>

          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <div className="hidden sm:block"><ThemeToggle theme={theme} onChange={changeTheme} surface="header" /></div>
            {role !== "marketing" && <ConnectedAdminHeaderTools appointmentsHref={moduleHref(role, "appointments")} />}
            <span className="hidden min-w-0 max-w-36 flex-col items-start gap-1 sm:flex">
              <span className="max-w-full truncate font-montserrat text-[11px] font-semibold leading-none text-[#344b38]">{profileName || (role === "superadmin" ? "Set your name" : role === "marketing" ? "Marketing" : "Clinic administrator")}</span>
              <span className="admin-account-role rounded-full border border-[#344b38]/10 bg-[#e9ece4] px-2 py-0.5 font-montserrat text-[8px] font-bold uppercase leading-none tracking-[0.08em] text-[#344b38]">{role === "superadmin" ? "Super Admin" : role === "marketing" ? "Marketing" : "Admin"}</span>
            </span>
            <Link href={`${ROLE_ROOTS[role]}/profile`} aria-label="Open My Profile" className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-[#344b38] font-seasons text-sm font-semibold text-white transition-colors hover:bg-[#45634b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#344b38]">{photoUrl ? <Image src={photoUrl} alt="" width={40} height={40} unoptimized className="h-full w-full object-cover" /> : profileInitials}</Link>
          </div>
        </header>

        {children}
      </div>
    </div>
  );
}
