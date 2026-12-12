-- Close gaps in the verified doctor-hours and future-time checks.
create or replace function public.admin_schedule_appointment(
  p_request_id uuid,
  p_doctor_id text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_expected_request_status text,
  p_expected_updated_at timestamptz default null
) returns public.appointments
language plpgsql security invoker set search_path = public
as $$
declare
  v_request public.booking_requests%rowtype;
  v_existing public.appointments%rowtype;
  v_doctor public.doctor_profiles%rowtype;
  v_day jsonb;
  v_weekday text;
  v_start_time time;
  v_end_time time;
  v_saved public.appointments%rowtype;
begin
  if p_starts_at is null or p_ends_at is null or p_starts_at <= now() or p_ends_at <= p_starts_at or
     p_ends_at > p_starts_at + interval '8 hours' or
     (p_starts_at at time zone 'Asia/Manila')::date <> (p_ends_at at time zone 'Asia/Manila')::date then
    raise exception 'Invalid appointment time range' using errcode = '22023';
  end if;

  select * into v_request from public.booking_requests where id = p_request_id for update;
  if not found then raise exception 'Booking request not found' using errcode = 'P0002'; end if;
  if v_request.status not in ('pending', 'confirmed') or v_request.status is distinct from p_expected_request_status then
    raise exception 'Booking request changed' using errcode = 'P0001';
  end if;

  select * into v_existing from public.appointments where booking_request_id = p_request_id for update;
  if found then
    if v_existing.status <> 'confirmed' or p_expected_updated_at is null or
       v_existing.updated_at <> p_expected_updated_at then
      raise exception 'Appointment changed' using errcode = 'P0001';
    end if;
  elsif p_expected_updated_at is not null then
    raise exception 'Appointment changed' using errcode = 'P0001';
  end if;

  if p_doctor_id is not null then
    select * into v_doctor from public.doctor_profiles where id = p_doctor_id and is_published = true for share;
    if not found then raise exception 'Doctor is unavailable' using errcode = 'P0001'; end if;
    if v_doctor.leave_start_date is not null and
       (p_starts_at at time zone 'Asia/Manila')::date between v_doctor.leave_start_date and v_doctor.leave_end_date then
      raise exception 'Doctor is on recorded leave' using errcode = 'P0001';
    end if;
    if v_doctor.schedule_verified then
      v_weekday := lower(trim(to_char(p_starts_at at time zone 'Asia/Manila', 'Day')));
      select s.value into v_day from jsonb_array_elements(v_doctor.weekly_schedule) as s(value)
        where lower(s.value->>'day') = v_weekday limit 1;
      if v_day is null then
        raise exception 'Doctor is not scheduled that day' using errcode = 'P0001';
      end if;
      if v_day is not null then
        if coalesce((v_day->>'enabled')::boolean, false) = false then
          raise exception 'Doctor is not scheduled that day' using errcode = 'P0001';
        end if;
        v_start_time := nullif(v_day->>'startTime', '')::time;
        v_end_time := nullif(v_day->>'endTime', '')::time;
        if v_start_time is null or v_end_time is null or
           (p_starts_at at time zone 'Asia/Manila')::time < v_start_time or
           (p_ends_at at time zone 'Asia/Manila')::time > v_end_time then
          raise exception 'Outside verified doctor hours' using errcode = 'P0001';
        end if;
      end if;
    end if;
  end if;

  if v_existing.id is null then
    insert into public.appointments (booking_request_id, doctor_id, starts_at, ends_at)
      values (p_request_id, p_doctor_id, p_starts_at, p_ends_at) returning * into v_saved;
  else
    update public.appointments set doctor_id = p_doctor_id, starts_at = p_starts_at,
      ends_at = p_ends_at, updated_at = now()
      where id = v_existing.id returning * into v_saved;
  end if;
  update public.booking_requests set status = 'confirmed' where id = p_request_id;
  return v_saved;
end;
$$;
