-- Retire the admin consent workflow while preserving its records and private files.
create schema if not exists clinic_archive;
revoke all on schema clinic_archive from public, anon, authenticated, service_role;

drop trigger if exists treatment_results_consent_gate on public.treatment_results;
drop trigger if exists testimonials_consent_gate on public.testimonials;
drop trigger if exists patient_consents_revoke_publication on public.patient_consents;

-- Remove the retired objects from the public API schema without deleting their data.
alter table public.patient_consents set schema clinic_archive;
alter table public.legacy_result_publications set schema clinic_archive;
alter table public.legacy_testimonial_publications set schema clinic_archive;

revoke all on table clinic_archive.patient_consents, clinic_archive.legacy_result_publications,
  clinic_archive.legacy_testimonial_publications from public, anon, authenticated, service_role;

-- Remove obsolete routines only after their triggers have been disconnected.
drop function public.require_publication_consent();
drop function public.unpublish_revoked_consent();
drop function public.consent_content_hash(text, text);
