import "server-only";

import { createClient } from "@supabase/supabase-js";
import { io } from "next/cache";
import type { DoctorProfile } from "@/types/doctor";
import { missingLeavePeriodsColumn } from "@/lib/doctor-leave";

export type DoctorRow = {
  id: string;
  slug: string;
  name: string;
  short_name: string;
  title: string;
  tagline: string;
  image: string;
  home_summary: string;
  home_image: string;
  biography: string[];
  expertise: string[];
  credentials: string[];
  affiliations: string[];
  leave_start_date: string | null;
  leave_end_date: string | null;
  leave_periods: DoctorProfile["leavePeriods"];
  weekly_schedule: DoctorProfile["weeklySchedule"];
  schedule_verified: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

const columns = "id,slug,name,short_name,title,tagline,image,home_summary,home_image,biography,expertise,credentials,affiliations,leave_start_date,leave_end_date,leave_periods,weekly_schedule,schedule_verified,sort_order,created_at,updated_at";
export const doctorLegacyColumns = "id,slug,name,short_name,title,tagline,image,home_summary,home_image,biography,expertise,credentials,affiliations,leave_start_date,leave_end_date,weekly_schedule,schedule_verified,sort_order,created_at,updated_at";

export const doctorColumns = columns;

export function asDoctorProfile(row: DoctorRow): DoctorProfile {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    shortName: row.short_name,
    title: row.title,
    tagline: row.tagline,
    image: row.image,
    homeSummary: row.home_summary,
    homeImage: row.home_image,
    biography: row.biography,
    expertise: row.expertise,
    credentials: row.credentials,
    affiliations: row.affiliations,
    leaveStartDate: row.leave_start_date,
    leaveEndDate: row.leave_end_date,
    leavePeriods: row.leave_periods ?? (row.leave_start_date && row.leave_end_date
      ? [{ startDate: row.leave_start_date, endDate: row.leave_end_date }] : []),
    weeklySchedule: row.weekly_schedule,
    scheduleVerified: row.schedule_verified,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Only published profiles are returned because the admin page has no login yet. */
export async function getDoctorProfiles(): Promise<DoctorProfile[]> {
  await io();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Supabase doctor profile configuration is missing.");

  const db = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await db.from("doctor_profiles")
    .select(columns)
    .eq("is_published", true)
    .order("sort_order", { ascending: true })
    .order("id", { ascending: true });
  if (missingLeavePeriodsColumn(error)) {
    const fallback = await db.from("doctor_profiles")
      .select(doctorLegacyColumns)
      .eq("is_published", true)
      .order("sort_order", { ascending: true })
      .order("id", { ascending: true });
    if (fallback.error) throw new Error(`Unable to load doctor profiles: ${fallback.error.code || fallback.error.message}`);
    return (fallback.data as DoctorRow[]).map(asDoctorProfile);
  }
  if (error) throw new Error(`Unable to load doctor profiles: ${error.code || error.message}`);

  return (data as DoctorRow[]).map(asDoctorProfile);
}
