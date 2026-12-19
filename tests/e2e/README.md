# Public website module tests

## Marketing Login, Access Control and Results

`marketing-scoped.spec.ts` covers only the Marketing sheet's MK-LOG, MK-ACC and MK-RES
cases, on desktop and mobile. Set `MARKETING_FUNCTIONAL_TEST=1`, `MARKETING_E2E_PASSWORD`
and the deployment origin in `PLAYWRIGHT_BASE_URL`; run it with the existing ignored
Supabase environment using the same Node command as the Admin suites below. Results
fixtures use plain generated images and unique titles. Only those fixture IDs and image
folders are cleaned up. The suite deliberately checks draft-image loading and removal
after refreshing; failures should be recorded rather than treated as successful saves.
No other Marketing module is edited. Screenshots, traces and video are disabled.

## Admin checks

`admin.spec.ts` covers signed-out redirects, required password and visibility controls,
protected API access, authenticated module smoke checks, role restrictions, session
persistence and logout on desktop and mobile. Set `PLAYWRIGHT_BASE_URL` to the deployment
origin and `ADMIN_E2E_PASSWORD` in your ignored `.env.local`, then run:

```powershell
$env:PLAYWRIGHT_BASE_URL = 'https://aesthera-mere.vercel.app'
node --env-file=.env.local node_modules/@playwright/test/cli.js test admin.spec.ts
```

Authenticated cases skip explicitly without the credential. These are read-only smoke
checks: they do not confirm/reject bookings, reschedule, edit patients, upload photos or
reset passwords. Screenshots, traces and video are disabled for admin tests to avoid
recording credentials or patient content. Existing UAT IDs are reused where applicable;
AD-LOG-004 and AD-ACC-003 cover additional login controls and signed-out redirects.

`admin-functions.spec.ts` tests the Admin Google Sheet cases using disposable bookings
and patients. It checks saved changes, overlapping appointments, released time slots,
patient search/history/editing, dashboard counts, calendar views, avatar upload and
reset-link protection. Booking fixtures are inserted directly so they do not send public
booking messages. Browser actions and authenticated APIs exercise the deployed app;
the conflict check calls the scheduling API directly. Cleanup deletes only fixture IDs
and their related read markers, and restores the original profile photo. Audit entries
from these actions remain. Full emailed password recovery is not tested because the
test account has no working recovery mailbox. Admin display names are read-only.

Only run these tests against a database where disposable records are authorized:

```powershell
$env:PLAYWRIGHT_BASE_URL = 'https://aesthera-mere.vercel.app'
$env:ADMIN_FUNCTIONAL_TEST = '1'
node --env-file=.env.local node_modules/@playwright/test/cli.js test admin-functions.spec.ts admin.spec.ts
```

The functional suite also needs the existing Supabase URL and server key in the ignored
environment file. It skips by default. Credentials and patient content are not recorded
in screenshots or traces. Results should be logged in plain language against the UAT ID;
unavailable prerequisites must be recorded as blocked, not passed.

`admin-extra.spec.ts` adds confirmed appointment cancellation, completion and no-show;
patient creation, archiving, required-name validation, booking links, concern photos,
discarded edits, save failures and stale edits; invalid photo uploads; and doctor hours
and leave enforcement. Run it with the same environment and `ADMIN_FUNCTIONAL_TEST=1`.
The availability cases temporarily save a future schedule change through the authenticated
API, check it on the screen and attempt an unavailable booking, then restore the original
availability. The save-error case deliberately intercepts a failed response; the stale-edit
case uses two real edits. Concern photos use a plain generated image and are removed from
storage together with their disposable patient records. Screenshot cells may remain blank.

Start the local website with `npm run dev`, then run `npm run test:e2e`.
Chrome must be installed. Set `PLAYWRIGHT_BASE_URL` to test a different local port.
Open the saved report with `npm run test:e2e:report`.

Run `npx playwright test client-pages` for Doctors, Results, Promos, homepage reviews and About. These checks use simple UAT descriptions and save screenshots in `test-results/evidence`. They check the pages and booking forms without sending bookings. Review approval, saved prices, doctor leave dates and the clinic story are not independently checked against admin records.

Run `npx playwright test client-features` for FAQ search and answers, Contact links and map permission, booking form controls and preview, assistant replies, Privacy/Terms, and dragging the Results slider. Booking success, unavailable times and service failures use intercepted responses; they do not create or verify a real appointment. Assistant checks use the live local API with generic questions. Mouse dragging is checked separately from keyboard slider controls.

The suite runs homepage and treatments scenarios at desktop (1440×1000) and mobile (390×844) sizes. Existing Client UAT IDs CL-HOM-001, CL-HOM-002, CL-TRT-001 and CL-TRT-002 appear in test names. Additional checks cover booking modal dismissal, horizontal overflow and JavaScript page errors. Screenshots are retained for every test; featured sections and the sampled treatment detail have separate screenshot attachments.

Tests use live published Supabase content through localhost. They do not change content or submit appointment requests. Treatment detail coverage samples the first collection's first treatment; price presence and booking preselection are checked, but prices are not independently reconciled with database records. Navigation links are checked for successful HTTP responses; visual design remains a manual review. Reports and screenshots are local and ignored by Git.

Staff login tests use ADMIN_E2E_PASSWORD / MARKETING_E2E_PASSWORD. Both staff login screens require only a password for the single active account in each role.
