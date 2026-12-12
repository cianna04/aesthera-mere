-- Link real website bookings to patient records without changing legacy sample links.
create table if not exists public.patient_booking_links (
  booking_request_id uuid primary key references public.booking_requests(id) on delete restrict,
  patient_id text not null references public.patients(id) on delete restrict,
  linked_at timestamptz not null default now(),
  linked_by uuid not null references auth.users(id) on delete restrict
);
create index if not exists patient_booking_links_patient_idx on public.patient_booking_links(patient_id);
alter table public.patient_booking_links enable row level security;
revoke all on public.patient_booking_links from anon, authenticated;
grant select, insert, delete on public.patient_booking_links to service_role;

-- Concern photos are private clinical records, never public website assets.
create table if not exists public.patient_concern_photos (
  id uuid primary key default gen_random_uuid(),
  patient_id text not null references public.patients(id) on delete restrict,
  storage_path text not null unique,
  caption text not null default '' check (char_length(caption) <= 200),
  uploaded_at timestamptz not null default now(),
  uploaded_by uuid not null references auth.users(id) on delete restrict,
  removed_at timestamptz
);
create index if not exists patient_concern_photos_patient_idx
  on public.patient_concern_photos(patient_id, uploaded_at desc) where removed_at is null;
alter table public.patient_concern_photos enable row level security;
revoke all on public.patient_concern_photos from anon, authenticated;
grant select, insert, update on public.patient_concern_photos to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('patient-concern-photos', 'patient-concern-photos', false, 5242880,
  array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
do $$
begin
  if not exists (select 1 from storage.buckets where id = 'patient-concern-photos' and name = 'patient-concern-photos') then
    raise exception 'Expected patient-concern-photos bucket is unavailable; review existing storage names';
  end if;
  if exists (
    select 1 from storage.buckets
    where id = 'patient-concern-photos'
      and (public is distinct from false
        or (file_size_limit is not null and file_size_limit < 5242880)
        or (allowed_mime_types is not null and not (
          array['image/jpeg', 'image/png', 'image/webp']::text[] <@ allowed_mime_types)))
  ) then
    raise exception 'Existing patient-concern-photos bucket settings are incompatible; review without overwriting them';
  end if;
end;
$$;
