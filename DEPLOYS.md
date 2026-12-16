# Deploy and database log

This file is the history: every deploy and every database change, each with its rollback line.
It lives in the repo so it survives a sandbox reset. The working copy the build agent writes to is
/workspace/QUEUE.md on the build box; the two are kept in step.


Rollback for every web deploy is the same shape: put back the previous sw cache names and
the previous `?v=` in index.html (old chunk files stay served, nothing is deleted), then
reload twice so the new service worker takes over.

## v210 — 16 Dec 2026, ~15:24 EET (mushaf first-open crash fix)
Defect: on a first open in a browser with no cache (and on a slow connection), the web mushaf ?app=mushaf showed
«حصل خطأ في التطبيق — اضغط تحديث» instead of the page. Console: NotFoundError, "Failed to execute 'removeChild'
on 'Node': The node to be removed is not a child of this node", thrown inside React's commit phase.
Real cause: the mushaf route (function Br in the entry chunk) rendered the splash and the mushaf inside TWO sibling
Suspense boundaries (Mr = a Suspense wrapper whose fallback is a .muted div), each around a separate lazy chunk
(splash-B4U0B-HW.js and mushaf-fit-v202.js). On a cold, slow load both chunks resolve close together, the two
fallbacks are removed in overlapping commits, and React removes the same child twice. That is the removeChild throw;
no try/catch was added and nothing outside React was touching those nodes - the two boundaries were the problem.
Fix: one Suspense boundary, one lazy child at a time - `e ? <Splash/> : <Mushaf/>` inside a single <Mr>, so the
fallbacks never race.
Deploy: assets/index-v210.js (the same chunk with that one change; index-v207.js stays served), index.html points at
index-v210.js with ?v=210, sw.js to qlms-shell-v210 / qlms-assets-v210, assets-list.json carries index-v210.js.
Verified after Pages deployed v210 (sw.js reads qlms-shell-v210, index.html reads index-v210.js):
- 6 runs in brand-new Chrome profiles with the network throttled to 400 ms latency / 200 KB/s and cache disabled -
  the exact condition that failed before the fix (1 failure in 2 runs then): 6/6 opened straight into the mushaf.
- One first open in the cloud browser with no saved cookies: opened straight into سورة الفاتحة, no error screen.
Rollback: index.html back to assets/index-v207.js with ?v=209, sw.js back to qlms-shell-v209 / qlms-assets-v209,
assets-list.json back to its v209 value. index-v207.js is still served, so the rollback is a text change only.

## DB change — 15 Dec 2026, ~19:22 EET (seventh policy: repeated unexcused absence)
Added Mohamed's seventh policy verbatim: «إذا تكرر غياب الطالب عن الحصة بدون اعتذار قبلها بفترة يتم فصله.»
- academy_prices row 7 for the real academy (title only, no amount, no note), so it shows as its own line at the
  bottom of the الأسعار card, directly under the dismissal line - not merged with the absence policy.
- academies.policies.repeated_absence holds the same sentence, kept separate from policies.absence on purpose:
  absence = no make-up for a missed session; repeated_absence = dismissal after repeated absences without notice.
Policies now hold: absence, curriculum, parents, review_required, dismissal, repeated_absence (makeup/payment empty).
Verified: live ?register=bd071eaff49f renders the line in full under the dismissal line, nothing clipped
(screenshot /downloads/cloud-browser-20261215-172320.png).
Rollback: delete from academy_prices where academy_id='58c51a38-8524-4797-9887-2030747d3916' and title like 'إذا تكرر غياب%';
          update academies set policies = policies - 'repeated_absence' where id='58c51a38-8524-4797-9887-2030747d3916';

## DB change — 15 Dec 2026, ~18:40 EET (sixth policy: dismissal)
Added Mohamed's sixth policy verbatim, no rewording: «يتم فصل أي طالب غير ملتزم أو مستهتر بالحصة»
- academy_prices row 6 for the real academy (title only, no amount, no note) so it shows at the bottom of the
  الأسعار card on the registration page - the only place that shows academy policy to families today.
- academies.policies.dismissal holds the same sentence for the settings/policies side.
Policies now hold: absence, curriculum, parents, review_required, dismissal (makeup and payment still empty).
Verified: live ?register=bd071eaff49f renders the line in full at the bottom of the card, nothing clipped
(screenshot /downloads/cloud-browser-20261215-164059.png).
Rollback: delete from academy_prices where academy_id='58c51a38-8524-4797-9887-2030747d3916' and title like 'يتم فصل%';
          update academies set policies = policies - 'dismissal' where id='58c51a38-8524-4797-9887-2030747d3916';

## DB change — 15 Dec 2026, ~13:47 EET (price card rewritten in Mohamed's own words)
Replaced the real academy's academy_prices eg rows with his verbatim wording, in this order:
1 السعر بالشهر / 700 EGP / note «سواء الشهر ١٦ حصة أو يزيد.»
2 برنامج الأسبوع / no amount / note «حصتين حفظ + حصتين مراجعة. مدة الحصة نصف ساعة.»
3 مقسمة كالآتي / no amount / note «٤٠٠ للحفظ، ٣٠٠ للمراجعة. وكلما زادت حصص الحفظ أو المراجعة زادت على هذا القياس.»
4 عدد حصص المراجعة / no amount / note «الأكاديمية هي من تحدد عدد حصص المراجعة على حسب مستوى الطالب وكمية الحفظ.»
5 «مفيش برنامج من غير مراجعة.» (title only, no amount, no note)
Also added policies.review_required = «مفيش برنامج من غير مراجعة.» - policies now hold absence, curriculum,
parents, review_required (makeup and payment still empty).
Verified: the live registration page ?register=bd071eaff49f renders all five blocks in full with no clipping
(screenshot /downloads/cloud-browser-20261215-114754.png); the card grew in height rather than shortening his text.
Rollback: delete from academy_prices where academy_id='58c51a38-8524-4797-9887-2030747d3916'; then re-insert the
six earlier rows recorded in the 13:46 entry, or the three original rows recorded in the 13:37 entry.
          update academies set policies = policies - 'review_required' where id='58c51a38-8524-4797-9887-2030747d3916';
