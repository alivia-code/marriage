# Project Status

Last updated: 2026-11-19

This file is the running progress log for Make My Marriage. Add a concise entry whenever a major feature is completed. Preserve earlier entries and record validation and follow-up work where relevant.

## Completed Milestones

### 1. Initial project scaffold

- Status: Complete
- Commit: `29ad7d4` — Initial Next.js scaffold
- Delivered:
  - Next.js application structure with TypeScript and App Router.
  - Initial styling and landing-page shell.
  - Health endpoint and MongoDB connection foundation.
  - ESLint, TypeScript, and production build scripts.
  - Product, system, API, and database design documents preserved under `docs/`.
- Follow-up: Continue implementing features within the modular-monolith boundaries defined in `AGENTS.md`.

### 2. Wedding platform and homepage implementation

- Status: Complete for the current implementation milestone
- Commit: `b63d8f9` — Complete initial wedding platform implementation
- Delivered:
  - Public wedding homepage with editable draft content, templates, events, venue information, stories, songs, gallery selection, publishing, and hide controls.
  - Account registration, login, logout, Google OAuth flow, sessions, password recovery, and profile completion.
  - Wedding administration, partner invitations, guest and family management, event eligibility, invitations, RSVP handling, and RSVP summaries.
  - Private gallery links, moderated uploads, R2-backed image storage, and optional public gallery publishing.
  - Resend email integration and environment validation for external services.
  - Automated tests for password hashing, event eligibility, and website content validation.
- Validation: Tests, linting, type-checking, and production build passed before the commit was pushed to `origin/dev`.
- Follow-up: Configure production environment secrets and external service credentials outside Git before deployment; validate the deployed flows end to end.

### 3. One-time guest RSVP submission

- Status: Complete
- Date: 2026-11-19
- Delivered:
  - RSVP submission is locked atomically on the server after the first successful submission.
  - Guests must answer every invited guest and event before the submission can be locked.
  - Repeat submissions return a conflict and cannot alter saved responses.
  - The invitation homepage displays the submitted-and-locked state to guests.
- Follow-up: Add end-to-end tests against a test MongoDB deployment before production launch.

### 4. Public marketing landing page

- Status: Complete for the current implementation milestone
- Date: 2026-11-19
- Delivered:
  - Responsive Stitch-inspired public landing page at `/`.
  - Product introduction, feature overview, workflow steps, visual preview, final CTA, and footer navigation.
  - Real links into the existing sign-in, sign-up, and Google OAuth flows.
  - Mobile-friendly layout and accessible section navigation without changing dashboard or couple-site routes.
- Validation: Tests, linting, and type-checking passed; production build compiled successfully.
- Follow-up: Inspect the page in a browser at desktop, tablet, and mobile widths before deployment.

### 5. MongoDB Atlas connectivity repair

- Status: Complete for local development
- Date: 2026-11-19
- Delivered:
  - Diagnosed the failed default address-selection path between local Windows networking and MongoDB Atlas.
  - Configured the Mongoose connection to use IPv4 while retaining Atlas TLS verification.
  - Confirmed a read-only MongoDB ping to the `makemymarriage` database and a healthy application database endpoint.
- Validation: Health endpoint returned HTTP 200 with database status `connected`; tests, linting, type-checking, and production build passed.
- Follow-up: Verify registration, login, session persistence, and logout with an approved test account before production deployment.

### 6. Authentication and workspace browser test

- Status: Partially complete
- Date: 2026-11-20
- Delivered:
  - Added explicit server-side database-unavailable handling with a bounded connection-selection timeout.
  - Confirmed browser registration, automatic session creation, dashboard navigation, wedding setup, draft saving, website publishing, and guest creation using an isolated test profile.
  - Confirmed homepage Sign In and Sign Up navigation, authentication-page close navigation, and browser-side form validation.
- Validation: Browser registration returned HTTP 201 and authenticated account lookup returned HTTP 200; automated tests, linting, type-checking, and production build passed.
- Follow-up: Restore stable MongoDB Atlas network access, then complete browser checks for sign-in, logout, invitation approval, guest RSVP submission, song voting, gallery links, and venue/location updates.

### 7. Existing dashboard and wedding website stabilization

- Date: 2026-11-21
- Delivered: Shared server-compatible wedding monogram, invitation access independent of public visibility, grouped onboarding, clearer invitation and gallery controls, and bride/groom side classification.
- Delivered: Editable event-wise RSVPs, clearer RSVP totals, refreshed publication-dependent dashboard panels, and optional story photos from the existing approved gallery workflow.
- Validation: Lint, type checking, 12 tests, and production build passed. Brave smoke checks at 1280px and 390px covered the homepage, sign-in, and registration. The registration close link returned to the homepage. A read-only Atlas connection probe reproduced a TLS handshake failure.
- Follow-up: Verify published and draft rendering, onboarding persistence, RSVP updates, partner access, and R2 gallery/story photos using the existing test workspace once Atlas access is stable. Common and event gallery QR generation remains outstanding.

