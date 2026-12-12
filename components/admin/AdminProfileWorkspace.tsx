"use client";

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import Image from "next/image";
import type { AdminRole } from "@/lib/admin-role-access";
import SuperAdminSecuritySettings from "@/components/admin/SuperAdminSecuritySettings";

const accounts: Record<AdminRole, { name: string; role: string; initials: string }> = {
  superadmin: { name: "Set your name", role: "Super Admin", initials: "AM" },
  admin: { name: "Clinic administrator", role: "Admin", initials: "CA" },
  marketing: { name: "Marketing", role: "Marketing", initials: "MK" },
};
type Profile = { name: string; email?: string; hasPhoto: boolean };

export default function AdminProfileWorkspace({ role, email }: { role: AdminRole; email?: string }) {
  const [tab, setTab] = useState<"profile" | "security">("profile");
  const [profile, setProfile] = useState<Profile>({ name: accounts[role].name, email, hasPhoto: false });
  const [photoVersion, setPhotoVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [saving, setSaving] = useState(false);
  const [nameNotice, setNameNotice] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const canEditPhoto = true;
  const canEditName = role === "superadmin";

  useEffect(() => {
    let active = true;
    fetch("/api/staff/profile", { cache: "no-store" })
      .then(async (response) => response.ok ? response.json() as Promise<Profile> : Promise.reject())
      .then((data) => { if (active) setProfile(data); })
      .catch(() => { if (active) setNotice("Profile could not be loaded. Refresh the page."); });
    return () => { active = false; };
  }, []);

  async function updatePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    event.target.value = "";
    if (file.size > 3 * 1024 * 1024 || !["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setNotice("Choose a PNG, JPEG, or WebP image under 3 MB."); return;
    }
    setBusy(true); setNotice("");
    try {
      const body = new FormData(); body.set("photo", file);
      const response = await fetch("/api/staff/profile", { method: "POST", body });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "Photo could not be uploaded.");
      setProfile((value) => ({ ...value, hasPhoto: true }));
      setPhotoVersion(Date.now());
      window.dispatchEvent(new Event("admin-profile-updated"));
      setNotice("Profile photo updated.");
    } catch (cause) { setNotice(cause instanceof Error ? cause.message : "Photo could not be uploaded."); }
    finally { setBusy(false); }
  }

  async function removePhoto() {
    setBusy(true); setNotice("");
    try {
      const response = await fetch("/api/staff/profile", { method: "DELETE" });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "Photo could not be removed.");
      setProfile((value) => ({ ...value, hasPhoto: false }));
      setPhotoVersion(Date.now());
      window.dispatchEvent(new Event("admin-profile-updated"));
      setNotice("Profile photo removed.");
    } catch (cause) { setNotice(cause instanceof Error ? cause.message : "Photo could not be removed."); }
    finally { setBusy(false); }
  }

  async function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = draftName.trim().replace(/\s+/g, " ");
    if (name.length < 2 || name.length > 80) { setNameNotice("Enter a name between 2 and 80 characters."); return; }
    setSaving(true); setNameNotice("");
    try {
      const response = await fetch("/api/staff/profile", {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }),
      });
      const result = await response.json() as { name?: string; error?: string };
      if (!response.ok || !result.name) throw new Error(result.error || "Name could not be saved.");
      setProfile((value) => ({ ...value, name: result.name! }));
      setEditing(false);
      setNameNotice("Profile saved.");
      window.dispatchEvent(new Event("admin-profile-updated"));
    } catch (cause) { setNameNotice(cause instanceof Error ? cause.message : "Name could not be saved."); }
    finally { setSaving(false); }
  }

  const imageUrl = `/api/staff/profile/photo?v=${photoVersion}`;
  const initials = profile.name !== "Set your name"
    ? profile.name.split(" ").slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") : accounts[role].initials;
  return <main className="px-5 pb-16 pt-7 sm:px-8 lg:px-10 lg:pt-10">
    <div className="mx-auto max-w-[980px]">
      <p className="font-montserrat text-[10px] font-semibold uppercase tracking-[0.24em] text-[#8b826f]">Account</p>
      <h1 className="mt-2 font-seasons text-5xl text-[#2e4433] sm:text-6xl">My Profile</h1>
      <section className="mt-8 overflow-hidden rounded-[28px] border border-[#334b39]/10 bg-white/85 shadow-[0_18px_55px_rgba(40,51,43,0.05)]">
        <div className="h-24 bg-[linear-gradient(110deg,#d9d3c2,#e9e4d9_52%,#c8d0c0)] sm:h-28" />
        <div className="px-6 pb-7 sm:px-9">
          <div className="-mt-12 flex flex-col gap-5 sm:flex-row sm:items-end sm:gap-7">
            <div className="relative flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-full border-[5px] border-white bg-[#344b38] shadow-md sm:h-32 sm:w-32">
              {profile.hasPhoto && canEditPhoto ? <Image src={imageUrl} alt={`${profile.name} profile photo`} width={128} height={128} unoptimized className="h-full w-full object-cover" /> : <span className="font-seasons text-4xl text-[#f8f4eb]">{initials}</span>}
            </div>
            <div className="min-w-0 flex-1 pb-1">
              <span className="inline-flex rounded-full bg-[#e9ece4] px-3 py-1 font-montserrat text-[9px] font-bold uppercase tracking-[0.14em] text-[#344b38]">{accounts[role].role}</span>
              <h2 className="mt-2 font-seasons text-3xl text-[#2e4433] sm:text-4xl">{profile.name}</h2>
              {profile.email && <p className="mt-1 break-all font-montserrat text-xs text-[#667068]">{profile.email}</p>}
            </div>
          </div>
          {canEditPhoto && <div className="mt-6 flex flex-wrap items-center gap-3">
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" onChange={updatePhoto} className="sr-only" aria-label="Choose profile photo" />
            <button type="button" disabled={busy} onClick={() => fileRef.current?.click()} className="min-h-10 rounded-full bg-[#344b38] px-5 font-montserrat text-[10px] font-bold uppercase tracking-[0.08em] text-white transition-colors hover:bg-[#45634b] disabled:opacity-50">Change photo</button>
            {profile.hasPhoto && <button type="button" disabled={busy} onClick={() => void removePhoto()} className="min-h-10 rounded-full border border-[#344b38]/20 px-5 font-montserrat text-[10px] font-bold uppercase tracking-[0.08em] text-[#344b38] transition-colors hover:bg-[#f4f1ea] disabled:opacity-50">Remove photo</button>}
            <span className="font-montserrat text-[10px] text-[#8b826f]">PNG, JPEG or WebP · Up to 3 MB</span>
          </div>}
          {notice && <p role="status" className="mt-4 font-montserrat text-xs text-[#344b38]">{notice}</p>}
        </div>
      </section>
      <div role="tablist" aria-label="Profile sections" className="mt-7 flex gap-1 border-b border-[#334b39]/15">
        <button type="button" role="tab" aria-selected={tab === "profile"} onClick={() => setTab("profile")} className={`border-b-2 px-5 py-3 font-montserrat text-[11px] font-semibold ${tab === "profile" ? "border-[#344b38] text-[#344b38]" : "border-transparent text-[#8b826f]"}`}>Profile</button>
        {role === "superadmin" && <button type="button" role="tab" aria-selected={tab === "security"} onClick={() => setTab("security")} className={`border-b-2 px-5 py-3 font-montserrat text-[11px] font-semibold ${tab === "security" ? "border-[#344b38] text-[#344b38]" : "border-transparent text-[#8b826f]"}`}>Security</button>}
      </div>
      {tab === "profile" ? <section role="tabpanel" className="mt-6 rounded-[24px] border border-[#334b39]/10 bg-white/80 p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#334b39]/10 pb-5">
          <h2 className="font-seasons text-2xl text-[#2e4433]">Account details</h2>
          {canEditName && !editing && <button type="button" onClick={() => { setDraftName(profile.name === "Set your name" ? "" : profile.name); setEditing(true); setNameNotice(""); }} className="min-h-10 rounded-full border border-[#344b38]/20 px-5 font-montserrat text-[10px] font-bold uppercase tracking-[0.08em] text-[#344b38] transition-colors hover:bg-[#f4f1ea]">Edit profile</button>}
        </div>
        <div className="grid gap-8 py-7 md:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] md:gap-10">
          <div>
            <p className="font-montserrat text-[10px] font-semibold uppercase tracking-[0.15em] text-[#8b826f]">Display name</p>
            {editing ? <form onSubmit={saveName} className="mt-3 max-w-md space-y-4">
              <label className="sr-only" htmlFor="profile-display-name">Display name</label>
              <input id="profile-display-name" autoFocus value={draftName} onChange={(event) => setDraftName(event.target.value)} maxLength={80} autoComplete="name" className="min-h-12 w-full rounded-xl border border-[#334b39]/20 bg-[#faf9f5] px-4 font-montserrat text-sm text-[#2e4433]" />
              <div className="flex flex-wrap gap-3">
                <button type="submit" disabled={saving} className="min-h-10 rounded-full bg-[#344b38] px-5 font-montserrat text-[10px] font-bold uppercase tracking-[0.08em] text-white disabled:opacity-50">Save changes</button>
                <button type="button" disabled={saving} onClick={() => { setEditing(false); setNameNotice(""); }} className="min-h-10 rounded-full border border-[#344b38]/20 px-5 font-montserrat text-[10px] font-bold uppercase tracking-[0.08em] text-[#344b38] disabled:opacity-50">Cancel</button>
              </div>
            </form> : <p className="mt-3 font-seasons text-2xl text-[#2e4433]">{profile.name}</p>}
            {nameNotice && <p role="status" className="mt-3 font-montserrat text-xs text-[#344b38]">{nameNotice}</p>}
          </div>
          <dl className="grid content-start gap-5 sm:grid-cols-2 md:grid-cols-1">
            <div><dt className="font-montserrat text-[10px] font-semibold uppercase tracking-[0.15em] text-[#8b826f]">Role</dt><dd className="mt-2 font-montserrat text-sm font-medium text-[#2e4433]">{accounts[role].role}</dd></div>
            <div><dt className="font-montserrat text-[10px] font-semibold uppercase tracking-[0.15em] text-[#8b826f]">Verified email</dt><dd className="mt-2 break-all font-montserrat text-sm text-[#2e4433]">{profile.email ?? "Unavailable"}</dd></div>
          </dl>
        </div>
      </section> : role === "superadmin" ? <div role="tabpanel" className="mt-6"><SuperAdminSecuritySettings /></div> : null}
    </div>
  </main>;
}
