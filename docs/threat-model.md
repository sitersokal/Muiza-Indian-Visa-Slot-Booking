# Threat model

## Assets
1. Applicant credentials (email/password) — high impact.
2. Payment preference data (account number, optional PIN) — high impact.
3. Webfile documents (passport/applicant PDFs) — PII, high impact.
4. Booking session integrity (no duplicate payments/bookings).
5. Dashboard availability & audit logs.

## Adversaries / failure modes
- **Device thief / malware** with filesystem access to browser profile.
- **Network attacker** (MITM) on dashboard/API.
- **Curious third party** with access to the server DB or backups.
- **Site changes / heavy load** causing duplicate submissions (availability risk).
- ** Insider misuse** of unauthenticated endpoints (historically: `GET /api/credentials`).

## Mitigations (implemented)
| Threat | Control |
|---|---|
| Credential exfiltration from extension storage | AES-256-GCM vault with **non-extractable** key (IndexedDB); plaintext deleted; content scripts never read storage — they receive creds ephemerally via background message |
| Credential exfiltration from server DB | AES-256-GCM at rest (`enc:v1:`), key from `ENCRYPTION_KEY` (required in production); decrypt only in server memory when a run starts |
| Unauthenticated API access | `withAuth` on every data route; HMAC cookie or Bearer token; 503 in production if `DASHBOARD_TOKEN` unset |
| Credential over-exposure | `GET /api/credentials` returns id+email only; passwords never serialized |
| CORS abuse | Deny-by-default; explicit `ALLOWED_ORIGINS` allow-list; no `*` |
| Path traversal / hostile filenames | `sanitizeFilename` + `safeJoin`; uploads outside `public/`; auth'd download |
| Log leakage | Redaction of emails and `password/otp/pin` values |
| Duplicate booking / double pay | State machine: `BOOKED` can only reset to `IDLE`; idempotency key; pay-button click caps |
| CAPTCHA/Cloudflare abuse | Detect → wait → hand control to user. Never bypassed (also protects against ToS violations) |
| OTP interception | OTP stays manual by default; console assists entry only. No SMS/email reading |
| Card data storage | Never stored. Payment: method preference + account number only; final confirm manual |

## Residual risks (accepted & documented)
- A fully compromised device can capture keystrokes/passwords (out of scope for an extension).
- IVAC UI changes can break selectors → mitigated by registry + failure logs, not eliminated.
- Optional payment PIN convenience trades security for speed — user opt-in, local only.
- Server Playwright runs with stored secrets — that is why it is **off by default**.

## Explicit non-goals
- No Cloudflare/Turnstile/CAPTCHA solving, no `debugger` permission, no MAIN-world
  injection (content scripts are isolated world only), no wildcard permissions,
  no unauthenticated credential endpoints.
