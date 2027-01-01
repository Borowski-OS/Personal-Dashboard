# Life OS dashboard — notes for Claude sessions

- ONE ADDRESS (Dec 21, Brad): the dashboard lives ONLY at https://bradborowski.com/lifeos/ (password gate, then the dashboard).
  The old github.io address just forwards there (redirect script at the top of index.html; keep it).
  Publishing: edit `index.html` here, push to `main`, then run `node /home/atlas/atlas/scripts/publish-lifeos.mjs` on the Atlas server
  (encrypts the page and copies the assets into the bradborowski-site repo's lifeos/ folder; cron also runs it every 10 min, so it
  catches pushes made from anywhere). `--check` tells you if the live copy is behind main. Never hand-edit bradborowski-site/lifeos.
- `index.html` in this repo IS the dashboard page and the source of truth. Edit it here and push to `main`; the github.io Pages
  copy only forwards, the live page is the publish-lifeos.mjs copy above. No Google sign-in is needed for page changes.
- The Apps Script's `syncSite()` is disabled on purpose (it used to overwrite index.html). Don't re-enable it.
- Data lives in Brad's Life OS Google Sheet, read/written through the Apps Script web app (password-gated JSONP).
  Backend files (Apps Script project, edited with clasp — never committed here): Code.js, Ventures.js (crypto value,
  weekly business/rental search + listing liveness), Aviation.js (TAF proxy, morning-email fly/AQI lines),
  Ical.js (Apple/ICS calendar feeds via Config `ical_urls`), Logbook.js (ForeFlight CSV import from Drive "Life OS Inbox").
- Morning brief email (Code.js emailBrief_, sent by dailySync; `brieftest` action re-sends): order = heads-ups (test, non-autopay bills ≤5 days, renewals, planes down, sick) → Today (Events) → call rotation → Tomorrow → top 3 next steps → weather/fly/AQI → health → radar → money (net worth from NetWorthHistory, small, last). Sheet dates arrive as Date objects: always format with ymdOf/Utilities.formatDate, never String(date).slice.
- Schedules: dailySync ~4 AM PT (calendar, Strava, rates, home value, net-worth snapshot, Radar, crypto, logbook, email brief);
  weeklyVentures Mon ~4 AM (businesses), weeklyProperties DAILY ~5 AM (rentals; 3 Claude searches/run in parallel via UrlFetchApp.fetchAll — 2-4 units, 5-40 units, Winnemucca).
- Tabs (7 domains): overview=Today, home=Money, ventures, flying, health, life=Home & Life, faith. Old keys
  (projects, vehicles, hobbies, family, travel) alias into Home & Life sections.
