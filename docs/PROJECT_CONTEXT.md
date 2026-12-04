# Project Context

Keep this file concise and evidence-based. Update current state in place, append decision-log entries, and never store secrets.

## Project Identity

- **Project name:** Prosodos
- **Repository:** github.com/0xNexuz/prosodos
- **Project description:** Verifiable income statements for people paid onchain. Reads payments a Solana wallet received, values each at the receipt-day price in the owner's currency with CoinGecko data, and lets a third party verify the result.
- **Current workflow stage:** DEVELOPMENT
- **Overall status:** Milestones 1-2 IMPLEMENTED; live integrations UNVERIFIED
- **Last updated date:** 2026-12-04

## Git State

- **Branch:** main
- **Live URL:** https://prosodos.vercel.app (Vercel project `prosodos`, team `xreyys-projects`, production branch `main`, auto-deploys on push). No env vars set yet, so real-wallet lookups return the "no key" message.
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

### Integration and Evidence Status

- **Real integrations:** none verified yet.
- **UNVERIFIED:** Solana mainnet reads; CoinGecko live responses (code follows the documented shapes for tokens/multi, market_chart/range and pool ohlcv); NGN availability in historical data on the Analyst plan.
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

## Audit 2026-12-04 (hackathon-readiness level): 51/100, NO-SHIP yet

- **H1** Live Solana and CoinGecko paths never run against the real services (`collectIncoming`, `buildPriceBook`).
- **H2** Income can be inflated: pay yourself from a second wallet, or in a self-made token with staged liquidity and volume (`classify`, `RULES`). Probe confirmed.
- **H3** The proof mechanism (ownership signature, onchain anchor, verify page) does not exist yet; the UI already says a third party can check the statement.
- **M1** Limiter is in-memory per instance; no response cache; a busy wallet can exceed the 60s function limit.
- **M2** Liquidity check uses today's liquidity, not liquidity on the day of receipt.
- **M3** Anyone can view any wallet's income preview (public data, but aggregated).
- **L1** Currency list not validated against CoinGecko's supported list; ticker shows KES, which the form does not offer. **L2** Minor units assume two decimals. **L3** No CSP or security headers. **L4** README predates the redesign.
- **Order of work:** live run (H1) -> stricter counting + self-payment flag (H2) -> M3 milestone (H3) -> cache and durable limiter (M1) -> PDF, video, submission.

## Next Action

- **Next recommended action:** owner runs the app locally with the CoinGecko key and a real wallet to verify the live path (M1b); then M3 (ownership proof, onchain anchor, verify page).
- **Next authorized action:** continue milestones M3-M5 inside the approved scope.
- **Approval boundary:** deploying (Vercel), spending SOL for onchain anchoring, recording or submitting the entry.
