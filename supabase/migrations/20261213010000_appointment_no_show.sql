-- Add and validate the expanded checks before replacing the existing checks.
-- Any unexpected constraint name or incompatible record aborts this transaction.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.booking_requests'::regclass
      and conname = 'booking_requests_status_check' and contype = 'c'
  ) or not exists (
    select 1 from pg_constraint
    where conrelid = 'public.appointments'::regclass
      and conname = 'appointments_status_check' and contype = 'c'
  ) then
    raise exception 'Expected booking or appointment status constraint is missing; review schema before migration';
  end if;
end;
$$;

alter table public.booking_requests add constraint booking_requests_status_no_show_check
  check (status in ('pending', 'confirmed', 'completed', 'cancelled', 'no-show')) not valid;
alter table public.booking_requests validate constraint booking_requests_status_no_show_check;
alter table public.appointments add constraint appointments_status_no_show_check
  check (status in ('confirmed', 'completed', 'cancelled', 'no-show')) not valid;
alter table public.appointments validate constraint appointments_status_no_show_check;

alter table public.booking_requests drop constraint booking_requests_status_check;
alter table public.booking_requests rename constraint booking_requests_status_no_show_check
  to booking_requests_status_check;
alter table public.appointments drop constraint appointments_status_check;
alter table public.appointments rename constraint appointments_status_no_show_check
  to appointments_status_check;

create or replace function public.admin_transition_appointment(
  p_appointment_id uuid, p_expected_updated_at timestamptz, p_status text
) returns public.appointments
language plpgsql security invoker set search_path = public as $$
declare
  v_request_id uuid;
  v_request public.booking_requests%rowtype;
  v_existing public.appointments%rowtype;
  v_saved public.appointments%rowtype;
begin
  if p_status not in ('completed', 'cancelled', 'no-show') then
    raise exception 'Invalid appointment status' using errcode = '22023';
  end if;
  select booking_request_id into v_request_id from public.appointments where id = p_appointment_id;
  if not found then raise exception 'Appointment not found' using errcode = 'P0002'; end if;
  select * into v_request from public.booking_requests where id = v_request_id for update;
  select * into v_existing from public.appointments where id = p_appointment_id for update;
  if v_request.status <> 'confirmed' or v_existing.status <> 'confirmed' or
     p_expected_updated_at is null or v_existing.updated_at <> p_expected_updated_at then
    raise exception 'Appointment changed' using errcode = 'P0001';
  end if;
  update public.appointments set status = p_status, updated_at = now()
    where id = p_appointment_id returning * into v_saved;
  update public.booking_requests set status = p_status where id = v_request_id;
  return v_saved;
end;
$$;
revoke all on function public.admin_transition_appointment(uuid,timestamptz,text) from public, anon, authenticated;
grant execute on function public.admin_transition_appointment(uuid,timestamptz,text) to service_role;
