# Deploy and database log

This file is the history: every deploy and every database change, each with its rollback line.
It lives in the repo so it survives a sandbox reset. The working copy the build agent writes to is
/workspace/QUEUE.md on the build box; the two are kept in step.


Rollback for every web deploy is the same shape: put back the previous sw cache names and
the previous `?v=` in index.html (old chunk files stay served, nothing is deleted), then
reload twice so the new service worker takes over.

## v209 — 15 Dec 2026, ~11:05 EET (item 5 step 1 — claim injector defect fix)
Change: new file assets/claim-v209.js, the same guarded injector as v208 with the success line gated on
the call result. «وصلنا طلبك، هنرجعلك.» is shown only after the RPC returns ok; any failure (thrown fetch,
non-2xx, or {"ok":false}) leaves the button in place, re-enabled, and sets «مقدرناش نسجّل طلبك، جرّب تاني.».
It still fires only on the exact «الرقم ده متسجل قبل كده» text and still disables the button on the first tap.
Deploy: assets/claim-v209.js committed, sw.js to qlms-shell-v209 / qlms-assets-v209, index.html to ?v=209
with the script tag pointing at claim-v209.js, assets-list.json updated. claim-v208.js stays served.
Verified live (15 Dec, cloud browser, registration_open briefly true on the test academy only):
- success path: register page, submit with 01000000000 -> «الرقم ده متسجل قبل كده، جرّب تدخل بيه», the
  «الرقم ده بتاعي» button appears, one tap -> «وصلنا طلبك، هنرجعلك.» and the button is gone; the DB then
  held exactly one claim row, +201000000000.
- failure path: same page with the RPC request blocked at the network layer, one tap ->
  «مقدرناش نسجّل طلبك، جرّب تاني.», the button still present and re-enabled (disabled = false), and no
  extra row was written (claim count stayed 1).
Cleanup: registration_open = false and signup_verify = false on the test academy again; the one claim row
deleted (returned phone +201000000000). registration_requests now holds 3 rows, all on the REAL academy
(58c51a38-…), pre-existing pending signups — untouched, not mine, not deleted.
Rollback: sw.js back to qlms-shell-v208 / qlms-assets-v208, index.html back to ?v=208 with the script tag
pointing at assets/claim-v208.js, assets-list.json back to its v208 value. No DB change to undo.

## DB change — 14 Dec 2026, ~12:18 EET (item 5 step 2: signup notification)
Created public.notify_signup() (security definer, fixed search_path) and trigger trg_notify_signup
after insert on registration_requests for each row when (new.source = 'public_signup'). The function
inserts one notification per admin membership of that academy: title 'تسجيل جديد', body
'<name> - <phone>', link 'requests'.
Noise rule: only public_signup rows notify (claims never do), and the signup itself refuses a phone
that already has an account, so one number cannot produce repeat notifications. Notifications go only
to the admins of the academy the signup belongs to, so test-academy signups never reach another
academy's admins.
Verified: a public_signup row inserted on the test academy produced one notification per admin (3
admins, 3 rows, correct body); a claim row produced none. All test rows and notifications deleted;
notifications with that body count 0 and registration_requests is empty.
Rollback: drop trigger trg_notify_signup on registration_requests; drop function public.notify_signup();

## v208 — 14 Dec 2026, ~12:13 EET (item 5 step 1 — injector version, committed)
Change: new file assets/claim-v208.js, a small guarded injector loaded from index.html. It watches the
signup page for the «الرقم ده متسجل قبل كده» error, appends one «الرقم ده بتاعي» button under it, and on
tap calls public_claim_phone with the slug from the URL and the phone from the رقم التليفون field, then
replaces the message with «وصلنا طلبك، هنرجعلك.» and removes the button. It fires only on that exact
error text, the button disables itself on the first tap, and the server writes one claim per phone.
sw.js to qlms-shell-v208 / qlms-assets-v208, index.html to ?v=208 with the script tag, assets-list
updated. The earlier JSX patch in extras-v207.js is inert and stays as it was.
Verified locally against the real signup form with registration temporarily open on the test academy:
submit with 01000000000 returned {"ok":false,"error":"phone_has_account"}, the button appeared, one tap
wrote exactly one claim row (+201000000000) and showed «وصلنا طلبك، هنرجعلك.» with the button gone; two
further calls to the function added no rows. Registration closed again, claim row deleted, nothing left.
Verified on the live site too, once Pages caught up (sw v208, index.html loading the injector): submit
with 01000000000 -> phone_has_account, button appeared, one tap wrote one claim row and swapped the
message to «وصلنا طلبك، هنرجعلك.» with the button gone. Registration closed again and the row deleted.
Rollback: sw.js back to qlms-shell-v207 / qlms-assets-v207, index.html back to ?v=207 without the
script tag, assets-list.json without claim-v208.js. The injector file can stay, unused.

