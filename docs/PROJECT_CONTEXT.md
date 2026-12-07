# Project Context

Keep this file concise and evidence-based. Update current state in place, append decision-log entries, and never store secrets.

## Project Identity

- **Project name:** Prosodos
- **Repository:** github.com/0xNexuz/prosodos
- **Project description:** Verifiable income statements for people paid onchain. Reads payments a Solana wallet received, values each at the receipt-day price in the owner's currency with CoinGecko data, and lets a third party verify the result.
- **Current workflow stage:** DEVELOPMENT
- **Overall status:** Milestones 1-3 IMPLEMENTED. CoinGecko VERIFIED live. Solana payment reading BLOCKED on a wrong RPC setting. Devnet stamping UNVERIFIED live.
- **Last updated date:** 2026-12-04

## Git State

- **Branch:** main
- **Live URL:** https://prosodos.vercel.app (Vercel project `prosodos`, team `xreyys-projects`, production branch `main`, auto-deploys on push). Owner set `COINGECKO_API_KEY`, `COINGECKO_API_PLAN`, `SOLANA_RPC_URL` on 2026-12-04. `/api/health` shows `SOLANA_RPC_URL` currently points at **devnet**; it must be a mainnet URL.
- **Last verified milestone:** M2 interface (unit tests, typecheck, build, browser run of the sample flow at 1280px and 375px)

## Hackathon Context

- **Competition:** Long Tail: a CoinGecko API Hackathon on Solana
- **Organizer:** CoinGecko API and Superteam (Superteam Earn)
- **Track entered:** Consumer Apps with CoinGecko Data
- **Prizes (this track):** 1st $3,000 USDC, 2nd $2,000, 3rd $1,250, each plus a Lite API plan; 4th and 5th Analyst plan only
- **Deadline:** 15 Dec 2026, 23:59 UTC (00:59 on 16 Dec, Lagos). Results 22 Dec.
- **Judging (from the listing):** usefulness for a specific user; CoinGecko data drives the product and is used well; works end to end and a judge can run it from the README; meaningful Solana integration; clear UX and a clear 3-minute story. Track lens: could someone new to crypto use it without help?
- **Rules known:** working product that uses Solana; credit CoinGecko data; a re-skinned Builder Kit recipe is not eligible.
- **UNKNOWN:** exact submission form fields (video length limit, repo rules, whether all code must date from 1 Dec). Other entrants' READMEs suggest a video of 3 minutes or less and code from 1 Dec onward. Check the submit form.
- **Official source:** https://superteam.fun/earn/hackathon/long-tail

## Strategic Decisions

- **Selected idea:** Proof of income for a third party (landlord, bank, embassy), not a tax tool.
- **Why:** real, urgent user need; CoinGecko history in local currency is load-bearing; the verifier needs no crypto knowledge, which matches the track lens.
- **Rejected alternatives (already exist):** real sell-out value of a wallet (ExitScore, wallet-forensics); dead-token graveyard (SolGraveyard, Necropolis, Graveyard Protocol); tokenized-stock version comparison (chaconne.xyz, tokenizedxonchain).
- **Closest neighbour:** Quitus (sealed crypto tax reports). Keep clear distance: no gains, losses or filing. "Crypto tax tool" is also one of the track's own starter ideas.
- **Target users:** freelancers, bounty winners and DAO contributors paid on Solana, especially outside the US/EU.

## Architecture Decisions

- **Stack:** Next.js 15 (App Router), TypeScript strict, Vitest. No database in M1.
- **Core flow:** `collectIncoming` (Solana RPC) -> `buildPriceBook` (CoinGecko) -> `buildStatement` (pure) -> fingerprint (SHA-256 of canonical JSON).
- **Income rule:** a balance increase counts only when the wallet did not sign the transaction.
- **Pricing:** listed coin -> `/coins/{id}/market_chart/range` daily in fiat. Long tail -> top pool `/onchain/.../ohlcv/day` in USD, converted with a daily rate derived from bitcoin in both currencies. Fallback up to 3 earlier days, flagged.
- **Confidence rules:** thin if liquidity < $25,000 or payment > 10% of that day's pool volume; only solid lines enter the verified total.
- **Security assumptions:** read-only; no private keys ever; CoinGecko key server-side only; upstream errors are not echoed to clients.
- **Constraints:** closed token accounts are invisible; 400-transaction cap per request; daily (UTC) prices.

