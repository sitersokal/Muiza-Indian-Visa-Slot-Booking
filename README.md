# Madness Black Muiza — Indian Visa Slot Booking

Full-stack appointment booking assistant: **Next.js + PostgreSQL/Drizzle** dashboard,
**Chrome MV3 extension (primary engine)**, and an optional flag-gated **Playwright** server runner.

> Independent tool. Not affiliated with IVAC / Government of India.
> Respects site terms: no CAPTCHA/Cloudflare bypass, no rate-limit evasion,
> OTP and final payment confirmation stay with the user.

## Quick start

```bash
cp .env.example .env          # fill DASHBOARD_TOKEN + ENCRYPTION_KEY (required in prod)
npm install
npx drizzle-kit push          # create tables
npx next dev                  # dashboard on :3000
```

Production:

```bash
npx next build && npx next start
```

## Extension (primary engine)

```bash
# 1. chrome://extensions/ → Developer mode → Load unpacked → select extension/
# 2. Open the extension popup:
#      - create profile (name + email + password → stored encrypted in vault)
#      - choose up to 4 webfiles per profile
#      - set payment method preference (bKash/Nagad/Bangla QR/Rocket/Card)
# 3. On appointment.ivacbd.com the floating panel appears.
#      - "Open IVAC & Auto Login"  → navigates + fills credentials
#      - "Start Full Journey"      → login → popups → date hunt → upload → payment
#      - OTP console (6 boxes)     → paste/type OTP manually, "Fill OTP on page"
#      - Kill switch: Ctrl+Shift+X  (or the Stop button) works mid-navigation
```

Repackage the ZIP for distribution: the dashboard `/extension` page links
`/api/extension/download`.

## Security model (summary)

| Concern | Implementation |
|---|---|
| Dashboard auth | `DASHBOARD_TOKEN` → HMAC session cookie (24h) or `Authorization: Bearer` |
| Passwords at rest (server) | AES-256-GCM (`enc:v1:…`), key from `ENCRYPTION_KEY` |
| Passwords at rest (extension) | AES-GCM with **non-extractable** WebCrypto key in IndexedDB (`extension/vault.js`); plaintext deleted on migration |
| Credentials API | `GET /api/credentials` returns **id + email only**, auth required |
| CORS | Deny-by-default; only origins in `ALLOWED_ORIGINS` |
| Uploads/screenshots | `data/uploads`, `data/screenshots` (outside `public/`), served via auth'd route with `sanitizeFilename` + `safeJoin` |
| Logs | Redacted (emails masked, `password/otp/pin=` stripped) |
| Server Playwright | Off by default (`ENABLE_SERVER_AUTOMATION=false`); extension is the single primary engine |

See `docs/threat-model.md`.

## Architecture & docs

- `docs/architecture.md` — components, message protocol, orchestration contract
- `docs/sequence-journey.md` — booking journey sequence diagram
- `docs/threat-model.md` — assets, adversaries, mitigations, residual risk
- `docs/runbook.md` — operations, recovery, kill switch
- `docs/feature-matrix.md` — competitive matrix (Slot Hunter benchmark vs this app)
- `docs/api-tests.http` — HTTP test collection (REST Client / Postman-importable)

## State machine

Stages (shared by extension engine + server + DB `journey_state`):
`IDLE → LOGIN_REQUIRED → CLOUDFLARE_WAIT → SCANNING → DATE_SELECTED →
CONFIRMATION_REQUIRED → PAYMENT_HANDOFF → (OTP_REQUIRED) → BOOKED`,
plus `FAILED_RETRYABLE`, `FAILED_FINAL`, `PAUSED`, `STOPPED`.
Defined in `src/shared/state-machine.ts`, mirrored by `extension/engine.js`.

## Tests

```bash
npx vitest run       # unit: state machine, retry/backoff, OTP parser,
                     # selector registry, filename sanitizer, crypto,
                     # extension otp, API auth pipeline
npx playwright test  # integration: real extension vs LOCAL mock flow
                     # (login-failed, Cloudflare-present, OTP-present,
                     #  no-slot backoff, happy-path + duplicate guard)
npx tsc --noEmit     # typecheck
npx next build       # build
```

CI (`.github/workflows/ci.yml`) runs typecheck + tests + build + a secret scan.

## Feature matrix

See `docs/feature-matrix.md` — compares public capabilities of the commercial
benchmark product ("Slot Hunter", black-box) against this app, with
implemented / planned status. We match or exceed on: profile folders,
journey state machine + resume, OTP console, payment method assist with
manual confirmation, kill switch, structured logs, tests, and we are
strictly safer (no CAPTCHA bypass, no plaintext secrets, no wildcard CORS).