### 8. Final stabilization before the Stitch dashboard

- Delivered: Saved couple playlists now render in draft previews and published wedding sites. Mobile homepage headers retain both auth actions, and registration identifies a password mismatch beside the confirmation field.
- Validation: Lint, type checking, all 12 tests, and production build passed. Chromium checks covered playlist draft and publication separation, anonymous mobile refresh, header access at 320px and 390px, and password feedback with retained values.
- Regression checks: Verified guest song voting, partner Admin acceptance, invitation and gallery link revocation, public site hide and restore, and soft archiving on isolated QA records. Atlas confirmed playlist, vote, membership, and archive state.
- Follow-up: Manager role verification requires a supported Manager fixture. R2 credentials are needed for live story-photo and gallery upload checks. Google OAuth and Resend remain unconfigured locally.

### 9. Stitch dashboard Phase 1

- Delivered: Responsive wedding workspace with sidebar navigation, a wedding overview, and shortcuts to existing guest, ceremony, RSVP, website, gallery, and partner workflows.
- Data: The Admin overview reads wedding-scoped guest, family, invitation, RSVP, event, and gallery counts from MongoDB. Ceremony drafts now accept blank optional details, in line with API validation.
- Validation: Lint, type checking, all 13 tests, and the production build passed. Chromium verified desktop and mobile navigation, guest and ceremony persistence, sign-out, and denial of anonymous and cross-wedding overview access.
- Follow-up: Build the deferred planning modules in later phases. Manager capabilities and external-provider workflows retain their existing scope.

### 10. Stitch wedding onboarding and overview

- Delivered: Four-field wedding setup with a live invitation preview and a draft that can be saved in the current tab. Creating a wedding opens a dedicated overview with the saved details, countdown, and links to the workspace, editing, and private website preview.
- Integration: Reused the existing wedding and session APIs. Prevented login and registration submissions before the client is ready, and set both forms to POST so a native submission keeps credentials out of the URL.
- Validation: Chromium verified registration, field validation, draft recovery, wedding creation, saved details after refresh and editing, private preview, navigation, and sign-out with isolated Atlas data. Layout checks covered desktop and mobile.
- Stitch follow-up: Restored the original Overview portrait from the approved project and aligned both screens' spacing, typography, and photo framing with the approved designs.

### 11. Wedding website preview and theme layout

- Delivered: Aligned photo layouts, typography, navigation, gallery cards, and overlays across the four wedding website themes.
- Data: Preview and published pages share guest-visible event and photo rules. Preview reads the saved draft and the public site reads the published snapshot.
- Validation: Chromium verified preview and published layout parity at five widths, draft isolation, and guest-facing controls on an isolated QA wedding. Lint, type checking, 13 tests, and the production build passed.
- Follow-up: Repeat uploaded-photo delivery checks when R2 credentials are available.

### 12. Events & Calendar

- Delivered: Added the Stitch celebration schedule with month navigation, date filtering, and event creation, editing, and deletion. Connected the dashboard shortcut and Website Builder to the calendar.
- Data: Event changes save directly to the wedding draft. Website edits preserve the schedule, and published events update on republish.
- Validation: Chromium verified event persistence, desktop and mobile navigation, date filtering, and draft and publication separation on an isolated QA wedding. Concurrent additions respected the existing 30-event limit. Lint, type checking, 13 tests, and the production build passed.

### 13. Resend transactional email

- Delivered: Guest invitation emails use private recipient batches, bounded retries, and idempotency keys. Password recovery sends one-time links while returning the same response for matching and unknown accounts.
- Configuration: Set a verified Resend sender, a domain-restricted sending key, and the public HTTPS application origin. Keep delivery credentials in the runtime environment.
- Validation: Production API checks used a local Resend stub and isolated Atlas records to verify link origins, retries, reset token reuse protection, and editable RSVP persistence. All 13 tests, lint, type checking and the build passed.
- Follow-up: Verify inbox delivery on the configured sending domain.

### 14. Guest wedding website and RSVP redesign