## v207 — 14 Dec 2026, ~11:59 EET (item 5 step 1, page half — deployed but NOT working)
Change: assets/extras-v155.js -> extras-v207.js with a claim button on the signup form: when
public_signup answers phone_has_account the page sets a flag and renders «الرقم ده بتاعي», which calls
public_claim_phone and then shows «وصلنا طلبك، هنرجعلك.» Entry renamed index-v207.js, sw to
qlms-shell-v207 / qlms-assets-v207, index.html to ?v=207, assets-list.json updated.
Verified live: sw v207, index.html points at index-v207.js, extras-v207.js and index-v207.js are
byte-identical to the local files, and the register page loads for the test academy.
NOT working yet: with registration temporarily open on the test academy (reverted afterwards) and a
submit using an existing number (01000000000), the page showed «الرقم ده متسجل قبل كده، جرّب تدخل بيه»
but no claim button. The deployed bundle does contain the button and the flag; the flag is not set at
render time, so something in the patch does not take effect. Needs fixing next.
Side effects cleaned: registration_open back to false, the one test account created during the first
attempt (profile 933f9429, its membership and its public_signup request) deleted, no rows left.
Rollback: sw.js back to qlms-shell-v206 / qlms-assets-v206, index.html back to index-v203.js?v=206,
assets-list.json back to the v206 list.

## DB change — 14 Dec 2026, ~11:51 EET (item 5, step 1, server side only)
Created public.public_claim_phone(p_slug text, p_phone text): security definer, search_path=public,
inserts one row into registration_requests (status new, source 'claim', note 'owner claim') for the
academy whose public_slug matches, only when the phone has more than 9 digits, and relies on the
table's existing reg_req_unique_phone constraint (on conflict do nothing) so one phone files one
claim. Granted to anon and authenticated; public revoked.
Tested on the test academy (slug a505617848a8) with synthetic numbers: first call inserted one row,
repeat calls and the +20 form of the same number inserted nothing, '12' inserted nothing, an unknown
slug inserted nothing, and every call returned the same 204 so nothing about the account leaks. The
probe rows were deleted afterwards and registration_requests is empty again.
No page calls it yet: the signup form still needs the button (next).
Rollback: drop function public.public_claim_phone(text, text);

## v206 — 14 Dec 2026, ~11:42 EET
Change: /daily-messages.html hides the WhatsApp button when the profile has no phone or the number
cannot be normalised, so nobody taps a button that lands in a dead end. نسخ stays on every row.
sw.js cache names to qlms-shell-v206 / qlms-assets-v206; index.html to ?v=206.
Verified against the live page: local 01286989162 -> 201286989162 with our text as draft; +20 and 20
forms -> 201286989162 with an empty draft; unreadable 1286989162 -> no button; empty phone -> no
button; نسخ present on all five rows. Raw repo file byte-identical to the tested local file.
Rollback: sw.js back to qlms-shell-v205 / qlms-assets-v205, index.html back to ?v=205, and
daily-messages.html to the previous revision.

