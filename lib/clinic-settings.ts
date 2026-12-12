export const CLINIC_SETTING_IDS = [
  "contact-address", "contact-phone", "clinic-hours-regular", "clinic-hours-closed",
  "contact-facebook", "contact-instagram", "contact-tiktok",
] as const;

export type ClinicSettingId = typeof CLINIC_SETTING_IDS[number];
export type ClinicSettingChanges = Partial<Record<ClinicSettingId, string>>;

const settingIds = new Set<string>(CLINIC_SETTING_IDS);

function validHttps(value: string) {
  try { return new URL(value).protocol === "https:"; } catch { return false; }
}

export function parseClinicSettingChanges(value: unknown): ClinicSettingChanges | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  const ids = Object.keys(input);
  if (!ids.length || ids.some((id) => !settingIds.has(id))) return null;
  const changes: ClinicSettingChanges = {};
  for (const id of ids as ClinicSettingId[]) {
    const raw = input[id];
    if (typeof raw !== "string" || !raw.trim() || raw.length > 1000) return null;
    const body = raw.trim();
    if (id === "contact-phone" && !/^\+?[\d\s()\-]{7,30}$/.test(body)) return null;
    if (id === "clinic-hours-regular" && body.split("\n").filter((line) => line.trim()).length !== 2) return null;
    if (id.startsWith("contact-") && id !== "contact-address" && id !== "contact-phone" && !validHttps(body)) return null;
    changes[id] = body;
  }
  return changes;
}
