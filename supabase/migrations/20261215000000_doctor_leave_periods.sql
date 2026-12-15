-- Keep existing single leave ranges while allowing any number of separate periods.
alter table public.doctor_profiles
  add column if not exists leave_periods jsonb not null default '[]'::jsonb;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.doctor_profiles'::regclass
      and conname = 'doctor_profiles_leave_periods_array'
  ) then
    alter table public.doctor_profiles
      add constraint doctor_profiles_leave_periods_array
      check (jsonb_typeof(leave_periods) = 'array' and jsonb_array_length(leave_periods) <= 100);
  end if;
end;
$$;

update public.doctor_profiles
set leave_periods = jsonb_build_array(jsonb_build_object(
  'startDate', leave_start_date::text, 'endDate', leave_end_date::text
))
where leave_start_date is not null and leave_end_date is not null and leave_periods = '[]'::jsonb;

-- The existing scheduling RPC checks the legacy range. This trigger also checks
-- every new range at the database boundary, including concurrent bookings.
create or replace function public.guard_doctor_leave_periods()
returns trigger language plpgsql security invoker set search_path = public as $$
declare
  v_periods jsonb;
  v_date date;
begin
  if new.status <> 'confirmed' or new.doctor_id is null then return new; end if;
  select leave_periods into v_periods from public.doctor_profiles
    where id = new.doctor_id and is_published = true for share;
  if not found then
    raise exception 'Doctor is unavailable' using errcode = 'P0001';
  end if;
  v_date := (new.starts_at at time zone 'Asia/Manila')::date;
  if exists (
    select 1 from jsonb_array_elements(v_periods) as p(value)
    where v_date between (p.value->>'startDate')::date and (p.value->>'endDate')::date
  ) then
    raise exception 'Doctor is on recorded leave' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists appointments_doctor_leave_periods_guard on public.appointments;
create trigger appointments_doctor_leave_periods_guard
  before insert or update of doctor_id, starts_at, ends_at, status on public.appointments
  for each row execute function public.guard_doctor_leave_periods();

revoke all on function public.guard_doctor_leave_periods() from public, anon, authenticated;