- Delivered the homepage-inspired invitation cover, unsealing flow, and redesigned guest website through the shared preview and publication renderer.
- Reworked RSVP cards around the assigned guest and event details, with readable dates, accessible attendance controls, and a retry option when choices fail to load.
- Verified preview and publication parity, draft separation, custom photos and content, navigation, and gallery viewing in Chromium at 1440px and 390px.
- Verified that desktop acceptance and mobile decline persist across reloads, unassigned events cannot receive responses, and revoked links return 404. Lint, type checking, 13 tests, and the production build passed.

### 15. Admin and Manager collaboration

- Admins can invite members by email or secure link, review roles and invitation status, revoke pending invitations, and remove access. Acceptance requires the invited email and preserves the return link through sign-in or registration.
- Managers can use the existing event, guest, invitation preparation, and RSVP tools. Membership operations, invitation approval, and publishing require Admin access.
- Member removal and invite acceptance serialize per wedding to protect the last Admin and safely restore previously removed memberships.
- Verified both roles in Chromium at 1440px and 390px with isolated Atlas records, including account switching, access denial, revocation, removal, and concurrent Admin removal. The email workflow used a local Resend stub.

### 16. Workspace invitation responses

- Invitees can accept or decline from the same email link after signing in with the invited address. Declining requires confirmation, records the decision for Admins, and invalidates the link.
- Verified both decisions in Chromium at 1440px and 390px with isolated Atlas records and a Resend stub. Covered canceled confirmation, wrong-account and cross-origin attempts, link reuse, and simultaneous acceptance and decline.

### 17. Guests and invitation workflow

- Connected guest and family records to event selection and invitation preparation. Family choices remain the default, individual overrides are explicit, and family invitations show only events eligible for every member.
- Added recipient details, delivery status, Admin approval and link sharing controls. Admins can replace an unused approved link after leaving the page.
- Verified the Manager and Admin workflow in desktop and mobile Chromium using isolated Atlas data. Covered assignment persistence, link replacement, clipboard sharing, a stubbed Resend batch, and a guest RSVP through the approved link. Lint, typecheck, 13 tests, and the production build passed.

### 18. Approved invitation email recipients

- Admins review the exact email addresses before approval. Address changes, including changes restored to the previous value, require fresh approval before email delivery.
- The backend sends the approved addresses and serializes address edits with active delivery. Existing invitation links stay valid until explicitly replaced or revoked.
- Verified stale approvals, concurrent delivery, reapproval, and legacy links against isolated Atlas records with a Resend stub. The staged production build and all 16 tests passed.

### 19. Wedding Tasks & Checklist

- Admins and Managers can add, edit, delete, complete, and reopen wedding tasks from the dashboard. Tasks use a plain-text assignee name and can include a due date and a linked event.
- Task APIs and MongoDB records are scoped by wedding. If a linked event leaves the schedule, its task remains in the checklist.
- Verified Admin and Manager workflows in desktop and mobile Chromium with isolated Atlas records, including persistence, validation, and signed-out and cross-wedding access denial. Lint, typecheck, all 16 tests, and the production build passed.

### 20. Wedding Budget & Expenses

- Admins and Managers can set the wedding budget and add, edit, or delete paid and unpaid expenses. The dashboard shows the budget, recorded expenses, paid amount, and remaining budget after all expenses.
- Budget and expense amounts persist in MongoDB as whole paise. Access and expense updates are scoped to the wedding.
- Verified desktop Admin and mobile Manager workflows, persistence, and signed-out and cross-wedding access denial in Chromium against isolated Atlas records. Lint, typecheck, all 19 tests, and the production build passed.

### 21. Event details and directions

- The Events & Calendar editor collects start and end times, separate venue details, dress code, instructions, and an optional Google Maps link. Older events with no end time can still be edited and exported to a calendar.
- The dashboard, guest invitations, and shared preview and published site display the saved event details. Guest pages still use published content, and private events retain their existing access rules.
- Verified desktop Admin creation, mobile Manager editing, legacy records, preview and publication, and RSVP persistence in Chromium with isolated Atlas data. Lint, typecheck, all 21 tests, and the production build passed.

### 22. Checklist progress and priorities

- Tasks and Checklist now shows completion progress and All, To Do, and Completed filters. Task cards and forms use the dashboard’s burgundy and ivory palette and stack on phones.
- Admins and Managers can add a description and set High, Normal, or Low priority using the existing task API. Older task records display Normal priority.
- Verified desktop Admin and mobile Manager workflows in Chromium with isolated Atlas records, including legacy defaults, persistence, filters, progress, and access denial. Lint, typecheck, all 23 tests, and the production build passed.

### 23. Guest headcounts and RSVP planning

