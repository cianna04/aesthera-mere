-- Private signed permission records and immutable staff activity history.
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.patient_consents (
  id uuid primary key default gen_random_uuid(),
  patient_id text not null references public.patients(id) on delete restrict,
  target_kind text not null check (target_kind in ('result', 'testimonial')),
  target_id text not null,
  content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  document_path text not null unique,
  signed_at date not null check (signed_at <= current_date),
  website_use boolean not null default false,
  social_use boolean not null default false,
  status text not null default 'pending' check (status in ('pending', 'verified', 'revoked')),
  created_by uuid not null references auth.users(id) on delete restrict,
  verified_by uuid references auth.users(id) on delete restrict,
  verified_at timestamptz,
  revoked_by uuid references auth.users(id) on delete restrict,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  constraint patient_consents_verified_fields check
    (status <> 'verified' or (website_use and verified_by is not null and verified_at is not null)),
  constraint patient_consents_revoked_fields check
    (status <> 'revoked' or (revoked_by is not null and revoked_at is not null))
);
create index if not exists patient_consents_target_idx
  on public.patient_consents(target_kind, target_id, status);
create unique index if not exists patient_consents_one_verified_target_idx
  on public.patient_consents(target_kind, target_id) where status = 'verified';
alter table public.patient_consents enable row level security;
revoke all on public.patient_consents from anon, authenticated;
grant select, insert, update on public.patient_consents to service_role;

create table if not exists public.admin_audit_events (
  id uuid primary key default gen_random_uuid(),
  occurred_at timestamptz not null default now(),
  actor_user_id uuid not null references auth.users(id) on delete restrict,
  actor_role text not null check (actor_role in ('superadmin', 'admin', 'marketing')),
  action text not null check (char_length(action) between 1 and 80),
  entity_kind text not null check (char_length(entity_kind) between 1 and 80),
  entity_id text not null check (char_length(entity_id) between 1 and 160)
);
create index if not exists admin_audit_events_recent_idx
  on public.admin_audit_events(occurred_at desc, id desc);
alter table public.admin_audit_events enable row level security;
revoke all on public.admin_audit_events from anon, authenticated;
grant select, insert on public.admin_audit_events to service_role;
create function public.prevent_admin_audit_mutation()
returns trigger language plpgsql as $$ begin
  raise exception 'Audit events cannot be changed or removed';
end; $$;
create trigger admin_audit_immutable before update or delete on public.admin_audit_events
for each row execute function public.prevent_admin_audit_mutation();

-- Existing approved testimonials are retained exactly as the owner requested.
-- This snapshot preserves the original published text without recording signed consent.
create table if not exists public.legacy_testimonial_publications (
  testimonial_id text primary key references public.testimonials(id) on delete restrict,
  content_hash text not null
);
insert into public.legacy_testimonial_publications (testimonial_id, content_hash)
select id, encode(extensions.digest(name || chr(31) || quote, 'sha256'), 'hex')
from public.testimonials where is_published and status = 'approved'
on conflict (testimonial_id) do nothing;
alter table public.legacy_testimonial_publications enable row level security;
revoke all on public.legacy_testimonial_publications from anon, authenticated;
grant select on public.legacy_testimonial_publications to service_role;

-- Existing published results keep their current media and publication state.
-- The snapshot is not a signed consent; new or changed media still needs verification.
create table if not exists public.legacy_result_publications (
  result_id text primary key references public.treatment_results(id) on delete restrict,
  content_hash text not null
);
insert into public.legacy_result_publications (result_id, content_hash)
select id, encode(extensions.digest(photos::text, 'sha256'), 'hex')
from public.treatment_results where is_published
on conflict (result_id) do nothing;
alter table public.legacy_result_publications enable row level security;
revoke all on public.legacy_result_publications from anon, authenticated;
grant select on public.legacy_result_publications to service_role;

