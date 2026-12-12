# Aesthera Mère website

## Website reference guide

Use the [Aesthera Mère website guide](https://docs.google.com/document/d/1laKg3bsFZpcu_s-W54dj6KP0BMXRzCzo1_tuBpTzrS0/edit?usp=sharing) as the current reference for website planning and content. Check the live document before implementing a page or feature, since it may be updated.

The guide's main goals are to help visitors compare treatments, build trust through doctor credentials and real results, and make consultation booking quick on mobile. Home page previews should lead to the relevant full pages. Before-and-after photos and patient feedback should be used with the permissions described in the guide.

## Photo references

Use the [Aesthera Mère Canva picture collection](https://canva.link/6lewhp5xz0o4tvy) as the reference for photos and other visual assets needed for website pages. Check the collection when selecting images for a page; the website guide above remains the reference for page content and requirements.

## Development

### Super Admin sign-in setup

The `/superadmin` password-only sign-in uses one verified Supabase Auth account identified by
`SUPERADMIN_USER_ID`. The account email is kept off the login screen and must be
verified before access or password recovery works. Do not add the password to source
control. To create the development account, set the existing Supabase environment
variables plus `SUPERADMIN_RECOVERY_EMAIL`, `SUPERADMIN_INITIAL_PASSWORD`, and
`SUPERADMIN_APP_ORIGIN` (for example, `http://localhost:3000`) in a local ignored
environment file. Then run `node --env-file=.env.local scripts/provision-superadmin.mjs`.
The script sends an invitation and prints the new user ID. Add that ID as
`SUPERADMIN_USER_ID` to the local environment, follow the email verification link,
and restart the app. The initial development password must be supplied through the
environment. The temporary accounts can also sign in on the current Vercel testing
deployment through Supabase Auth. Before the final public release, replace test
emails with verified real addresses and set strong passwords in Profile → Security.

For recovery, allow the app origin and `/superadmin/reset/confirm` redirect URL in
Supabase Auth URL settings. Configure the Supabase recovery email template link as
`{{ .RedirectTo }}?token_hash={{ .TokenHash }}` so the server can verify the email
token before showing the new-password form. The reset form accepts an address entered
by the person resetting, but sends a link only when it matches the account's already
verified email. Changing that email in Profile → Security requires the current password and
email verification. If Secure Email Change is enabled, Supabase may require approval
from both the old and new addresses.

Set `SUPERADMIN_USER_ID` and the existing Supabase URL, publishable key, and server-only
secret key in each deployment environment. Sign-in verifies the password through
Supabase Auth. The browser receives HttpOnly, SameSite cookies with Supabase access
and rotating refresh tokens; the server checks the configured user ID on protected
pages and API requests. No separate staging password or session secret is used.

The current per-IP login attempt counter is process-local. Configure a shared,
durable rate limit before production deployment.

### Staff accounts and password-only login

Admin and Marketing use the same Supabase Auth project and HttpOnly session cookies as
Super Admin. Each login finds the single active Supabase account whose trusted
`app_metadata.staff_role` matches that dashboard. Login screens do not ask for an email.
Only the configured Super Admin can use Users & Roles to create staff accounts, edit
their names, emails and roles, reset passwords, or activate/deactivate them. Staff
profiles can update only their own photo. All editor, booking, and patient APIs check
verified Supabase sessions and server-side roles.

To create the test accounts locally, set `ADMIN_AUTH_EMAIL` and `MARKETING_AUTH_EMAIL` to
distinct reserved example.com addresses, plus `ADMIN_INITIAL_PASSWORD` and
`MARKETING_INITIAL_PASSWORD` in ignored `.env.local`, then run
`node --env-file=.env.local scripts/provision-staff-dev.mjs`. The script creates only
reserved example.com addresses and never prints passwords. Once created, these
same Supabase Auth accounts can sign in on localhost and the Vercel testing site.
Replace test addresses in Users & Roles with real staff emails, verify the email
links, and set strong passwords before the final public release. For real accounts, add
`/staff/reset/confirm` to Supabase Auth redirect URLs. The invite/recovery callback
accepts Supabase access-token fragments or token-hash links. Keep the existing
Supabase URL, publishable key, server-only secret key, and `SUPERADMIN_USER_ID` in
both local and Vercel environments; no separate staff session secret is needed.
The temporary Super Admin example.com address also works for Vercel testing; email
recovery cannot reach an example.com mailbox. Restore a real verified email in
Profile → Security before the final public release.

### Booking request backend

The public booking form posts to `/api/booking-requests`. Apply
`supabase/migrations/20261207000000_booking_requests.sql` to the Supabase project,
then set these environment variables in `.env.local` and in deployment settings:

```text
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
SUPABASE_SECRET_KEY=YOUR_SERVER_ONLY_SECRET_KEY
SUPERADMIN_USER_ID=YOUR_SUPER_ADMIN_AUTH_USER_ID
```

The secret key must remain server only. The table has row level security enabled
and grants no direct access to browser clients. Submitted bookings remain `pending`;
clinic staff must confirm the schedule. `/api/admin/booking-requests` checks a
verified Super Admin or Admin session before listing or changing requests. The
Appointments and Calendar screens read Supabase data; Overview, Reports, and parts
of patient appointment history still use browser-saved sample records. If the database or key is
unavailable, the public booking form shows an error and does not claim the request
was sent.

### Doctor profile editing

The Doctors admin page saves profile details, availability, additions, and removals
to Supabase. Portrait and optional homepage card image uploads go to the public
`doctor-images` storage bucket. Saved profiles appear on the public Doctors page
and homepage. The preview shows unsaved form changes before publishing.

### Doctor profile table

The Doctors table was created in the Aesthera Mère Supabase project and seeded with
the three public doctor profiles on December 7, 2026. For a new environment, apply
`supabase/migrations/20261207020000_doctor_profiles.sql` and then
`supabase/migrations/20261207030000_doctor_home_cards.sql` in the Supabase SQL
Editor. Seed the current public profiles with:

```bash
node --env-file=.env.local scripts/seed-doctor-profiles.mjs
```

The seed inserts only missing doctor IDs; it does not replace existing rows. Row level
security is enabled and browser roles have no table access. The public Doctors page
and homepage doctor cards read published profiles from Supabase on the server. The
admin editor saves through a server API restricted to Super Admin.
For a new environment, run `node --env-file=.env.local scripts/setup-doctor-storage.mjs`
to create the image bucket.

### Testimonials

The homepage and `/admin/testimonials` read from the `public.testimonials` table.
The admin editor saves review text, display name, optional detail and rating, featured
placement, and review status through `/api/admin/testimonials`. Only approved entries
appear on the homepage. Hiding or deleting a review removes it from the homepage.

For a new environment, apply
`supabase/migrations/20261209000000_testimonials.sql` in the Supabase SQL Editor,
then run `node --env-file=.env.local scripts/seed-testimonials.mjs` to add the eight
existing website reviews. The seed skips records already in the table. Row level
security is enabled and browser roles have no direct table access. Only Super Admin
and Marketing can edit approved testimonial content.

### Website content

The Content admin page edits the current FAQ, About copy, contact details, and
clinic hours in `public.site_content`. Published FAQ entries appear on `/faq`;
About copy appears on the homepage and `/about`; contact details and hours appear
on `/contact`, in the footer, and in consultation callouts. The website assistant
also reads the current FAQ, About story, contact details, and hours. Fixed public
sections stay published; FAQ entries can be added, moved to draft, or removed.

For a new environment, apply `supabase/migrations/20261209010000_site_content.sql`
and run `node --env-file=.env.local scripts/seed-content.mjs`. The seed inserts only
missing entries and preserves current website copy. Privacy Policy and Terms remain
structured public pages outside this editor. The old care and blog placeholders
have no public page and are no longer listed as publishable content.

### Treatment results

The Results migration was applied to the Aesthera Mère Supabase project on December
7, 2026. For a new environment, apply
`supabase/migrations/20261207040000_treatment_results.sql` in the Supabase SQL
Editor. It creates the Results table and inserts the seven treatment groups
already shown on the website. Each before and after photo uses its existing file
under `public/images/results/photos`; no photos are uploaded to Supabase.

The public Results gallery, matching homepage highlights, and admin Results list
read published groups from Supabase on the server. The first three combined-image
homepage highlights remain the existing website assets. For a new project, also run:

```bash
node --env-file=.env.local scripts/setup-result-storage.mjs
```

On `/admin/results` on the local site or `https://aesthera-mere.vercel.app`, adding,
editing, or removing a result saves to Supabase. Replacing a before or after photo
uploads it to the private `result-images` bucket. The public image route
serves an uploaded photo only while a published result references it. Existing website
photos stay under `public/images/results/photos`. Reload the public Results page to
see saved changes.

### Promotions editor

The Promotions table was created in the Aesthera Mère Supabase project and seeded
with the current website offers on December 7, 2026. For a new environment,
apply `supabase/migrations/20261207050000_promotions.sql`, then run:

```bash
node --env-file=.env.local scripts/seed-promotions.mjs
node --env-file=.env.local scripts/setup-promotion-storage.mjs
```

Apply `supabase/migrations/20261209020000_promotion_campaign.sql` for the
campaign hero shown above the public offers.

The seed inserts only missing offer IDs. Existing website photos stay in
`public/images/promotions`; newly selected photos are uploaded to the public
`promotion-images` Supabase Storage bucket. The public Promotions page and homepage
read published, current offers from Supabase. On `/admin/promotions` on the local site
or `https://aesthera-mere.vercel.app`, adding or editing a promotion, changing its picture,
activating or deactivating it, removing it, and editing the campaign hero save to Supabase. Reload a public page
to see the change. Removed offers are unpublished, so they no longer appear in admin
or on the public site.

The Promotions and Results write routes require both a same-origin request and a
verified Super Admin or Marketing session. Booking and patient data require Super
Admin or Admin. The password-only staff sign-in pages remain at `/admin/login` and
`/marketing/login`.
The "Official Treatment Packages" section below the offer cards is stored in
`promotion_packages`. Apply `supabase/migrations/20261209030000_promotion_packages.sql`
and run `node --env-file=.env.local --experimental-strip-types scripts/seed-promotion-packages.mjs`
in a new environment. The seed uses the existing public package names and prices
and preserves later edits. Admin package fields mirror the public categories,
treatment rows, session counts, and prices. The five older offers that were hidden
from the public page were archived in Supabase so they no longer appear in admin.

This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

### Treatments editor

The Treatments admin page saves treatment names, descriptions, prices, benefits, availability, and photos to `public.treatments`. Public treatment pages, homepage cards, booking options, and navigation read available records from Supabase. Existing category and collection descriptions remain the website reference. Uploaded treatment photos use the public `treatment-images` bucket; existing photos remain in `public/images/treatments`.

For a new Supabase project, apply `supabase/migrations/20261210000000_treatments.sql` in the SQL Editor, then run:

```bash
node --env-file=.env.local --experimental-strip-types scripts/seed-treatments.mjs
node --env-file=.env.local scripts/setup-treatment-storage.mjs
```

The seed inserts missing treatments only. Treatment editing requires a verified
Super Admin session.

### Clinic settings

The Settings page edits the same seven `site_content` records used by the public website: address, phone, regular and closed hours, and Facebook, Instagram, and TikTok links. These values appear on the Contact page, footer, consultation sections, and in the website assistant. The Content editor uses the same records, so edits from either page stay in sync after navigation or reload. The former browser-only clinic settings and booking policy fields were removed because they did not update any public page or booking rule.

## Getting Started

### Booking and scheduling

Website booking submits a pending Supabase `booking_requests` record. Staff confirm
the actual doctor, date, and time in Admin → Appointments; confirmation creates
an `appointments` record that appears in Admin → Calendar. Rescheduling,
completion, and cancellation update the appointment and request together.
The overview, header search, and reports also read the live records.

In Admin → Doctors → Availability, save working hours and check the verification
box to offer doctor-specific preferred times on the public form. Unverified
hours are not offered. Apply
`supabase/migrations/20261212050000_appointment_schedule_guards.sql` when
updating the connected database; it adds final database guards for verified
hours and past times.

`scripts/test-booking-workflow.mjs` runs disposable end-to-end checks against
localhost and Supabase with `BOOKING_WORKFLOW_TEST=1`. It refuses to run once
the notification table is installed, to avoid sending test email.

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