- Brad's rules: hide anything with Stage Pass/Dead; no software/SaaS businesses; rentals (2-40 units) must cash-flow > $0 at today's
  investor rate on some financing path (conventional/DSCR, commercial for 5+, seller financing if offered; cash over ~$190K = partners/hard money) at list or a days-on-market-capped offer and be within ~1 hr of Carson City — EXCEPT Winnemucca (Brad already rents a house there; strong rent-to-price), where single-family
  homes count too (1-40 units; isWmc_ in Ventures.js, also in the listing analyzer's judgeRental_) but a Winnemucca deal must clear
  Config `wmc_min_cf` (Brad: +$300/mo; wmcMinCf_) to be listed, alerted or called GO; only verified-live listings.
- This repo is PUBLIC. Never commit data.js, Code.js or other backend files, .clasprc.json, passwords, or personal financial data.
- Brad doesn't code: work autonomously, explain in plain English, and only ask for things only he can do.
- Who's flying (Flying tab, up front below go/no-go and the TAF card; never inside the More drawer — atShut() stops polling in a closed one): live map of the planes Brad, Chelsea and friends fly. Data from FlightAware
  AeroAPI (Personal plan) via the Cloudflare Worker in `relay/` (Brad's Cloudflare account; key is a Worker secret; KV-cached;
  $15/month cap, Brad-approved; fresh on look, slow while idle). Free ADS-B feeds block Cloudflare, so don't switch back. URL in `AT_RELAY` or Config `aircraft_relay_url`.
  Planes from Flying kv `tracked_aircraft` ("N51207 = Brad & Chelsea; N6058A = …"), else `AT_DEFAULT_TAILS`.
- CFI balance: Flying kv `cfi_rate`, `cfi_aircraft` (tail), `cfi_paid_through` (date). Owed = hours in that tail after the date × rate; "Mark paid" advances the date.
- Medical tab (Start, End, Kind, What, Symptoms, Treatment, Notes). An Illness row with no End = "sick mode": training targets paused, recovery plan on Health, IMSAFE grounding on Today/Flying.
- Monarch import (⟳ Sync inbox on Today): the page POSTs {pw} to Atlas (`ATLAS_URL`, tailnet-only, /api/lifeos/sync-inbox; Atlas src/monarch.ts). Atlas reads the newest Monarch `Balances_*.csv` / `Transactions_*.csv` from Brad's Mac Downloads (or Atlas drops), updates Accounts (by Last4; adds new bank/card accounts), Investments rows whose AsOf says "(Monarch)", Debts, and BudgetCategories MonthlyActual/SpendHist (last 6 complete months; Travel/Recreation stay hand-curated). Files already imported are skipped; Atlas also checks every 6 h. The live Apps Script has no `syncinbox` action (Cronometer still imports nightly); the page ignores that. Logbook (Dec 31 2026): the button also calls backend action `logbook` (Logbook.js), which imports any new ForeFlight logbook CSV in the Drive inbox (replaces FlightLog from the full export, skips files already imported, recalcs Flying total_hours etc. so CFI owed updates).
- Drive inbox ("Life OS Inbox", link in Config `inbox_url`, set by running `setupDriveInbox` once): importInbox_ reads ForeFlight + Cronometer CSVs (daily nutrition/servings → Nutrition tab; a servings export with only Day,Time,Group,Food Name,Amount → Nutrition.Foods (what was eaten; in AI context); biometrics weight → HealthLog + Health weight; WHOOP/Apple recovery, HRV, RHR, sleep → Recovery tab). Web action `importcsv` imports CSV text directly.
- Known backend bug (Apps Script `action=apt`, not in this repo): a batch containing non-airport codes (VORs like FMG,
  GPS fixes like BODAD) comes back `ok:false` with "TypeError: (arr || []).forEach is not a function" — likely
  aviationweather.gov answering HTTP 204 (empty) when nothing matches. The page now works around it (per-code retry,
  clear "not an airport" message); the real fix is to treat an empty/204 response as [] in the backend.
- Maule W&B defaults (XC planner, from AFM/Form 37): empty 1,467 lb @ 11.77"; arms front+bag A 20, fuel 24 (aux 22.2), rear 53, bag B 42 (175 max), bag C 70 (125 max). Envelopes XC_ENV_WHEELS / XC_ENV_FLOATS; Flying kv `gear`=floats switches.
- KMEV weather: Minden AWOS has not reached the NWS/aviationweather feed since 2026-08-14 (tgftp KMEV.TXT last ob Aug 14; CheckWX/allmetsat show it missing) — page uses nearest reporting station (KCXP). TAFs: backend tafFetch_ caches 20 min, falls back to NOAA tgftp raw TAF (tafFromRaw_ parser) when aviationweather.gov is slow; keepWarm refreshes KMEV,KRNO every 10 min; page keeps last good TAF in localStorage `lifeos_taf` and retries.
- Listing analyzer (Ventures): web action `analyze&url=` (Ventures.js analyzeListing_: Claude web_fetch/web_search reads one listing →
  judgeRental_/judgeBusiness_ with the same rentalMath_/financingPaths_/offerCap_ as the daily search). "Save to my pipeline" writes Stage
  Watching; pipeline stages Watching → Analyzing → Offer made → Pass. keepRow_ keeps watch/analy/offer-made rows so daily refreshes never drop them.
- Phone alerts (Alerts.js): ntfy.sh topic in Config `ntfy_topic` (made by action `testalert`); ntfy free tier limits by IP (even signed-in) and Google IPs are shared → 429s, so notify_ falls back to email (MailApp → BRIEF_TO_); needs the script.send_mail grant (action `authurl` gives the approve link); hourlyAlerts trigger (action `alerttrigger`), quiet 9 PM–6 AM.
  6 PM tomorrow fly window (free on calendar; skipped in sick mode), lesson-weather warnings (calendar titles like lesson/Jeremy/CFI/N3207A),
  8 AM non-autopay bills due in 3 days, 9 AM refi alert when Config market_mortgage_30yr < refi_alert_rate (6.5; once per weekly reading), new cash-flowing rentals (from refreshProperties_). `alertcheck&hour=18` = dry run.
  Minden TAF is part-time (valid ~5 AM–5 AM), so hours it doesn't cover use the Open-Meteo hourly model. Keep alert text free of balances/account numbers.
- Book with Jeremy: Flying TAF card "Next good window" bar → Google Calendar template link + sms: link (Flying kv `cfi_phone` fills the number).
- Checkride tracker (Flying): ppl109Card + checkrideForecastHtml — pace (last 60 days), projected date at Flying kv `ppl_target_hours` (60) and at 40,
  cost to finish (cfi_rate dual, `solo_rate` 130, `dpe_fee` 1000, written $175), one-time items saved as Flying kv req_* = "yes".
- Snap & file: page POSTs {pw, action:'filedoc', name, mime, data(base64, images shrunk to 1600px JPEG)} to the web app (doPost; Brad only).
  Docs.js reads it with Claude (vision/PDF) and files it: vehicle_service → VehicleService (+ bumps Vehicles.Mileage), medical → Medical (Kind Visit),
  else → Receipts tab. File moves to Drive "Life OS Inbox/Filed". Photos/PDFs dropped in the Drive inbox are filed by importInbox_ (dailySync). `dry:1` = read only.
- Maintenance autopilot (Home & Life → Vehicles): MAINT_ITEMS schedules (truck vs hybrid), last-done from VehicleService Service text (comma-separated),
  mileage estimate from odometer readings in VehicleService ("Odometer reading" rows; ~1,000 mi/mo until two readings 30+ days apart). Due items feed upcomingAlerts.
- Chelsea's view: second password (Script Property CHELSEA_PW_HASH, set by Brad in the "Chelsea's view" modal → action setchelseapw). roleOf_ in Code.js;
  chelseaRequest_ serves ONLY CHELSEA_READ_ tabs (drops bill account #s, vehicle VIN/policy/loan/value, and Brad's flying/business projects) and allows writes
  only to CHELSEA_WRITE_ tabs. Page: ROLE='chelsea' shows Home (renderChelseaHome) + Home & Life; hides AI, edit, alerts, snap. Keep filtering server-side.
  Her Home is "Our week" (approved Nov 4 2026; `wk*` helpers, `.wk-*` CSS): greeting, five gauges, week by day, bills (no amounts), home to-dos, cars.
  whoTag(e) uses Events.Calendar first, then title words; no tag when unknown, never a guess at "both". A new calendar in Config `ical_urls` tags itself if its name contains chelsea / home / family / shared.
- What-if planner (Ventures): wiCard/wiRun — sell X BTC (15% LTCG on gain over cost basis), your share vs partners, equity + cash flow over 5 yrs vs holding the BTC. Inputs remembered in localStorage `lifeos_whatif`.
- Drive-in call rotation: Calls tab (Name, Relation, Phone, Order, Active, LastCalled, Notes). One person per Mon–Thu from Config `call_rotation_start`
  (2026-09-30), cycling by Order (Active=no pauses). Today shows callBar (📞 Call / ✓ Called); Home & Life shows this week's calls (lifeCallLine) up front and callRotationCard (next 3 weeks) in its More drawer, folded by default.
  Alerts.js callAlert_ sends a 7 AM Mon–Thu phone alert with a tap-to-call button. Page callFor() and backend callFor_() must stay in sync.
- Jeremy's instruction is free; N3207A rents at $175/hr dual or solo (Flying kv cfi_rate=175, solo_rate=175, cfi_phone set).
- Home values: Investments rows "Prospect House" / "Lahontan House" carry Claude's comp-based appraisals (AsOf "(Claude appraisal)"), set by hand —
  updateHomeValues_ no longer overwrites them; RentCast's AVM is saved only as a reference in Config avm_prospect / avm_lahontan.
  Comp sources: Carson City recorded sales via carsoncitynv.devnetwedge.com (POST /Search/ExecuteSalesSearch, then POST /Search/SalesResults;
  parcel detail /parcel/view/<parcel#>/<year>); Humboldt County parcels at humboldt-search.gsacorp.io/parcel/<id> (sales history on each page).
  RentCast free plan (50/billing period from the 14th): every call goes through rcFetch_ (hard cap RC_CAP_=40, count in Script Property RC_COUNT_<period>, action `rcusage`); reference AVMs refresh monthly, not daily.
  Backend action `homecomps&which=prospect|lahontan` returns RentCast property record + AVM comps (list prices, not closed sales). Re-appraise yearly.
- AI chat (bottom-right orb, ⌘J): page POSTs {pw, action:'ask', q, history(last 12), tab} → Assistant.js aiChat_ (claude-opus-5-5, effort low,
  web_search + tools add_next_step / log_weight / add_call_person; returns answer, actions, sources). aiContext_ = lifeContext_ + calendar, bills due,
  flying/CFI owed/TAF line, health/sick mode, homes, pipelines, vehicles, calls, habits, trips, radar. Chat history in localStorage `lifeos_ai_chat`.
  ~20–40 s per answer (Apps Script can't stream); the page shows a live status. Chelsea's role can't reach it (POST is Brad-only).
- AI launcher: #aiFab is a canvas "hive" of glowing dots (no label), animated only while visible; aiHiveWake() restarts it.
- Taxes tab (sidebar under Money; Money subnav "Taxes →" on phones): inputs in the Tax kv tab (private sheet; never hard-code numbers here).
  taxCalc(): 2026 MFJ federal (TAX26 constants: brackets, $32,200 std, $40,400 SALT, 0.5% charity floor, IRA $7,500, 403(b) $24,500, SS base $184,500),
  clergy rules — Sec.107 housing exclusion = min(designated, actual, FRV incl. furnishings+utilities); minister pay incl. full allowance is SE income
  (Tax kv brad_pays_se_tax=no for Form 4361); rental Sch E with land-split depreciation + passive-loss phase-out; itemized vs standard; QBI; safe harbor.
  Page = 3 tiles + taxPlaybook(r) (ranked year-end to-dos with $ saved: each item has cut = taxable-income reduction and/or extra = SE/cap-gains savings; total combines cuts through the brackets) + everything else in the "More on Taxes" drawer. Checkboxes in Tax kv move_<id>.
  taxMoves() = older notes (in the drawer); taxAlerts() feed Today. Planning estimate, not advice — keep the CPA caveat.
- AI orb: canvas.ai-sphere elements (launcher #aiHive + chat welcome) share one rAF loop drawing a ~1,200-point Fibonacci particle sphere
  (3D rotation + flowing radius), Apple-setup style; only visible canvases animate. Tax kv rental_ledger (JSON rows) drives the Schedule E card. Chelsea's flight training + business share of the Maule are deductible on her ground-instruction Sch C (CPA-approved: improves skills in her existing aviation field); Tax kv chelsea_aviation_yr is subtracted from chelsea_sc_net.
- Planes down: Flying kv `aircraft_down` ("N51207, N3207A"), `aircraft_down_note`, `aircraft_down_since` → Flying banner, bookBar hidden, and Alerts.js trainerDown_
  skips fly-window/lesson-weather alerts while cfi_aircraft is listed. Clear the kv when the annuals are done.
- Written test prep (Flying): writtenCard shows while Flying kv `written_date` is set and `written_status` isn't pass/done. Flashcards = FAA PAR sample
  questions only (faa-par.js, verbatim from faa.gov par_questions.pdf; answers worked from FAA-CT-8080-2H), figures in faa/figNN.jpg; progress in localStorage `lifeos_faa`; rounds (each card once per round, survives app reopen) in `lifeos_faa_pass`.
- Potential vehicles (something Brad is considering buying, e.g. the 2026 Tesla Model Y): an ordinary Vehicles row whose Specs
  field holds the plan as `Label: value | Label: value` — Status, Target order, Reminder, Delivery by, Price, Price note, APR, Term,
  Payment, Baseline, Fuel savings, Wall Connector, Plan, Why, Must have, Fallback, Build, Hitch, Charging. `Status: Considering`
  → plan + checklist view on Home & Life and the 🔋 Tesla watch card on Today; change Status to `Purchased` and it becomes a
  normal car and the card hides itself. Checklist = ProjectTasks rows whose Project equals the vehicle's Name. Every price and
  rate lives in the sheet, never in index.html.
- Tesla watch state is Config kv: `tesla_fired_<id>` = `YYYY-MM-DD — note` (blank = not fired; ids apr_up, price_up, charger_up,
  rebate_closed, apr_down, incentive) and `tesla_watch_updated`. To mark a trigger fired from a Claude session: the Config
  kv editor on the page, the page console (`teslaFire('apr_up','promo ends Nov 30')`, `teslaClear('apr_up')`, `teslaChecked()`),
  or the API: `action=setkv&tab=Config&row={"tesla_fired_apr_up":"2026-11-03 — note","tesla_watch_updated":"2026-11-03"}` (setkv merges).
- Outbound listing links: the page sends no referrer (`<meta name="referrer" content="no-referrer">`). businessbroker.net answers 403 to any
  click whose referrer is this dashboard, which looked like dead links (Oct 6). Don't remove the tag.
- "[Verified live]" in the Monday search only proves the page answered HTTP 200. Liberty Group (thelibertygroupofnevada.com) keeps SOLD
  listings online with "This Listing is SOLD" in the body, so two stamped-live Watch deals were sold (Oct 6). The backend check
  (Ventures.js, in Brad's Google account — not reachable with the clasp login on this Mac) should also scan page text for
  SOLD / under contract / pending / no longer available before stamping. The page itself only promotes stamped-live rows to Today.
- Tesla deal watch: a Claude Code scheduled task on Brad's Mac (`~/.claude/scheduled-tasks/tesla-deal-watch/SKILL.md`, daily 7:45 AM PT)
  opens the dashboard in the built-in browser pane (auto-unlocks from the remembered password), reads the baselines from the Tesla
  Vehicles row, checks tesla.com/modely/design (APR line, Premium AWD cash price, Wall Connector) + NV Energy's charger incentive +
  news, then calls teslaFire(id, note) / teslaChecked() on the page and pings Brad's ntfy topic only on a change. If the pane is ever
  locked, the task pushes "unlock once" instead of guessing. Runs only while the Claude desktop app is open.
- Chelsea's raise (Oct 2026) → Money tab card "Chelsea's raise — where the new money goes" (raisePlanCard). Inputs are Tax kv:
  chelsea_salary / chelsea_salary_prev, chelsea_bonus_mo / chelsea_bonus_mo_prev, raise_effective, cleaners_mo, chelsea_pretax_pct,
  cash_buffer_target; check-offs raise_move_<id>. It computes take-home from taxCalc's marginal rate + FICA and runs a waterfall:
  tithe 10% → cleaners → two Roth IRAs → cash buffer (to target) → HELOC → extra principal/acquisition fund. taxCalc's chelsea_wages
  is the 2026 W-2 estimate (raise months included) and must be refreshed from her paystub (with chelsea_withholding_yr; the last
  paystub read-out is in Tax kv raise_note, dated by chelsea_paystub_asof). No figures in this file.
- Income & Roth IRA eligibility panel (Money tab, rothEligibilityCard; from the Oct 6 2026 tax handoff): MAGI ≈ Brad (base + bonus −
  usable housing − 403(b)) + Chelsea wages + side net, vs TAX26.rothLo/rothHi. Inputs are Tax kv: brad_comp, brad_salary_2027, brad_bonus,
  pretax_403b (2026 actual) / plan_403b (2027), housing_usable_plan, side_net_est, chelsea_* (shared with the raise card). Sliders preview
  only. Check-offs move_roth_chelsea / move_roth_brad (new) and move_403b / move_housing (shared with the Taxes tab). Facts that shape
  the moves: Chelsea has NO employer retirement plan and no HSA (on Brad's plan); NV PERS is a pension; keep the iTrust pre-tax IRA as-is
  (pro-rata). Update TAX26 each January.
- Look (Oct 7 2026): "command deck" Today page — 76px icon rail (desktop ≥900px; the gold emblem icon-192.png is the logo), a
  `.deck-strip` greeting + actions line, a `.deck-gauges` row (fly window, Reno=work + Carson City=home weather from Open-Meteo via
  `fetchTownWx`/`TOWNS`, calendar, recovery, training, rhythm ring — no air-quality chip by Brad's choice), then Top 3 | Daily rhythm |
  `.deck-pulse` trend tiles (net worth, cash buffer vs Tax kv `cash_buffer_target` default 35k, weight, workouts, 90-day flight hours).
  Theme tokens live in the "Pro redesign" :root plus the "Refinement" and "Command deck" CSS blocks at the end of <style>; keep new
  greys on that token scale. Brad wants a heads-up + PDF mockup before any further layout change. (Oct 19 2026 Simplify: Brad said
  "you have all my permissions, don't ask me any questions" — done without asking; a before/after PDF was sent afterwards.)
- Find care (Oct 7 2026, Health tab, top card): `care.js` = plan cost rules (AHP Renown Platinum HMO 2026, public plan info, each row cites the
  source doc + page) + a picker of needs (sick now, ER, PCP, specialist, lab, imaging, PT, chiro, mental health, Rx, surgery, hospital, dental, vision)
  + in-network provider search. The provider index (parsed from the Renown HMO Provider Directory 10/26 edition) is PRIVATE by Brad's choice: it is
  NOT in this repo — it lives in the Cloudflare relay's KV (relay/aircraft-worker.js route GET /care?k=…, KV keys care:providers + care:etag, secret
  CARE_KEY). The page reads Config kv `care_key` (and optional `care_url`), caches the JSON in localStorage `lifeos_care` (ETag-revalidated daily)
  and prefetches it 1.2 s after unlock (showApp → carePrefetch) so the Health tab is instant. Personal numbers (member IDs, deductible/OOP used,
  PCP, dentist, eye doctor) stay in the private Health kv tab (keys med_ded_used, med_oop_used, med_fam_*, med_spent_asof, pcp, dentist,
  eye_doctor, vision_copay, vision_allowance). Source PDFs: ~/Desktop/Reference/personal-os/benefits (not in this repo). Chelsea is on all plans.
  Keep citations on every cost line and the "confirm participation" footer. New directory edition → re-parse and `wrangler kv key put` it.
- Written test prep (rebuilt Oct 7 2026, Flying tab card): engine `par.js`; original question bank `par-bank-1..6.js` (378 q, each with ACS code,
  explanation, reference; answer positions rotated by scratchpad rotate.py so the key is not always A); original SVG figures `par-figs.js`
  (figure ids referenced by q.fig). `faa-par.js` (59 FAA sample questions Brad has memorized) is RETIRED: loaded only to count/mark as seen, never
  shown. Modes: Drill (unseen first; "Weakest areas" auto-picks areas under 85%), Mock test (65 q / 120 min / 5 hidden unscored / 70% pass,
  sampled unseen-first, ≤20% per area, score report lists missed ACS codes + TFP/Sporty's study pointers), Progress (per-area accuracy, <85%
  flagged, readiness = last 3 mocks ≥85% on ≥50 unseen each), Bank (counts; "Add questions" pastes a JSON array → private sheet). PROGRESS
  LIVES IN THE PRIVATE SHEET: Flying kv keys par_seen, par_hist, par_area, par_mocks, par_extra, par_t (cached in localStorage lifeos_par;
  an unfinished mock is in lifeos_par_mock). Never put scores/history in the repo. FAA sample + PSI sample questions count as seen; new questions
  must test a point differently (new scenario/values/angle), FAA phrasing, no copying from Sporty's/TFP/Gleim/King/Sheppard.
- Test-day Crash course (Oct 8 2026, par.js + par-crash.js): drill area 'crash' = NTSB (PA.III.A.K8 + CC-NTSB-*), stalls/spins/CG (PAR_SPIN_IDS, PA.VII.B-D, CC-SPIN-*),
  airspace (PA.I.E + CC-AIR-*), and 2-4 METAR items; rotates groups; default on the test day and day before. PAR_CRASH_SHEET = reviewer-verified cheat sheet.
  par-crash.js also applies PAR_FIXES (reviewer explanation/citation fixes to existing bank ids; no answer keys changed) and appends 31 new CC-* questions.
  'Weakest areas' excludes the instrument area (PA.VIII).
- Written test prep is ARCHIVED (knowledge test done). It auto-hides whenever Flying kv `written_status` contains "Pass" (writtenInfo() → null hides
  writtenCard, testDayBar, the written alert and the Flying next step; the backend brief checks the same). Done study projects are filtered out of
  flyingStudyCards. The old bank still opens on demand from the "Archived: written-test prep" <details> at the bottom of the oral prep card
  (#parHostArch is renamed to #parHost, then parMount()). Progress keys par_* stay in the sheet; don't delete them.
- Checkride oral prep (Flying tab, bottom, oralPrepCard): renders ONLY from the private sheet — Flying kv `oral_debrief` (JSON: title, acs_edition,
  codes [[code,meaning]], questions [{q,o,a,result,acs,why,facts,note}], notes, gaps [[code,label,hint]]) plus written_test / written_score /
  written_passed / written_expires / next_milestone. Gap checkboxes save to Flying kv `oral_gap_<code>`. knowledgeExpiry() drives the checkride
  deadline tile, the milestone line and a Today alert inside 120 days. Never put the debrief, scores or codes in this repo.
- Winnemucca rentals (Oct 9 2026, Ventures.js): redfinWmc_ pulls Winnemucca's whole for-sale list from Redfin's map export
  (stingray/api/gis-csv, bbox WMC_POLY_, uipt 1,4 = houses + 2-4 units; works from Apps Script) and Claude only estimates rents
  (wmcRentRule_: typical comparable rent, anchored by wmcRentRef_ = Brad's Rentals-tab row + Config `wmc_rent_ref`; never the
  "CONSERVATIVE" rule the Carson searches use, which priced Winnemucca houses far below real rents). mergeWmc_ keeps Redfin's
  price/URL/days-on-market. Falls back to a plain web search if Redfin refuses. Manufactured/mobile homes are skipped everywhere
  (isManufactured_; no conventional/DSCR investor loans), also flagged in the listing analyzer. Rows that pass get the same
  "[Verified live …]" stamp checkListings_ writes (Redfin rows are live per Redfin's status). Rows whose link is a search/city page
  are dropped. Dry-run one search only: `action=ventures&which=props&dry=1&only=wmc` (only=small|large|wmc, dry runs only).

- Life OS Mail (Oct 12 2026): one sorted inbox across Brad's four addresses. Brain = backend Mail.js (not in this repo):
  action `mailsync` (agents; Script Property MAIL_AGENT_KEY, never the dashboard pw) sorts each new email with Claude into
  reply / important / fyi / unimportant / junk, learns from Teach clicks + who Brad writes to (MailRules), and queues commands
  (reply/compose/move) for the agent that owns that inbox. Page actions (Brad pw): mail, mailact, maildraft, mailsend,
  mailcompose, mailsetup, mailtest (dry run: AI sorts sample items, stores nothing). Mail* sheet tabs are skipped by readAll_.
  Replies always go out from the inbox that received the thread; new emails pick the sender automatically (mailPickAccount_).
  Agents: (1) PRIMARY `mac/lifeos-mail.js` (JXA, launchd every 10 min via mac/install.sh <key>; reads Apple Mail, which has all
  four accounts incl. Cox; flags red = Needs reply, orange = Important; files FYI/Unimportant into "Life OS/FYI|Unimportant"
  mailboxes and Spam / Junk into the account's Junk mailbox;
  sends through Mail so the right account is used automatically). Logs: ~/Library/Logs/LifeOSMail.log; `--dry`, `--status`.
  (2) fallback Google agent (Apps Script project "Life OS Mail", owned by the Anchor Soul account, web app executing as the
  visitor; Config mail_agent_url / mail_agent_script). Off switch: Config mail_stop_<account> = yes (or mac / google).
  Categories (Oct 12 2026, Brad: "junk and spam into one, plus unimportant"): unimportant = real sender he doesn't need →
  archived under Life OS/Unimportant (auto mode trashes it after 14 days on Google; the Mac never trashes); junk ("Spam /
  Junk") = garbage → the inbox's Spam folder, except a thread Brad wrote in, a starred one, or someone he knows → Unimportant
  ("Kept out of Spam: …"; also his own addresses; Google agents re-check starred/Brad-wrote before any Spam move). 'spam' is a
  legacy alias of junk everywhere (rows, rules, agents). One-time migration (Script Property MAIL_CATS_V2): rows/rules saved
  before the change with old 'junk' (= archive-only) became 'unimportant', old 'spam' became 'junk'. The page sends cv=2 with
  Teach; a mailact 'junk' without it (an old tab) means Unimportant. Unimportant from someone he knows carries keep:true and
  the Google agent never auto-trashes it (UserProperty ring MAIL_NOTRASH). Agents send agentVersion 2 (MailAccounts.MacVersion);
  a v1 Mac agent gets Unimportant as its old Life OS/Junk and the Connect card asks Brad to re-run the Mac command.
  Per-account rules + the "what Brad cares about" profile (Config mail_profile) are editable on the Mail tab. Never commit
  email content or keys; the Mail tab's "Connect from your Mac" card shows the one-line install command (contains the key).
  The AI chat bubble is now Pam (see Pam notes); Pam or any Claude session can draft/send via maildraft + mailsend.
  Mail tab UX (Oct 12 2026): a brief bar (mailBrief in renderMail: "Start with X" = mailFirst — urgent, then longest waiting;
  count chips jump to sections; inbox health dot) replaced the four stat tiles; the page map is skipped on Mail. "Go through N"
  (mailTriage) = one email at a time in the modal, keys r/e/j/k/t/o, swipe right = done / left = skip on phones; after a reply
  is saved/sent from triage, "Next email →" continues. List keys on the Mail tab: j/k select, r/e/t/o act, g triage, ? help.
  Today shows mailBar() (only when someone waits on a reply or an urgent item exists). The page refreshes mail every 2 min on the Mail tab and
  every 5 min elsewhere while visible (catch-up on return, never overlapping a Done/Teach/Send); '(N)' title badge + new-mail heads-up toast.
  Re-listed rows (Why "Re-sorted…" / "You moved it back…", mailMachine) never lead "Start with", triage or the Urgent line; ages are real received ages.
  "Old emails as new" fix (Oct 13 2026): Mac agent v2 reported 'rescued' whenever its own move didn't stick (Gmail/Workspace IMAP), so the brain
  reopened old mail as Important and learned wrong sender rules. Mac agent v3 (VERSION '3') confirms a move before a rescue can count (gone from the
  inbox AND present in the filed-in mailbox), ignores mail older than 7 days and bursts of 3+ (Mail re-syncing), runs every 5 min (plist 300), and
  self-updates from Pages at most every 6 h (only a higher VERSION that passes osacompile and `--selfcheck`) — every change to mac/lifeos-mail.js must
  raise VERSION and keep --selfcheck working. The brain ignores 'rescued' from Mac agents < v3 and from cross-route Gmail thread moves; repair action
  `mailunrescue` (hours, src, account, apply=1; dry by default; counts only) re-sorts false rescues and removes the rules they taught.
  Phone alerts (Mail.js mailAlert*): new open Needs-reply (or urgent Important) mail from the last 24 h → one batched notify_ per sync (sender name +
  scrubbed subject; MAIL_ALERTED ring), quiet 9 PM–6 AM with an hourly digest after; Config mail_alerts=off disables; the email fallback
  ("🔔 Life OS · …") is filed FYI/done and never alerts.
- Default folds (Oct 2026): FOLD_DEFAULT lists reference cards that start folded on Brad's view — Ventures: buy-box / RE buy-box /
  capital plan; Home & Life: codes & IDs, utilities & accounts, insurance & claims, points & miles, hunt point tables (Nevada,
  Wyoming), points game plan, hunt planner, drive-in call rotation; Flying: flight log, checkride requirements, performance &
  loading. Opening one stores 0 in lifeos_folds so it stays open on that device. Chelsea's view never default-folds.
- More drawers (Simplify, Oct 2026; Brad: "cluttered — simplify"): each tab leads with what needs Brad; secondary cards sit in one
  closed `<details class="more-drawer">` at the bottom, built by moreDrawer(key, html, label) ("More on Money", "More on Flying"…;
  nothing was removed). Opened/closed by a tap is remembered per device in localStorage `lifeos_more`; a drawer opened by code
  (navGo's TAB_SECTION deep links incl. #bills, Today alerts, Find care ↓, ⌘K search, the page map's More chip) goes through
  moreReveal(el) and is a peek for that visit only (MORE_PEEK, reset by navGo) — never stored. Chelsea's view always shows it
  open and never writes lifeos_more. pageMap() skips drawer contents, adds a "More" chip that opens it, carries a hand-made
  row's moreReveal jumps (Money: Raise & Roth plan / Accounts / Bills & contacts) and is off on Today and Mail.
- Life OS Mail cloud agent (Oct 19 2026): Atlas's server (src/mailagent.ts in the Atlas project) is now the primary mail agent — IMAP/SMTP
  with each inbox's app password (Cox = Yahoo app password; Gmail inboxes = Google app passwords, imap.gmail.com), every 5 min, always on.
  It uses the Mac agent's mailsync contract, key and v3 rescue rules (source 'mac', agentVersion 3), so MailAccounts still says Kind/MacSync
  and the page labels that route "Atlas (always on)". Brad adds/changes inbox passwords in the Atlas menu → Mail in the cloud. The Mac agent
  can stay installed as a backup (both sorting the same mail is harmless) or be removed with the --uninstall command.
- The voice assistant formerly called Pam is now named **Atlas** (Oct 12 2026). Code identifiers (pamFrame, PAM_URL, ~/Pam on the Mac) keep the old name on purpose.
  Cloud first (Oct 12 2026): the panel reads Config kv `atlas_url` (the always-on cloud Atlas; several allowed, best first, bare host names get
  https://), probes every host's /api/health at once (CORS, then no-cors so a cloud host without CORS headers still counts; 6 s) and loads the
  first one in order that answers; the Mac (PAM_URL) is always last. Subtitle says "in the cloud" / "from your Mac"; when nothing answers the
  card offers Try again / Open Atlas directly / Use the Claude app (claude.ai/code). Set `atlas_url` with setkv — no page change needed.
  The cloud Atlas lives at https://atlas.taila89b12.ts.net (Tailscale; ATLAS_CLOUD_URL in index.html), tried right after any `atlas_url` and before the Mac.
- Spotted for you (Nov 2026, Today, Brad only, hides when empty): spottedCard() shows emails needing action that aren't on a list (+ To-do writes NextActions), opportunities, deals at a to-do stage, overdue items and stuck patterns. lifeSignals() returns the same data plus 30-day mail themes; the life-os-ux-iteration routine reads it in the signed-in browser pane to pick improvements. Added/dismissed emails live in localStorage `lifeos_spotted`. Keyword lists only here; never commit mail content or what the signals found.
- Cards (Dec 26 2026, Finances tab "More on Finances" drawer, anchor `sec-cards`, `#cards` deep link): cardStrategyCard() reads Config kv `card_plan` (JSON cards+moves, private, edited through the page's Add/Edit forms), `card_move_<id>=yes` check-offs, `card_offers` (daily scanner list, status new/interested/dismissed). 5/24 = personal cards opened in the last 24 months, "at least N" while a date is missing. Open moves feed moneyNeedsCard; fees, bonus deadlines and expiring credits feed upcomingAlerts via cardAlerts(). Chelsea's page drops all `card_*` Config keys (server filter for Config not confirmed). The scanner is Atlas's scripts/card-offer-scan.mjs (cron, independent of the Atlas process); it writes the kv and pings ntfy once per offer id. No card data belongs in this repo.
- Finances drill-down (Dec 26 2026, fin-drill.js, loaded at the end of index.html): every Budget line, group header, Fixed/Flexible/Non-monthly chip, Income/Spent tile, Cash flow category/merchant row and Dashboard spending bar opens a full-screen list of that month's transactions (by day, back, month switcher, tap a row = the normal finEditor). It hooks rendered rows by class (.fh-brow/.fh-bn, .fh-gh b, .fh-tiles) through a MutationObserver, so keep those class names. Totals always equal the line: Monarch hides Finicity-linked bank transactions from its API but counts them in budget actuals, so the gap is one labelled row (bank names come from the feed's hiddenBanks, set by Atlas src/finances.ts). Console checks: finDrillState(), finDrillBuild({kind,key,month,src}).
- Menu (Dec 26 2026, Brad: "make it look way better somehow where the broader category is clear and so is the sub categories"): the 76px rail is
  retired. Desktop ≥900px = 256px navy sidebar `#navTree`; phone/tablet = hamburger `#navMenuBtn` → slide-out `#navDrawer` (`#navTreeM` + Theme
  Auto/Light/Dark + utilities); bottom tab bar kept on phones. One tree (navTreeHtml) built from the `#navTabs` buttons + GROUPS + FIN_TABS
  (Finances children = FIN_TABS, a divider, then Bills/Trading Desk/Taxes); bold icon parents, nested children with a guide line, current parent
  auto-expanded, chevron toggles (NAVX, this visit only). navGo/finGo are wrapped to repaint it. `#subNav` pill row is hidden (menu replaces it);
  `#navTabs` stays in the DOM (hidden on desktop) because tests and active-state code read it.
- Finances edits stick (Dec 26 2026): every transaction edit (category, note, tags, needs-review, hide, recurring, split, bulk move, mark reviewed) is saved FIRST in the dashboard's own Config kv `fin_edits` (JSON {txId:{cid,cat,notes,rev,hide,rec,tags,split,sp,m,at}}; private sheet) and shown over Monarch's feed by finT(); then pushed to Monarch through Atlas (`/lifeos/finances-edit` → relay → Atlas src/praxis.ts bridge → /api/lifeos/finances-edit). m:0 = Monarch hasn't taken it; finRetry() re-sends up to 20 on each Finances load. The Dec 26 "category didn't save" bug was the Praxis bridge whitelist in src/praxis.ts missing the two finances routes (every edit 404'd). finResult() shows the outcome (dashboard + Monarch, dashboard only, or not saved).
- Finances Monarch match (Dec 26 2026): CSS block "Monarch match, Finances" at the end of the main <style> (flat underlined sub-tabs, net worth card, gray date bands over flush rows, round merchant icons, green budget bars / red over, orange accent replacing the old Finances gold). CSS only; no markup removed.
- Mail reply detection + needs-me verdicts (Dec 26 2026): Atlas's `src/mailthreads.ts` reads headers only from Brad's Sent + inbox mail (Cox over IMAP, brad@lschurches.com over the Gmail API; links threads by Message-ID / In-Reply-To / References, falls back to same subject + same recipient when a client drops the headers), judges every Life OS mail row as Needs reply / Waiting on them / FYI / Done with a one-line reason (rules only, no AI call, cached 4 min on disk) and pushes it as the 'mailstate' feed (scripts/feed-push.ts, relay KV, read like Finances: POST ATLAS_URL+'/mailstate'). Page: MS/msLoad/msOf/msHandled in index.html; mailOpen/mailWaiting skip handled mail, so an answered email leaves Needs a reply / Worth knowing / the badge / the Today bar / Go through, and sits under "You replied" (Still needs me puts it back; kept in localStorage `lifeos_ms_keep`). If they write again it returns with "They answered again <date>". A feed older than 6 h is ignored (page behaves as before). Inboxes Atlas can't read (Anchor Soul, Crosswind: Google helper only) get the brain's category only, no reply check. Test: node scripts/test-lifeos-mailstate.mjs (Atlas repo). No mail text is stored in this repo.
- Talk to the page (Dec 28 2026, wk-voice.js): the orb (#aiFab) no longer opens Atlas; tapping it starts browser speech recognition
  (SpeechRecognition/webkitSpeechRecognition; iOS restarts each phrase) with a listening panel (#avPanel: live transcript, typed/dictation
  fallback box, mic-blocked message). avParse() turns phrases into the workout functions (log a set with reps/weight, edit weight/reps,
  add/remove set, add/remove/swap movement, 1 mile run, 45/60/75/90 session, next block, start/stop) and food phrases into the food-tracker
  worker's `log` action. Every change shows a toast with Undo (workout = localStorage snapshot of lifeos_wk_state/lifeos_wk_hist; food =
  delete the added ids). ⌘J and the Atlas panel buttons still open Atlas. Tests: simulated transcripts in a headless browser.
- New Monarch accounts flow in by themselves (Dec 31 2026): Atlas src/finplaid.ts adds any account in the nightly Monarch snapshot that is not in data/monarch/known-accounts.json (baseline of Dec 31) and not covered by Plaid, plus its holdings, with `owner` (Chelsea when the name says so, or when it is a new Robinhood / Roth IRA account; Brad's are all in the baseline). finAccts / finInv show owner and "new". Cron 12:00 UTC runs scripts/monarch-new-account-check.ts (confirms it is in the feed, forces a relay push, pings Brad once; `--selftest` fakes a new Chelsea Roth IRA and must print IN LIFE OS owner=Chelsea).
- Faith tab = Daily Office (Jan 1 2027, Brad): office* helpers + `.of-*` CSS. Weekday timeline worked back from Reno by 9:00 (up 5:45, lights out 9:45), Saturday Sabbath version, morning office (Psalm/day, Bible-in-a-year, WSC catechism rotation, weekday intercession themes with NO names), checklist + streak in Config kv `office_log` (JSON {ymd:"id,id"}, 120 days) and `office_top3`. Old habits/prayer/journal cards + research sources sit in "More on Faith". Never copy prayer names or journal text into these keys (vault-only).
