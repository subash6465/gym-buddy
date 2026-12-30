# API and release review

```mermaid
flowchart LR
  App["Expo web and native screens"] -->|"Account session and task inputs"| API["Node HTTP API"]
  App --> Local["Per-account device activity cache"]
  API --> DB["SQLite accounts, profiles, plans and reviews"]
  API -->|"Task inputs and the user's provider key"| AI["OpenAI, Claude or Gemini"]
  AI --> Preview["Validated estimate, reply or proposed change"]
  Preview --> App
```

Start at `src/app` for screens and route transitions, `lib/auth.tsx` for account and request flows, and `lib/store.tsx` and `lib/persistence.ts` for device activity. `server/index.mjs` configures startup. `server/api.mjs` dispatches routes and `server/accounts.mjs` owns accounts, sessions and stored provider credentials. See [model routing](ai-model-routing.md) for provider selection and [the previous audit](codebase-audit.md) for broader client and deployment notes.

## Component and data map

| Boundary | Where to trace it |
| --- | --- |
| App startup and session | `src/app/_layout.tsx` and `lib/auth.tsx` restore a saved API token. Native stores the token in SecureStore. Web uses localStorage. `lib/apiUrl.ts` selects the API URL and `lib/request.ts` applies request deadlines and error handling. |
| Activity and guided logging | The tab routes call the account-scoped store. `lib/persistence.ts` validates device snapshots and restores legacy data. `components/WorkoutLogger.tsx`, `components/WorkoutExerciseEditor.tsx`, and `shared/workout-validation.mjs` handle workout entry and validation. |
| Account, plans and nutrition | `server/accounts.mjs` persists profiles, approved plans, encrypted provider keys and reviews. `server/planning.mjs`, `server/nutrition.mjs` and the approval modules validate generated plans and protect the approval boundary. |
| AI and reviews | `server/ai-policy.mjs` and `server/ai.mjs` select a model and send task inputs to the user's provider. `server/meal-nutrition.mjs`, `server/chat-result.mjs`, and `server/reviews.mjs` validate outputs before showing or storing them. `lib/chat-context.ts` and `lib/reviews.ts` build context from device records. |

## Operating settings

- Start the API with `npm run api`. Use `HOST=127.0.0.1` for a same-machine browser preview. A phone on the local network needs a reachable API host and port. The web default is `http://localhost:8787`. A deployed app should set `EXPO_PUBLIC_API_URL` explicitly and rebuild after changing it.
- The API uses `PORT`, `HOST`, `CORS_ORIGINS` and `DATABASE_PATH` from the server environment. See [the environment example](../.env.example) and [model routing](ai-model-routing.md) for provider model overrides and logging flags.
- Back up the server SQLite database together with its separate AI key secret or key file. Device activity lives separately and does not follow the account to another device. Rehearse restoring with a separate API and test profile before relying on a backup.

## Review of main at `2b1661b`

| Severity | Evidence at the reviewed revision | Change or next step |
| --- | --- | --- |
| Medium | AI route limits in `server/api.mjs` used the submitted bearer string before looking up the session. Different sessions used different buckets, and arbitrary well-formed tokens could consume limiter entries. | Authenticate before processing AI requests and share a bucket across the account's valid sessions. Retain the 30-per-minute allowance and the existing separate network-address limit for account and key verification. |
| Medium | CORS in `server/api.mjs` withheld response headers for unapproved origins, while request processing still reached write and key verification handlers. | Reject unapproved browser write origins before processing. Supply exact deployed browser origins in `CORS_ORIGINS` per the README. Native clients may omit the origin. |
| Low | `server/rate-limit.mjs` swept all caller entries on every request. | Reuse valid entries in place and reclaim expired entries when admitting a new key at capacity. Both limiters remain process-local. |
| Medium, deployment-dependent | Browser session storage and device-local activity participate in the privacy boundary. Password hashing is synchronous, and provider verification and inference consume remote quota. Multi-instance gateways require additional shared limits. | Keep the API behind HTTPS, use an exact origin allowlist, protect the SQLite file and its encryption key, and review database restore and gateway controls before a public release. |
| Medium, applicable to AI flows | User text and logs enter model prompts. Structured validation and user approval constrain actions, but outputs may be incorrect or misleading, especially around nutrition and health. | Keep provider payloads out of logs and retain approval and validation for every proposed change. Evaluate the actual configured providers and account for sensitive data leaving the device when a user requests AI features. |

## Follow-up findings and review coverage

| Priority | Finding and evidence | Result |
| --- | --- | --- |
| Medium, confirmed | The approval modules each retained full plan data in a separate unbounded process map for up to ten minutes. There was no entry capacity across onboarding, profile edits, and coach revisions. | A shared 512-entry store expires tickets, bounds retention, and preserves scope and single use. `tests/plan-approval.test.mjs` checks capacity, expiry, ownership and cross-route isolation. A stale or evicted preview returns the existing 409 error. |
| High review priority, confirmed dependency match | The npm audit reported one critical transitive Windows tooling entry (`cross-spawn`), nine high, and 19 moderate entries. `expo-router` also depends on an affected URL-decoding package. These are dependency findings with separate exposure paths. | Validate fixes with a compatible Expo toolchain, especially Windows build commands and deep-link handling. The entries do not establish an exploitable first-party route. [Windows tooling advisory](https://github.com/advisories/GHSA-w3gc-668g-rf8f) · [Router dependency advisory](https://github.com/advisories/GHSA-qr28-fpjm-wq7f) |
| Medium, confirmed tooling check | The online Expo SDK 57 alignment check reported six outdated patch versions under the current lockfile. | Recheck `expo`, `expo-constants`, `expo-image-picker`, `expo-linking`, `expo-router`, and `expo-splash-screen` after any SDK dependency update. Lint, typecheck, tests and exports can pass even when the alignment check fails. |

The starting PR commit `989bc8b` had 141 tracked paths. Run `git ls-tree -r --name-only 989bc8b` for the inventory.

| Paths | Review and verification |
| --- | --- |
| `server/` (18), `shared/` (6) | Traced account and provider boundaries, rate limits, plan approvals, validation, model prompts and result handling. HTTP tests run on loopback with in-memory SQLite and mocked providers. |
| `lib/` (20), `src/` (16), `components/` (30) | Mapped the session and device-persistence paths, tab entry points, onboarding, logging and approval. Tests exercise domain and storage behavior. Native permissions, camera quality, visual layout and the interaction of every platform-specific picker were outside runtime verification. |
| Root (11), `.github/` (1), `docs/` (4), `tests/` (26), `assets/` (9) | Checked setup and release config, lockfile and CI commands, docs and test inventory. First-party logic and package metadata were reviewed. Font and image internals, dependency implementations and provider capabilities were outside detailed verification. |

Use `npm run check` and `npm run export` before reviewing a release. Exports verify bundling. Rehearse on a real device with a test account before releasing. This change requires no schema migration or provider-key rotation. A revert restores the prior route limits and browser-origin behavior. [Expo SDK 57 compatibility reference](https://docs.expo.dev/versions/v57.0.0/)
