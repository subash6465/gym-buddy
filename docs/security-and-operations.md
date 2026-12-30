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

## Review of main at `2b1661b`

| Severity | Evidence at the reviewed revision | Change or next step |
| --- | --- | --- |
| Medium | AI route limits in `server/api.mjs` used the submitted bearer string before looking up the session. Different sessions used different buckets, and arbitrary well-formed tokens could consume limiter entries. | Authenticate before processing AI requests and share a bucket across the account's valid sessions. Retain the 30-per-minute allowance and the existing separate network-address limit for account and key verification. |
| Medium | CORS in `server/api.mjs` withheld response headers for unapproved origins, while request processing still reached write and key verification handlers. | Reject unapproved browser write origins before processing. Supply exact deployed browser origins in `CORS_ORIGINS` per the README. Native clients may omit the origin. |
| Low | `server/rate-limit.mjs` swept all caller entries on every request. | Reuse valid entries in place and reclaim expired entries when admitting a new key at capacity. Both limiters remain process-local. |
| Medium, deployment-dependent | Browser session storage and device-local activity participate in the privacy boundary. Password hashing is synchronous, and provider verification and inference consume remote quota. Multi-instance gateways require additional shared limits. | Keep the API behind HTTPS, use an exact origin allowlist, protect the SQLite file and its encryption key, and review database restore and gateway controls before a public release. |
| Medium, applicable to AI flows | User text and logs enter model prompts. Structured validation and user approval constrain actions, but outputs may be incorrect or misleading, especially around nutrition and health. | Keep provider payloads out of logs and retain approval and validation for every proposed change. Evaluate the actual configured providers and account for sensitive data leaving the device when a user requests AI features. |

The review inventoried all 140 tracked paths. It covered the account and inference request paths, session and provider-key storage, rate limits, local persistence, plan and chat approvals, config and release scripts, CI and related tests. Screen and component inventory was used to trace onboarding, logging, previews and approval. It did not establish native-device behavior, clinical validity, or provider quality. Assets and dependency internals were outside detailed inspection.

Use `npm run check` and `npm run export` before reviewing a release. Exports verify bundling. Rehearse on a real device with a test account before releasing. This change requires no schema migration or provider-key rotation. A revert restores the prior route limits and browser-origin behavior. [Expo SDK 57 compatibility reference](https://docs.expo.dev/versions/v57.0.0/)