-- Signed proofs are never public. Only protected server routes use the service key.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('patient-consents', 'patient-consents', false, 10485760,
        array['application/pdf', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;
do $$
begin
  if not exists (select 1 from storage.buckets where id = 'patient-consents' and name = 'patient-consents') then
    raise exception 'Expected patient-consents bucket is unavailable; review existing storage names';
  end if;
  if exists (
    select 1 from storage.buckets
    where id = 'patient-consents'
      and (public is distinct from false
        or (file_size_limit is not null and file_size_limit < 10485760)
        or (allowed_mime_types is not null and not (
          array['application/pdf', 'image/jpeg', 'image/png']::text[] <@ allowed_mime_types)))
  ) then
    raise exception 'Existing patient-consents bucket settings are incompatible; review without overwriting them';
  end if;
end;
$$;

-- The consent covers the exact comparison set or testimonial text being published.
create function public.consent_content_hash(p_kind text, p_target_id text)
returns text language plpgsql security invoker set search_path = public as $$
declare v_text text;
begin
  if p_kind = 'result' then
    select photos::text into v_text from public.treatment_results where id = p_target_id;
  elsif p_kind = 'testimonial' then
    select name || chr(31) || quote into v_text from public.testimonials where id = p_target_id;
  end if;
  return case when v_text is null then null else encode(extensions.digest(v_text, 'sha256'), 'hex') end;
end;
$$;
revoke all on function public.consent_content_hash(text,text) from public, anon, authenticated;
grant execute on function public.consent_content_hash(text,text) to service_role;

create function public.require_publication_consent()
returns trigger language plpgsql security invoker set search_path = public as $$
declare v_kind text; v_hash text;
begin
  if tg_table_name = 'treatment_results' then
    if not new.is_published then return new; end if;
    v_kind := 'result';
    v_hash := encode(extensions.digest(new.photos::text, 'sha256'), 'hex');
    if tg_op = 'UPDATE' and old.is_published
      and exists (select 1 from public.legacy_result_publications l
        where l.result_id = new.id and l.content_hash = v_hash)
      and not exists (select 1 from public.patient_consents c
        where c.target_kind = 'result' and c.target_id = new.id and c.status = 'revoked')
    then return new; end if;
  else
    if not new.is_published or new.status <> 'approved' then return new; end if;
    v_kind := 'testimonial';
    v_hash := encode(extensions.digest(new.name || chr(31) || new.quote, 'sha256'), 'hex');
    if tg_op = 'UPDATE' and old.is_published and old.status = 'approved'
      and exists (select 1 from public.legacy_testimonial_publications l
      where l.testimonial_id = new.id and l.content_hash = v_hash)
      and not exists (select 1 from public.patient_consents c
        where c.target_kind = 'testimonial' and c.target_id = new.id and c.status = 'revoked')
    then return new; end if;
  end if;
  if not exists (
    select 1 from public.patient_consents c
    where c.target_kind = v_kind and c.target_id = new.id and c.content_hash = v_hash
      and c.status = 'verified' and c.website_use and c.signed_at <= current_date
  ) then
    raise exception 'Verified signed website consent is required before publication'
      using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger treatment_results_consent_gate before insert or update on public.treatment_results
for each row execute function public.require_publication_consent();
create trigger testimonials_consent_gate before insert or update on public.testimonials
for each row execute function public.require_publication_consent();

create function public.unpublish_revoked_consent()
returns trigger language plpgsql security invoker set search_path = public as $$
begin
  if old.status = 'verified' and new.status = 'revoked' then
    if old.target_kind = 'result' then
      update public.treatment_results set is_published = false, updated_at = now()
        where id = old.target_id;
    else
      update public.testimonials set status = 'hidden', updated_at = now()
        where id = old.target_id;
    end if;
  end if;
  return new;
end;
$$;
create trigger patient_consents_revoke_publication after update of status on public.patient_consents
for each row execute function public.unpublish_revoked_consent();