## Development Progress

- **Approved scope:** core use case plus items 1-6 below; 7-8 stretch.
  1. Wallet ownership proof (signed message)
  2. Verify page that re-checks payments on chain
  3. Price evidence and confidence tag per line
  4. Stability summary
  5. Owner chooses period and which payments to include
  6. Local currency first
  7. (stretch) Anchor program for attestations with revoke
  8. (stretch) Built-in tamper test on the verify page
- **Completed (M1, IMPLEMENTED):** engine for items 3, 4, 5 (exclusions via API), 6; sample statement; plain first screen; API route with input validation.
- **Completed (M2, IMPLEMENTED):** designed single-column interface (IBM Plex, self-hosted via @fontsource; light "paper" theme); period presets (3/6/12 months); tick/untick payments with instant re-total in the browser via `withExclusions` (no network); per-payment "Why this value?" details; label legend; loading, error and empty states; phone layout.
- **Completed (M2b, IMPLEMENTED, owner-requested redesign 2026-12-04):** illustrated single-page story built from six owner references: paper/ink/red poster type (Anton + IBM Plex), hero machine printing a tape of payments (inline SVG, animated), dark "Why" section with loose papers, four keycap steps that navigate the page (key 4 "Prove" marked coming next), clipboard form, statement as an open booklet with ink stamp, sticky summary and machine-readable footer line. Motion is CSS only (transform/opacity), with a reduced-motion fallback. No third-party characters or artwork were reproduced.
- **Completed (M2c, IMPLEMENTED, second owner-requested redesign 2026-12-04; supersedes M2b visuals):** owner said the references were not used well and CoinGecko's role was invisible. Each reference is now a full scene: red ribbon pouring from a machine with four pressable step frames (hero); a rotating whirl of papers around an original mascot, Tally the receipt (why); an isometric key city with moving coins, each key a link (how); a dedicated dark "Every number comes from CoinGecko" section with the three questions the data answers and a currency ticker (prices); the form on a kraft folder with clipboard and snapshot (make); the statement as a navy passport with wallet portrait, handwritten fields, fingerprint barcode and a round "priced with CoinGecko data" stamp (result); a three-ink print of landlord, bank and embassy (prove). CoinGecko is named in the hero ribbon, step 2, the prices section, the loading message, the statement stamp and the footer. No third-party characters, logos or artwork are reproduced.
- **Pending:** live-run check (M1b, owner has not reported a result yet); ownership proof + onchain anchor + verify page (M3); PDF with QR (M4); demo video and submission (M5).
- **Known blockers:** none. The build environment cannot reach CoinGecko or Solana, so live checks must run on the owner's machine or a deployment.

## Verification

### Tests Actually Executed

| Date | Command or check | Environment | Result | Evidence or notes |
|---|---|---|---|---|
| 2026-12-02 | `npx vitest run` | Cloud workspace, Node 22 | 25/25 passed | incoming, pricing (mocked HTTP), statement, fingerprint |
| 2026-12-02 | Planted bug (removed the "received only" filter) then `vitest run` | Same | 3 tests failed as expected | Confirms the suite can fail; change reverted |
| 2026-12-02 | `npx tsc --noEmit` | Same | No errors | |
| 2026-12-02 | `npx next build` | Same | Build succeeded | |
| 2026-12-02 | `next start` + curl: sample, invalid wallet, missing key, over-long period, home page | Same | 200 sample; 400; 503; 400; 200 | Sample total 14,119,500 NGN matches hand calculation |

| 2026-12-03 | `npx vitest run` | Cloud workspace, Node 22 | 29/29 passed | adds `withExclusions` == full rebuild, format helpers |
| 2026-12-03 | `npx tsc --noEmit`, `npx next build` | Same | Clean | |
| 2026-12-03 | Playwright (Chromium) on `next start`: sample flow at 1280x900 and 375x812 | Same | Pass | Total ₦14,119,500 -> ₦12,319,500 after unticking first payment; fingerprint changes and is restored on re-tick; no horizontal overflow; no console errors; invalid address shows the plain error |