Still to build (not done): settings fields for curriculum/parents/review_required, parent screen read-only,
«تعويضي» restricted to teacher apology, and blocking a plan with no muraja'a.

## DB change — 15 Dec 2026, ~13:46 EET (fourth policy: parents)
academies.policies.parents added for the real academy, from Mohamed 15 Dec 13:45: «قرار كمية الحفظ والمراجعة
للأكاديمية وحدها، ولا شأن لولي الأمر بتحديدها؛ فكل طالب يمشي على حسب مستواه.» The four policies now stored are
absence, curriculum, parents (and makeup/payment still empty).
Still to build (not done this run): a settings field for `curriculum` and `parents`, parent screen read-only
enforcement, and restricting «تعويضي» to the teacher-apology case only.
Rollback: update academies set policies = policies - 'parents' where id='58c51a38-8524-4797-9887-2030747d3916';

## DB change — 15 Dec 2026, ~13:44 EET (policies + price-note revision)
academies.policies for the REAL academy 58c51a38-… now holds, verbatim from Mohamed (15 Dec 13:40 / 13:43):
- absence: «الأكاديمية غير ملتزمة بتعويض الحصة التي يغيبها الطالب، وملتزمة بتعويض الحصة التي يعتذر فيها المعلم.»
- curriculum (new key): «لا نلتزم بأي مناهج خارجية، ونسير مع الطالب على حسب مستواه وليس على حسب منهجه الخارجي.»
The settings screen only has three policy fields (absence / makeup / payment), so `curriculum` is stored but has
no editor yet - adding a field for it is work, not a decision.
academy_prices note for «الاشتراك الشهري» revised to «شهريًا — الحصة نصف ساعة، وعدد حصص الحفظ والمراجعة بيحدده
المدير لكل طالب حسب مستواه» after his 13:41 correction: 2 hifz + 2 muraja'a per week is the usual case, not a
fixed rule, and the academy sets it per student. No 2+2 is hardcoded and no 300÷8 calculation exists anywhere.
Verified: both policy strings read back from the DB, and the live registration page ?register=bd071eaff49f
renders the revised note (screenshot /downloads/cloud-browser-20261215-114453.png).
Rollback: update academies set policies = '{"makeup":"","absence":"","payment":""}'::jsonb where id='58c51a38-8524-4797-9887-2030747d3916';
          update academy_prices set note='حصتان حفظ + حصتان مراجعة كل أسبوع، الحصة نصف ساعة' where id='2021e503-f6b5-4fed-b89d-db6222966bff';

## DB change — 15 Dec 2026, ~13:37 EET (real academy price list)
Inserted 3 rows into academy_prices for the REAL academy 58c51a38-8524-4797-9887-2030747d3916, group eg,
currency EGP: «الاشتراك الشهري» 700 (note: حصتان حفظ + حصتان مراجعة كل أسبوع، الحصة نصف ساعة), «الحفظ» 400
(note: من الاشتراك الشهري), «المراجعة» 300 (note: من الاشتراك الشهري). Numbers are Mohamed's own, sent 15 Dec
13:35 EET: 700 a month whatever the session count, split 400 hifz / 300 muraja'a. No per-session price, no
per-session calculator, and no "سعر الحصة" field anywhere - he rejected 50/37.5 as prices.
The real academy had no academy_prices rows before, so its registration page showed no price card; it now
shows the للمصريين card. The intl (USD) group is left empty because he gave EGP numbers only.
Verified: the live registration page ?register=bd071eaff49f renders the card with 700 / 400 / 300 ج.م
(screenshot /downloads/cloud-browser-20261215-113914.png), and the admin list reads back the same three rows.
Rollback: delete from academy_prices where id in
('2021e503-f6b5-4fed-b89d-db6222966bff','045ebe6f-ed5c-4998-a0c1-b39ae780f570','416a6e8d-ea08-4c06-be52-0d4268ace859');
The real academy has 8 students, 0 student_fees rows and 0 invoices, so no student plan was touched.

## Credential rotation — 15 Dec 2026, ~11:29 EET (test academy admin 483cf3b2…)
Change: rotated the test-academy admin password that was exposed in a report on 14 Dec. The Supabase
dashboard's user panel has no direct "set password" control (only "Send password recovery"), so the
rotation went through the app's own change-password screen: profiles.must_change_password was set true
for 483cf3b2-838c-4972-adde-d956d7314eaf, the app then forced its «غيّر كلمة السر» form, and the new
password was generated by the vault and typed with a vault fill — the value was never displayed, typed
or reported anywhere.
Vault: new entry "Test academy admin (a505617848a8)" (login, username 1000000000, sites
badran-academy.github.io + supabase.com).
Verified: the app cleared must_change_password by itself (DB now false), the old session was signed out,
and a fresh login with phone 1000000000 + vault-filled password reached the admin dashboard.
Rollback: none needed — the flag returned to false on its own. If the app had failed to clear it:
update profiles set must_change_password=false where id='483cf3b2-838c-4972-adde-d956d7314eaf';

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
