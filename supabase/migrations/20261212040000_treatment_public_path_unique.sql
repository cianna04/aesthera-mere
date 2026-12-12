-- Prevent two active records from resolving to the same public treatment URL.
create unique index if not exists treatments_public_path_unique_idx
  on public.treatments ((content->>'categorySlug'), (content->>'groupSlug'), (content->>'slug'))
  where is_deleted = false;