## v205 — 14 Dec 2026, ~11:38 EET
Change: /daily-messages.html WhatsApp button fixed twice over. (1) The draft now carries our own
words only: an inbound row opens WhatsApp with the number prefilled and an empty draft, and a
complaint never prefills its text, so nothing shared by default. (2) Numbers are normalised to
international before building the link: leading 0 becomes 20 + the rest, 20 and +20 stay, and a
number that cannot be read confidently opens WhatsApp with no recipient instead of a wrong one.
sw.js cache names to qlms-shell-v205 / qlms-assets-v205; index.html to ?v=205.
Verified: committed the three files through the GitHub file editor; the raw repo file is
byte-identical to the local one; the live site serves sw v205, ?v=205 and the page with the new
code. Behaviour checked against the live page with synthetic numbers: local 01286989162 ->
201286989162, +201286989162 -> 201286989162, 20... -> 201286989162, 0020... -> 201286989162,
unreadable 1286989162 -> no recipient. Inbound rows gave an empty draft, outbound rows gave our
own text, and a complaint gave an empty draft both ways.
Rollback: set sw.js back to qlms-shell-v204 / qlms-assets-v204 and index.html back to ?v=204;
restore daily-messages.html from the previous revision in the file history.

---

## v204b — 14 Dec 2026, ~10:20 EET
Change: the «📨 رسائل النهارده» menu injector in `assets/lib-v155.js` matched its anchor row by
plain substring on the label; the real labels carry emoji prefixes, so the match failed on
some rows. Matching changed to the regex `/الحصص|الطلاب|الحضور والغياب/`.
Verified: committed to `assets/lib-v155.js` through the GitHub file editor and confirmed in
the repo; not re-verified in a browser after the fix (the menu item itself was verified
visually for supervisor/admin and its absence for teacher before this tweak).
Rollback: restore the previous injector block in `assets/lib-v155.js` (the version that used
the substring test) via the GitHub file editor; no sw or index.html change is involved.

## v204 — 14 Dec 2026, ~10:10 EET
Change: new page `/daily-messages.html` (lists the signed-in person's messages for today with
copy and a free `wa.me` handoff) plus the «📨 رسائل النهارده» item cloned into the app menu for
supervisor and admin, appended to `assets/lib-v155.js`. `sw.js` cache names to
`qlms-shell-v204` / `qlms-assets-v204`; `index.html` to `?v=204`.
Verified live: page returns 200 and renders (v204-daily-messages.png); the menu item appears
for supervisor and admin and not for teacher, parent or student (role2-supervisor.png,
role2-teacher.png); the page filters to the signed-in person's own id and RLS returns no other
account's rows.
Rollback: set `sw.js` back to `qlms-shell-v203` / `qlms-assets-v203` and `index.html` to
`?v=203`. `daily-messages.html` can stay (nothing links to it once the menu injector is gone);
to remove the menu item as well, restore `assets/lib-v155.js` to its pre-v204 content.

## v203 — 14 Dec 2026, ~10:03 EET
Change: platform admin academy list filters `is_test` rows out of the list, in
`assets/platform-v155.js` (edited in place), entry chunk renamed to `assets/index-v203.js`,
`sw.js` to `qlms-shell-v203` / `qlms-assets-v203`, `index.html` to `?v=203`,
`assets-list.json` updated.
Verified live: sw names and index.html confirmed on the live site, the site boots
(v203-live-boot.png), the platform chunk contains the `is_test` filter. The platform admin
screen itself was not checked visually (no platform login here); that check is Main's.
Rollback: `sw.js` back to `qlms-shell-v202` / `qlms-assets-v202`, `index.html` back to
`?v=202`, `assets-list.json` back to `assets/index-v202.js`; `platform-v155.js` restored from
the previous content in the GitHub file history.

## v202 — 14 Dec 2026 (reconstructed)
Change: commit `08aec2e` — the mushaf image mode draws the printed Madinah page from
`pages/madinah-1441/pNNN.webp` instead of a raster of our own reader.
Rollback: revert to the previous entry chunk and sw names (v201 set), or `git revert 08aec2e`
on the next deploy.

## v201 — 14 Dec 2026 (reconstructed)
Change: commit `ddf4375` — centring fix in the reader.
Rollback: revert to the v200 entry chunk and sw names.

## v200 — 14 Dec 2026 (reconstructed)
Change: commit `f87b628` — printed-page selector added behind the mushaf menu item, default
stays the text view.
Rollback: revert to the pre-v200 entry chunk and sw names; the selector is behind a menu item,
so it can also be disabled without touching the reader.