- Planners can add a named guest or party, set the allowed headcount, and select published events from one form. Existing family groups and Admin approval remain available.
- New invitations keep their original per-guest allowance. Guests can update the number attending each invited event. Older links keep one place per named guest.
- Guest and invitation cards show allowances, and RSVP summaries distinguish replies from people attending. Verified desktop and mobile Chromium workflows, persisted headcounts, legacy links, and permission and event-scope checks. Lint, typecheck, all 26 tests, and the production build passed.

### 24. Gallery and Cloudflare R2 retired

- Removed private and public Gallery pages, upload and moderation APIs, dashboard controls, storage configuration, and the S3 client dependency.
- Older website drafts and publications retain independent artwork. Retired upload references are skipped so stories, events, themes, and RSVPs still work. Existing database records and stored objects were left in place.
- Verified retired routes return 404 and legacy drafts, publishing, theme switching, and mobile RSVPs work in Chromium with isolated Atlas records. Lint, typecheck, all 28 tests, and the production build passed.

### 25. Stitch wedding website design

- The Builder preview, published wedding website, and personalized invitation now share the illustrated Stitch layout across all four themes.
- Couple cards use monograms and saved names. Saved artwork, story, ceremony details, directions, and playlists use the existing wedding content. RSVP remains available only through the personalized invitation.
- Chromium verified desktop and mobile layouts, all four themes, draft and published content parity, and RSVP persistence using isolated QA data. Lint, typecheck, all 28 tests, and the production build passed.

### 26. Google OAuth account linking

- Existing accounts with third-party email addresses require their Make My Marriage password before linking a new Google identity. The short-lived confirmation is scoped to the matching account and retains the workspace invitation return path.
- Previously linked Google accounts, new account phone completion, and existing roles and sessions are preserved. Google sign-in appears only when both client credentials are configured.
- Route regression tests cover successful linking, rejected proof, concurrent account changes, Google-hosted emails, and invitation redirects. Live Google verification requires a configured OAuth client and matching application origin.

### 27. WhatsApp guest invitation sharing

- Admins can open WhatsApp with a personalized message and the active invitation link after approval. WhatsApp lets the Admin choose the contact and send the message.
- Sharing uses the existing secure link and leaves email delivery, RSVP, replacement, and revocation on their existing paths.
- Fixed a transaction option that prevented Admins from replacing an approved link. Desktop and mobile Chromium verified the WhatsApp message, Admin and Manager permissions, link replacement and revocation, and RSVP persistence. Lint, typecheck, 43 tests, and the production build passed.

### 28. Wedding event livestream links

- Admins and Managers can add, edit, or remove an optional YouTube livestream link in Events & Calendar. The event editor accepts HTTPS links for a specific video and saves the canonical YouTube watch URL.
- Draft previews and published wedding sites show a Watch Live action on events with a link. Changes follow the existing publish and event visibility rules.
- Verified Admin creation, Manager editing and removal, URL validation, persistence, and draft and published separation in desktop and mobile Chromium. Lint, typecheck, all 45 tests, and the production build passed.

### 29. Invitation reuse and password recovery

- Admins can verify and reuse an active invitation URL from the original email or a saved copy after reloading the dashboard. Verification matches the stored token hash and leaves the original link active.
- Password recovery from Google account linking carries the validated workspace invitation path in the reset email and uses it after a successful reset.
- Regression tests cover token matching, Admin access, and safe reset destinations. Chromium verified post-email link reuse after reload, RSVP, and revocation with a Resend stub. Lint, typecheck, all 47 tests, and the production build passed.

### 30. Daily wedding task reminders

- Admins and Managers can opt in to email reminders in Tasks & Checklist. Pending tasks due today or tomorrow go to their creator, or the wedding owner if the creator is unavailable. Free-text assignees remain display-only.
- A protected Vercel cron checks daily at 9:00 a.m. IST. Production requires `CRON_SECRET`, the existing Resend configuration, and the app’s HTTPS origin.
- Chromium verified independent Admin and Manager preferences after reload and free-text task creation. Automated tests covered unauthorized cron requests, date boundaries, routing, and duplicate claims with stubbed delivery. Lint, typecheck, all 50 tests, and the production build passed.
- Email ownership is checked at opt-in and delivery. Password reset verifies the address that received the link, and authoritative Google sign-in verifies its matching account address. Existing preferences stay saved while verification is pending.
- An atomic MongoDB claim and a task-and-due-date Resend key prevent duplicate sends. A definite rejection releases the claim for a later eligible run. Uncertain delivery keeps the claim.
- Verified the password-reset and reminder opt-in journey in mobile Chromium with an isolated account and a mail stub. Lint, typecheck, all 51 tests, and the production build passed.

### 31. Phone-only account recovery

