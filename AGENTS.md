# Tony's Holding — mandatory engineering workflow

Every change (including hotfixes, configuration, SQL, design and release) follows Development → UX → QA → Release. Use a branch and pull request. Never push application fixes directly to main, deploy around the gate, disable failing tests, or mark skipped tests as passed.

- Development: inspect requirements, scope and security; build the exact candidate; add regression tests for changes. Preserve existing APIs and data.
- UX: compare with frozen Holding design references; check light/dark, mobile/desktop/landscape, fixed headers/actions, loading/error/empty states, accessibility and screenshots. UI tests exercise candidate code, not the live production site.
- QA: run regression tests and isolated functional flows; use Android emulator for applicable APKs. Verify media, authentication, trip lifecycle, API and offline recovery when changed; use synthetic accounts and no production writes. Attach logs and screenshots; report untested scenarios as NOT RUN. Device/Android Auto DHU, push, passkey and Cast require suitable environment and evidence.
- Release: all applicable checks must pass on the same commit, and outstanding acceptance gaps must be explicitly resolved. No production deployment or distribution of a new final release on failure, cancellation, missing evidence or an unapproved exception. Debug candidates are not final releases.
- Failure: open/deduplicate defect; document reproduction, expected/actual, severity, commit, evidence. Fix on branch, rerun all gates, then approve. Linear is the work tracker; GitHub issue is the automated fallback until a scoped Linear integration is configured.

The jobs in Holding Quality Gate are automated checks, not independent LLM agents. Branch protection and deployment protection are separate administrative controls; do not claim global enforcement until enabled. Existing legacy direct deploy pathways must be migrated to this gate. No production credentials are passed to PR tests.