| 2026-12-04 | Redesign: `vitest` 29/29, `tsc`, `next build`, Playwright at 1280x900 and 375x812 | Cloud workspace | Pass | Key 3 loads the sample and lands on Payments; key 1 focuses the wallet box; untick/re-tick totals and fingerprint behave as before; no horizontal overflow; no tap target under 32px; no console errors; reduced-motion shows the full artwork |

| 2026-12-04 | Second redesign: `vitest` 29/29, `tsc`, `next build`, Playwright at 1280x900 and 375x812 | Cloud workspace | Pass | Pressing key 3 in the city loads the sample and lands on Payments; step 1 focuses the wallet box; totals and fingerprint behave as before; no horizontal overflow; no tap target under 32px; no console errors; reduced-motion shows the complete ribbon |

| 2026-12-04 | Vercel production deploy of `ccdbdf0`; fetched `/`, `/api/statement?sample=1`, `/api/statement?wallet=<valid>` | prosodos.vercel.app (via Vercel-authenticated fetch) | 200, 200 (fingerprint d8a89447… matches local), 503 with the plain "no key" message | Anonymous public access not separately confirmed |
| 2026-12-04 | Limiter: 7 real-wallet requests from one address with a dummy key and unreachable RPC | Local `next start` | 502 x5 then 429 x2; dummy key absent from logs | Upstream failure returns a generic message |
| 2026-12-04 | Audit probe (not committed): self-made token with $26k liquidity and $120k day volume, paid from a second wallet | vitest | Counted as income (₦15,000,000) | Confirms finding H2 |

| 2026-12-04 | `vitest` 42/42 (adds RFC 8032 signature vectors, memo layout, share link, anti-inflation, round-trip payer), `tsc`, `next build` | Cloud workspace | Pass | |
| 2026-12-04 | Full stamp -> share link -> verify -> tamper -> restore in Chromium at 1280 and 375 wide, against a local stand-in for devnet that independently parses each transaction and checks its signature | Cloud workspace | Pass | Verdicts: "Sample checks out" -> "Do not rely on this" -> restored. Share link 1,689 characters. SIMULATED network, real code path |
| 2026-12-04 | Forgery attempts sent straight to `/api/verify`: edited line; self-consistent fake with recomputed totals and fingerprint; sample relabelled as real; missing stamp | Local | All four returned "problem" | The self-consistent fake passes the document check and fails the stamp check, as designed |
| 2026-12-04 | `GET https://prosodos.vercel.app/api/health` | Production | CoinGecko token lookup OK (SOL, coin id wrapped-solana, top pool present); NGN history OK (1 USDC = 1,355 NGN); pool candles OK; devnet reachable; **`SOLANA_RPC_URL` points at devnet, must be mainnet**; stamping address `9xdozesanVJarwJUzeQWmC5scb6SeveACwVsoqXtt6jB` holds 0 test SOL | First real evidence of the CoinGecko integration |

| 2026-12-04 | `GET /api/health` after owner fixed the RPC | Production | All green: Solana mainnet; devnet; stamping address holds 5 test SOL; CoinGecko token, history and pool calls OK | |
| 2026-12-04 | `GET /api/statement` for an address with no mainnet payments | Production | 200, empty statement | Mainnet read path runs; real payments still untested |
| 2026-12-04 | `vitest` 50/50 (adds payer tracing, payer judgement, offline seal) | Cloud workspace | Pass | |
| 2026-12-04 | Network-wipe drill against the local stand-in: stamp, wipe the network, verify | Local | With seal: still passes, says the public copy could not be read. Without seal, with an edited figure, or with a made-up seal: "problem" | SIMULATED network |

### Integration and Evidence Status

- **Real integrations verified:** CoinGecko (three endpoints, live key, real responses).
- **UNVERIFIED:** a full real-wallet statement; live devnet stamp (not yet run; stamping address unfunded); signing with a real browser wallet; Solana mainnet reads; CoinGecko live responses (code follows the documented shapes for tokens/multi, market_chart/range and pool ohlcv); NGN availability in historical data on the Analyst plan.
- **Simulated:** the sample statement uses invented payments and prices, labelled as such in data and UI.

