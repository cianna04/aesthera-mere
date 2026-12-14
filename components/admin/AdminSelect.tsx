"use client";

import AdminDropdown from "@/components/admin/AdminDropdown";

type Option<T extends string> = { value: T; label: string };

export default function AdminSelect<T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: Option<T>[];
  onChange: (value: T) => void;
  filterIcon?: boolean;
}) {
  return <AdminDropdown aria-label={label} value={value} onChange={(event) => onChange(event.target.value as T)}>
    {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
  </AdminDropdown>;
}