- Phone-only signups receive a one-time recovery code to save securely. Existing phone-only accounts can generate or replace a code after confirming their password.
- Password recovery uses the mobile number and code. The server stores only a hash, limits attempts, and atomically replaces the used code and revokes existing sessions on reset. Email recovery remains available.
- Regression tests cover issuance, password confirmation, concurrent resets, session revocation, and per-phone throttling across IP addresses. No SMS provider or new deployment configuration is required.
- Verified mobile signup and reset, desktop code replacement, and old session revocation in Chromium against Atlas with one isolated QA account. Lint, typecheck, all 55 tests, and the production build passed.

### 32. Wedding onboarding personalization

- Wedding Details leads to an optional personalization step and a completion screen with private preview and dashboard links. Admins can resume setup or edit personalization from Wedding Details.
- The draft stores one couple photo and one portrait per partner, plus optional story and profile text. Photos are size-limited and re-encoded before storage. Publishing snapshots the draft for all four themes and preserves the existing invitation access rules.
- No storage service configuration is required. Older weddings retain their content and can add personalization through Wedding Details.
- Chromium with isolated Atlas weddings verified mobile and desktop setup, all three photo slots, refresh recovery, skipping, editing, all four themes, and draft/published separation. Lint, typecheck, 59 tests, and the production build passed.

### 33. Website Builder and guest website polish

- The Builder organizes cover, theme, story, couple profiles, and guest details into four sections. Admins can manage all three draft photos, save and preview edits, and publish through a single set of actions.
- The guest website restores Stitch’s event card grid, improves portrait and story readability, and preserves the full cover image inside the frame. Draft preview opens directly to the website, while guest invitation covers retain the unseal interaction.
- The dashboard uses locally served icons, keeps mobile actions on one row, and makes the active Events & Calendar link visible. Existing invitation and publication permissions apply.
- Chromium verified the Builder and draft/published layouts at desktop, tablet and mobile widths, all four themes, upload and editing persistence, and guest RSVP and song voting. Lint, typecheck, 61 tests, and the production build passed.

### 34. Invitation access and wedding details

- Admin-created guest invitations are ready to share with secure links and bound email recipients. Manager submissions still require review, and changed addresses require fresh approval before email delivery.
- New guest records and contact edits require an email and international mobile number. Wedding setup requires a date, city and main venue. Each ceremony has its own date, time and venue.
- Guests see the published theme and the events on their valid invitation. The public page and API carry no event itinerary. Private Admin preview shows the full draft schedule.
- Meet the Couple uses square portraits and preserves valid text from older partial personalization records.
- Chromium verified role-based invitation creation, both contact fields, legacy guest edits, event restrictions in pages and APIs, RSVP, voting, revocation, and all four themes at desktop and mobile sizes. Private previews opened without hydration errors. Email delivery used a local stub. Lint, typecheck, 63 tests, and the production build passed.

### 35. Shared couple photo and reminder pause

- Wedding Details supports an optional couple photo during setup and editing. Wedding Overview and the website draft use the same saved photo. Published photos update only on publish.
- Tasks & Checklist hides the reminder preference, and the scheduled sender is paused in this version. Existing task data and reminder preferences are preserved.
- Chromium verified photo upload, replacement, removal, refresh, Overview fallback, publication separation, and task completion. The reminder regression checks that authorized cron calls perform no wedding queries.

### 36. Production security hardening

- Google sign-in requires mailbox verification and password confirmation before linking an existing password account. Email recovery retires old passwords and sessions and removes legacy Google links when ownership evidence is missing. Workspace invitation responses require a verified address.
- Signup, login, and password recovery use independent account and IP limits. Unexpected API logs omit raw errors, and health checks ping MongoDB on every request.
- Regression tests cover account collisions, stale sessions, throttling, log redaction, and lost database connectivity. Production backups, OAuth, and Resend settings still need verification in their provider consoles.

### 37. Make My Marriage V1 release

- Includes wedding personalization and shared couple photos, Website Builder and guest UI refinements, invitation and guest validation updates, the task reminder pause, and production security fixes.
- Reuses passing desktop and mobile Chromium QA, 74 tests, lint, typecheck, and the production build. Two local production-mode health checks against Atlas returned HTTP 200 and the reminder endpoint confirmed the pause.
- After release, verify the deployed revision and live health, exercise Google OAuth and Resend with a test mailbox, test an Atlas backup restore, and confirm hosted logs redact invitation and reset tokens.

## Upcoming Milestones

Add new major features here as they are completed, then move each completed item into `Completed Milestones` with its commit, scope, validation, and follow-up notes.
