-- Homepage selection belongs to each comparison in the existing photos JSONB.
-- Preserve explicit selections and start with the currently featured treatments.
update public.treatment_results as result
set photos = (
  select jsonb_agg(
    case when photo ? 'showOnHomepage' then photo
      else photo || jsonb_build_object('showOnHomepage',
        result.id in ('ultraformer-01', 'botox-forehead', 'nose-thread', 'body-peel', 'juvelook') and ordinal = 1)
    end order by ordinal
  )
  from jsonb_array_elements(result.photos) with ordinality as entries(photo, ordinal)
), updated_at = now()
where exists (
  select 1 from jsonb_array_elements(result.photos) as entries(photo)
  where not (photo ? 'showOnHomepage')
);
