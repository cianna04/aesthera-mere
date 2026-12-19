-- Store homepage order per comparison without changing gallery order or selection.
with existing as (
  select coalesce(max((photo->>'homepageOrder')::bigint), 0) as last_order
  from public.treatment_results, jsonb_array_elements(photos) as entries(photo)
  where photo->>'showOnHomepage' = 'true' and photo ? 'homepageOrder'
), ranked as (
  select result.id, ordinal, existing.last_order + row_number() over (order by result.sort_order, result.id, ordinal) as homepage_order
  from public.treatment_results as result
  cross join lateral jsonb_array_elements(result.photos) with ordinality as entries(photo, ordinal)
  cross join existing
  where photo->>'showOnHomepage' = 'true' and not (photo ? 'homepageOrder')
)
update public.treatment_results as result
set photos = (
  select jsonb_agg(case when ranked.homepage_order is null then photo
    else photo || jsonb_build_object('homepageOrder', ranked.homepage_order) end order by entries.ordinal)
  from jsonb_array_elements(result.photos) with ordinality as entries(photo, ordinal)
  left join ranked on ranked.id = result.id and ranked.ordinal = entries.ordinal
), updated_at = now()
where exists (select 1 from ranked where ranked.id = result.id);
