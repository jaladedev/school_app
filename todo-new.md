# school_app: open items (as of 22 Oct 2026)

## Ship what is built (nothing below is committed or deployed yet)

- [ ] Apply `school_app_ci_sql_r2.zip` (or `ci-sql-r2.patch`), run `npm install` to refresh the lockfile, commit.
- [ ] First push: watch the new CI jobs. The `docker-smoke` and `publish-image` steps have never run on GitHub; only the local standalone version of the smoke test has (23/23).
- [x] Fix `format:check`: `load-test/k6-pages.js` and `load-test/k6-realtime-ramp.js` fail `prettier --check` (from the last pulled commit; run `prettier --write` on them).
- [ ] Set the new required variables in every school's env file: `R2_ENDPOINT`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `SCHOOL_SLUG`, `IMPERSONATION_SIGNING_SECRET` (`openssl rand -hex 32`). The app will not start without them, including the current staging deploy.

## Licensing

- [ ] Seed a trial licence row on the live `school` project with `set_license` (needs: trial length, grace days, student cap, add-ons). No row exists, so nothing is restricted yet.
- [ ] After any migration that adds a table: re-run `apply_license_feature_gate()`, `apply_license_rpc_guards()` and `apply_readonly_write_gate()`.
- [ ] Bulk email is enforced in the app only; `send_fee_reminders` is treated as core fee work.
- [ ] Confirm the active-student count definition (active students in non-archived classes).

## Files on R2

- [ ] Rehearse `deploy/r2-migration.md` on a scratch bucket, then move the staging school's files (rclone copy, compare counts and sizes, switch, copy again to catch uploads made during the cut-over).
- [ ] Test R2 against a real bucket: upload, delete, signed links opening in the browser, and `next/image` loading a signed student photo (host pattern `**.r2.cloudflarestorage.com`).
- [ ] Delete the old Supabase Storage buckets only after the retention period.

## Read-only support sessions (migration is live on `school`; app code is not)

- [ ] On staging, check that `generateLink` (magiclink) plus `verifyOtp` creates a session.
- [ ] Check GoTrue accepts `platform-support@support.invalid`; if not, change `SUPPORT_VIEWER_EMAIL` in `lib/actions/supportViewer.ts`.
- [ ] Check `app_metadata.read_only` reaches the access token: as the support user, an insert should fail with a row-level security error.
- [ ] Decide: should the school's admins be able to deactivate the support account? Today it is reactivated on every session.
- [x] The login page now shows a message for `?reason=support-session-ended` (and `deactivated`).
- [ ] Audit `view` entries mean "opened or prefetched" (Next.js hides prefetch signals from middleware); decide whether that wording needs to reach the schools.
- [x] Control plane: build link signing with `lib/impersonation.ts` (`signImpersonationToken`). Done in the control plane (`lib/impersonation.ts`, `lib/actions/support.ts`).

## Containers and deploy

- [x] `/api/health?deep=1` checks the database and `school_license`, and the response reports `SCHOOL_SLUG`, so a mismatched env file is caught.
- [ ] Make the new CI jobs (`sql-tests`, `docker-smoke`) required checks on `main`.
- [x] `TELEGRAM_BOT_TOKEN` is used (`lib/telegram.ts`). It is optional and read directly, like `RESEND_API_KEY`, so it is deliberately not validated in `env.server.ts`.

## Later (from the plan)

- [ ] Control-plane dashboard.

## Whiteboard lessons (as of 28 Nov 2026)

- [x] Primary 4, First Term, Weeks 6–10 (45 lessons, 9 subjects each), manifest and `public/index.html` updated.
- [x] Fixed the start screen on Primary 4 Weeks 2–5 that said "Week 1" on every lesson.
- [ ] Have a Yoruba speaker check the Yoruba text in the new lessons (idioms, market phrases, family words, transport words, day names).
- [x] Primary 4 Weeks 1–5: removed the scene titles that were drawn twice (211 repeated text elements).
- [ ] Add the three missing subjects (Basic Digital Literacy, Pre-Vocational Studies, French) for Primary 1, 2 and 4.
- [x] Primary 3, First Term, Weeks 1–10 (90 lessons).
- [x] Primary 5, First Term, Weeks 1–10 (90 lessons, 9 subjects each), manifest and picker updated.
- [x] `public/index.html` now lists every class (Primary 1–6), built from `manifest.json`; it had dropped Primary 1, 2 and 4.
- [ ] Have a Yoruba speaker check the Yoruba text in the Primary 5 and 6 lessons (numbers, days, months, proverbs, idioms, market phrases, family and transport words). Primary 6 adds the numbers 200 to 1000.
- [x] Primary 6, First Term, Weeks 1–10 (90 lessons, 9 subjects each).
- [ ] Add the three missing subjects for Primary 3, 5 and 6 as well.
