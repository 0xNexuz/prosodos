# Project Development Instructions

## Persistent project context

- Read `docs/PROJECT_CONTEXT.md` before relevant research, planning, architecture, implementation, verification, or submission work.
- Reuse established decisions and completed research. Do not repeat them without new evidence, staleness, contradiction, or explicit user instruction.
- Respect approved architecture decisions. Do not reconsider or replace them without new evidence or explicit user approval.
- On continuation or recovery requests, inspect the current branch, `HEAD`, and working-tree status; never assume local changes are committed.
- Recover the latest verified milestone, implemented-but-unverified work, blockers, approved scope, and next authorized action before making changes.
- Preserve the existing approved UI unless the user requests a redesign or correctness, accessibility, security, or usability requires a change.
- Match inspection and verification to the requested scope.
- Maintain evidence honesty. Distinguish `PLANNED`, `PROPOSED`, `APPROVED`, `IMPLEMENTED`, `VERIFIED`, `SIMULATED`, `UNVERIFIED`, and `BLOCKED`. Never claim a test, deployment, integration, or milestone succeeded unless it was actually verified.
- Update `docs/PROJECT_CONTEXT.md` after material decisions, verified milestones, changed blockers, or changed evidence status.
- Do not deploy, publish, submit, spend funds, or modify external systems without explicit authorization.

## Repository rules

- Commits are authored as the repository owner. Never add AI co-author or "generated with" lines to commits or pull requests.
- Never commit secrets. The CoinGecko key is read only on the server from `COINGECKO_API_KEY`; it must never reach client code, logs or error messages.
- User-facing copy uses plain language with no crypto jargon. The track's test is whether someone new to crypto could use it without help.
- Sample data must always be labelled as invented, in the data and on screen.
- Do not add tax, gains or filing features. The product is proof of income for a third party.