## Decision Log

### 2026-12-02 — Enter Consumer Apps with Prosodos

- **Decision:** Build Prosodos for the Consumer Apps track.
- **Reason:** specific user and need, load-bearing CoinGecko data, strong fit with the "new to crypto" lens.
- **Alternatives considered:** three ideas rejected as already built (see above).
- **Status:** APPROVED by Eleazar

### 2026-12-02 — Income = balance increases the wallet did not sign

- **Decision:** Use recorded pre/post balances and the signer flag instead of parsing transfer instructions.
- **Reason:** works for any program (streams, multisigs, Token-2022) and cleanly excludes swaps.
- **Impact:** payments the owner triggered themselves (for example claiming a stream) are excluded by default; consider an opt-in later.
- **Status:** APPROVED (within build authorization)

### 2026-12-03 — Re-total in the browser, not on the server

- **Decision:** when the owner ticks or unticks a payment, totals, months, stability and the fingerprint are re-derived client-side from the lines already loaded.
- **Reason:** re-reading a wallet takes many RPC and CoinGecko calls; the summary depends only on the lines. A test proves the result equals a full rebuild.
- **Status:** APPROVED (within build authorization)

## Audit 2026-12-04, and what has changed since

- **H1 live paths:** CoinGecko now VERIFIED. Solana reads BLOCKED (owner's RPC URL is devnet). Still open.
- **H2 inflation:** FIXED and tested. Only CoinGecko-listed coins reach the headline; unlisted tokens are a separate figure; payments from a sender the wallet paid are never counted. Residual: laundering through a third wallet is not detected, and a statement shows receipts, not who paid or why.
- **H3 proof:** IMPLEMENTED (ownership signature, server-recomputed stamp on devnet, verify page with four checks and tamper test). Live run still needed.
- **M1:** statement cache added (10 min, per instance); limiter still in-memory. Long wallets can still hit the 60s limit.
- **M2:** unchanged, but it now only affects the separate "smaller tokens" figure, not the headline.
- **M3:** unchanged. **L1** ticker fixed; list still not validated. **L3** headers added. **L4** README partly updated.
- **Limits worked on 2026-12-04 (owner request):**
  - *Money round a circle through a middle wallet:* each payer wallet is now profiled (one RPC call; up to three more for short-lived wallets). A payer funded by this wallet, or by a wallet this wallet paid, is never counted. A payer created under 30 days before paying is counted but flagged, on the statement and to the checker. Residual: chains longer than one middle wallet, wallets aged in advance, and payers beyond the first 12 are not caught. UNVERIFIED on live data.
  - *Stamp on a test network:* every stamp now also carries Prosodos's own signature (a seal) inside the link, checkable with no network. `STAMP_NETWORK=mainnet` switches to permanent stamps once the stamping address holds real SOL; not switched on (needs owner funds).
- **Design decisions:** (1) the server never stamps figures sent by a browser; it rebuilds the statement and stamps only if it matches what the owner signed. (2) The share link carries the whole statement in its fragment, so nothing about a person is stored server-side. (3) The devnet stamping key is derived from a server secret so no key is ever pasted or stored in a file.

## Next Action

- **Next recommended action:** owner changes `SOLANA_RPC_URL` to a mainnet URL and redeploys; presses "Stamp this sample" on the live site (fund the stamping address from the devnet faucet if it says it is out of test funds); then runs one real wallet end to end.
- **Next authorized action:** fix anything those runs reveal; then README refresh, PDF polish, demo video, submission inside the approved scope.
- **Approval boundary:** deploying (Vercel), spending SOL for onchain anchoring, recording or submitting the entry.

## 2026-12-04 — first real mainnet runs, audit 3

Status labels: VERIFIED = observed on the live site today; UNVERIFIED = not yet observed.

**VERIFIED on https://prosodos.vercel.app (public donation wallets published by GiveWell and Rainforest Foundation US):**

| Run | Transactions read | Payments | Tokens | Payers | Solana | CoinGecko | Payer checks | Total |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 6 months, USD | 48 | 36 | 3 | 24 | 1.0 s | 0.5 s | 0.2 s | 1.8 s |
| 12 months, NGN | 84 | 56 | 4 | 41 | 1.1 s | 0.6 s | 0.1 s | 1.9 s |
| 12 months, GBP | 198 | 149 | 10 | 73 | 2.1 s | 0.8 s | 0.1 s | 3.1 s |
| 24 months, NGN (after fixes) | 396 | 326 | 33 | 113 | 4.2 s | 2.0 s | 0.4 s | 6.7 s |

Timings come from the `Server-Timing` and `X-Prosodos-Work` response headers on `/api/statement`.

**Found in real data and fixed (commit 8a1d2be, 55 tests):**
- Spam dust and address-poisoning transfers (108 of 326 in the 24-month run) were listed as payments and could appear as "repeat payers". Transfers under 10 US cents are now flagged `dust`, never counted, hidden from the list, and covered by the fingerprint.
- Fake tokens named with look-alike letters or a right-to-left trick (imitating USDT) kept their misleading name. Unlisted tokens with such names are now shown as "Unlisted token (misleading name)".
- Payer checks went to the most frequent senders (spammers) and covered 12 wallets. They now go to the 40 biggest payers by value.
- Period limit raised from 12 to 24 months; transaction cap raised from 400 to 1000 (the 1000 figure is extrapolated from ~11 ms per transaction, not measured).

**Open findings:**
- M: the share link carries the whole statement. Measured: 7,806 characters for 32 payments, 39,800 for 218. Works in a browser, too long for SMS, QR codes and some chat apps. A short link needs server storage, which reverses the "nothing stored" decision. Owner decision.
- M: payer checks cover the 40 biggest payers only; longer funding chains and pre-aged wallets are not caught.
- UNVERIFIED: live devnet stamp, real-wallet signing, and the verify page against a live stamp. Needs a browser wallet (Eleazar).
- UNVERIFIED: a wallet with more than 400 transactions in the period.

## 2026-12-04 — pages instead of one long scroll

Requested by Eleazar. The home route now shows one page at a time (Start, Why, How it works, Prices, Your statement) with a menu, next/previous buttons and working back button (`#why`, `#how`, `#prices`, `#make`). Form and statement state survive page changes because sections are hidden, not unmounted. Old in-page links (`#result`, `#payments`, `#prove`) open the statement page. VERIFIED locally with a Playwright click-through on 1366 and 390 px widths; no horizontal overflow, no page errors.

## 2026-12-04 — short links, QR and PDF (decision reversed: stamped statements are now stored)

APPROVED by Eleazar: keep stamped statements so links can be short. Private Vercel Blob store `prosodos-statements` (store_iXAHCjqHw4hqOdEw, iad1) connected to the project; `BLOB_READ_WRITE_TOKEN` is set by Vercel. Stamp returns `short`; `/s/<name>` redirects to `/verify?s=<name>`; `/api/s/<name>` serves the stored statement; the check page still recomputes the fingerprint and reads the stamp, so a stored copy that was altered would fail the check. Long in-link form remains as fallback. Stamp panel shows the short link, a QR square and "Save as PDF"; print stylesheet gives a two-page A4 document for the 13-payment sample. `/api/health` has a `storage` probe (write + read back).

IMPLEMENTED and VERIFIED locally with storage calls stubbed (stamp → short link → check page → paste short link; PDF rendered). UNVERIFIED: a real stamp writing to the live store and its short link opening.
Also fixed: check page opened without a link now asks for the link instead of showing an error.

## 2026-12-06 — proof path VERIFIED live (Eleazar, phone, real wallet)

- Real mainnet wallet, 24 months, NGN: 2 payments counted, 5 dust transfers left out, headline ₦68,786.
- Owner signed in a real wallet; stamp sent on devnet: tx `4VoFeTCK…2F5rx`.
- Stored in the private store and served by short link `/s/jYeneB7VY9F` (fetched from the live site: statement, seal and owner signature all present).
- Check page showed GENUINE with all five checks green; the edit test (total changed to ₦1,068,786) showed DO NOT RELY ON THIS with three checks failing; restoring returned GENUINE. Evidence: Eleazar's screenshots.
- Not independently re-read by the assistant: the devnet transaction itself (the workspace cannot reach Solana); the live check route read it.
- Still UNVERIFIED: PDF from a real browser; a wallet above 400 transactions.
- Next: README final pass, confirm submission form requirements, demo video (3 minutes or less), submit before 15 Dec 23:59 UTC.

## 2026-12-06 — real PDF download, wallet reason, tamper label

- Eleazar reported "Save as PDF" did nothing on his phone (browser print is unavailable in phone and wallet-app browsers). Replaced by a server-built PDF: `GET /api/pdf/<short name>` (pdf-lib, built-in fonts, amounts shown with the currency code). One to two pages for the sample. Unit-tested.
- Stamp panel now explains why the wallet opens before it opens (prove ownership, message not payment, Prosodos pays the fee).
- Tamper view labels the average line "From the original statement".
- OPEN decision: stamp on mainnet. Needs real SOL sent to the stamping address and `STAMP_NETWORK=mainnet`. Not authorized yet.

## 2026-12-06 — decisions, live re-check, demo video

- DECISION (Eleazar): stamping stays on devnet for the submission.
- VERIFIED by the assistant from the live site: `GET /api/verify?s=jYeneB7VY9F` returns `genuine` with all five checks true; with `&edit=1` it returns `problem` (document, stamp and owner checks false). `GET /api/pdf/jYeneB7VY9F` returns a valid PDF.
- Demo video made (2:15, 1920x1080, narrated, captioned). Not stored in the repo. Footage is the real interface showing responses recorded from the live site: a public charity donation wallet for the statement, and Eleazar's own stamped statement for the proof, check and tamper scenes. Problem figures: Stripe survey (57% of 2,300+ independent workers in 20 countries would accept stablecoin payouts) and IMF June 2026 (Nigeria about 60% of sub-Saharan stablecoin inflows).
- Submission form fields still UNKNOWN: the listing page does not expose them without signing in. Known: submit on Superteam Earn by 15 Dec 2026 23:59 UTC.

## 2026-12-07 — outside judging (brutal-judge) and fixes

Three fresh agents judged commit 504f4e0: 60/100, top quarter of roughly 135+ entries, with two same-idea entries in the track. Report: `~/brutal-judge-reports/long-tail/2026-12-07-0915.md` (rivals are named there only).
Video uploaded by Eleazar: https://youtu.be/ahImiQ2GJtg. APPROVED by Eleazar: fixes 2 to 8.

IMPLEMENTED (70 unit tests, typecheck, build):
- README rewritten: 5 screenshots, video, proof run, accurate tag table and limits (the listing requires 2 to 4 screenshots).
- Credit now reads "Data by CoinGecko API" with a link on the statement, check page, footer and PDF.
- Health storage probe writes a different note per minute (the failure was a cached read of an overwritten note; storage itself was fine).
- Busy wallets: chain reading has a 30 second budget, reads the wallet and funded token accounts first, tolerates failed calls, and returns a partial statement with a warning instead of an error.
- Listed coins must have traded at least $50,000 that day, and the payment must be no more than 10% of the day's volume, to count (volume from market_chart).
- Exchange-like payers (latest 25 transactions inside one hour) are flagged, summed separately, never listed as regular payers; the checker is told. Still counted, because an employer paying from an exchange is common.
- Long-tail tokens priced from the hour of arrival (pool hourly candles) for up to 24 payments.
- New optional fields (`payerBusy`, `totals.busyPayerMinor`, `source.at`) are written only when set, so statements stamped earlier still verify.
OPEN: stamping key is still derived from the CoinGecko key; changing either after stamping invalidates seals. Sample stamps can be repeated (5 a minute per address).

## 2026-12-07 — second outside judging and fixes

Run 2 at 4e34fcd: 62/100 after appeal (report `~/brutal-judge-reports/long-tail/2026-12-07-1000.md`). Confirmed loophole: in a long-form link the monthly summary, token names, notes and warnings could be edited and the check still said genuine; a short link's data could be fetched and repacked that way.
APPROVED by Eleazar ("fix all you can"). IMPLEMENTED (82 tests, typecheck, build):
- Statement version 2: the fingerprint also covers months, stability, warnings, and each line's signature, symbol and note. Version 1 statements keep their fingerprint and still verify.
- `checkDocument`: recomputes total, months and stability from the payments for every version, and compares the copy with the one kept at stamping when there is one. Catches edits to version 1 names and warnings too.
- `/api/verify?s=<name>&edit=avg` and `&edit=name` demonstrate those edits being caught.
- Warnings are shown to the checker on the check page and printed on the PDF.
- Partial statements: `covered.from` records the first day read; monthly figures use that span.
- README: 4 screenshots (listing limit), payer-check wording corrected; Prices page heading now "Every price comes from CoinGecko."
NOT fixed: devnet stamp (owner decision); payer trace depth; listed-coin airdrops count unless unticked; video predates these commits; stamping key derived from the CoinGecko key.

## 2026-12-07 — third outside judging and fixes

Run 3 at cc213fe: about 64/100 from the judge (no appeal run). Found by running the code: (A) a payer with 25+ transactions is never traced, yet the check text said none was owner-funded; (B) the 10% volume rule was per payment, so split payments got round it; (C) a version 1 statement repacked with no stamp reference could be edited and still read genuine; (D) the long-link fallback blanked notes, which version 2 fingerprints cover, so it failed its own check; (F) unticking own-money payments hid them from the reader.
IMPLEMENTED (86 tests, typecheck, build): B per token per day; C version 1 statements must match the kept copy; D long links carry the statement whole; F own-money count ignores ticking; A wording now says long-history payers are not traced. Landing copy "Nothing to install" replaced.
NOT fixed: A itself (tracing long-history payers), devnet stamp, key derivation, video predates the code.

## 2026-12-07 — fourth outside check (attack run) and fixes

Run 4 at 0fb19cf, a fresh agent attacking the check by running the code: 112 of 112 edited statements were rejected (version 1 and 2, long links, made-up stamp references, valid seals). Its rubric: 7, 8, 8, 7, 7 (74/100, single judge, no appeal). Gaps it proved: thin-coin payments split across days; volume rule silently skipped when CoinGecko had no volume or the dollar rate failed; own-money count never shown to the reader; a link can be forwarded by someone who is not the owner while the text said "the person who shared this"; short names derivable from the public stamp; network label could be relabelled; verdict "Genuine" while payers are untraced.
IMPLEMENTED after run 4 (88 tests): new short names are random, with a separate unserved kept copy filed by stamp (older links still load); own-money count shown in the payer check and PDF; note when volume was unavailable; owner and verdict wording say what is and is not proven; network taken from the kept copy; README lists the remaining limits.
UNVERIFIED: a fresh stamp on the live site after the storage change (needs a browser). NOT fixed: tracing long-history payers, cross-day splitting, devnet stamp, key derivation, video predates the code.

2026-12-07: Demo video remade on the current build (2:30; 88 tests, five CoinGecko endpoints, payer flags, check recomputes monthly figures). Uploaded by Eleazar: https://youtu.be/P2Q0_97bTxU (replaces ahImiQ2GJtg). README link updated.

2026-12-07: Added "Your recent statements": statements stamped in a browser are remembered on that device (localStorage, max 12, no account) and listed on the make page and the empty check page with Copy link, Open check, Download PDF and Remove. IMPLEMENTED and checked locally in a browser at 1280 and 390 wide; 93 tests pass. Not cross-device by design (owner decision: no wallet sign-in yet).

2026-12-07: Audit fixes: shared-device warning and "Clear this list" on Your recent statements; browser list name rule matches the server (8 to 16); README test count 93. VERIFIED live: stamp e3sEZs6zrcK (version 2, tx 4FfBYMS…, devnet) returns genuine with an exchange-like payer note, and its PDF route returns a PDF. Eleazar confirmed the recent list and PDF work on his device.

2026-12-07: Check page now offers Download PDF when opened by a short link and the verdict is not a problem (Eleazar reported it was missing there). Checked locally at 390 wide with a genuine and a failed result.

2026-12-07: "Try to cheat" button now shows only on sample statements; on a real statement it appears only when the link carries ?try=1 (owner request: it looked unserious on real statements). The /api/verify edit links are unchanged.
