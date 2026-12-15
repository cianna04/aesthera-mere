-- Keep booking notification read state per staff account across devices.
create table if not exists public.admin_notification_reads (
  staff_user_id uuid not null references auth.users(id) on delete restrict,
  booking_request_id uuid not null references public.booking_requests(id) on delete restrict,
  read_at timestamptz not null default now(),
  primary key (staff_user_id, booking_request_id)
);

create index if not exists admin_notification_reads_recent_idx
  on public.admin_notification_reads (staff_user_id, read_at desc);

alter table public.admin_notification_reads enable row level security;
revoke all on public.admin_notification_reads from anon, authenticated;
grant select, insert on public.admin_notification_reads to service_role;
