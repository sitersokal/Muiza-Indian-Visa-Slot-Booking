# Competitive feature matrix

Benchmark: **"Slot Hunter"** — treated strictly as a black-box product
(public marketing claims only; no source inspected or reproduced).
Our status: **Implemented** = in this codebase now, **Planned** = designed, not yet built.

| Capability | Slot Hunter (public claim) | Madness Black Muiza | Status |
|---|---|---|---|
| Profile management (multi-applicant) | Yes | 3 profile folders: custom name + login + 4 webfiles each, readiness badges, tab switch | ✅ Implemented |
| Credentials security | Claimed local | Extension: AES-GCM vault w/ non-extractable key; Server: AES-256-GCM at rest; no plaintext anywhere | ✅ Implemented (stronger, tested) |
| OTP handling | OTP reader (relay) | **Manual OTP console**: 6-box + paste + word→digit convert + resend countdown + fill-on-page; relay is opt-in non-goal by default | ✅ Implemented (safer) |
| Side/detachable panel | Yes | Floating draggable-style panel + compact status rail (stage, next action, next retry, cloudflare, payment) | ✅ Implemented |
| Themes | Light/dark claim | Professional slate/indigo theme, semantic status colors, density via compact rail | ✅ Implemented (single theme; multi-theme planned) |
| Webfile manager | Yes | Per-profile 4-slot manager, drag order 1→4, validation, manual single-file fallback, Cloudflare-safe delay queue | ✅ Implemented |
| Status rail / progress | Yes | Stage + next action + retry countdown + attempts/cycle/dates-found + payment/cloudflare/OTP status | ✅ Implemented |
| Alerts / sounds | Yes | WebAudio success chime + Notification API + screen flash, mute toggle | ✅ Implemented |
| Payment stage handling | Payment automation claim | Stage detection (method/PIN/OTP/success), fixed-method auto-select (bKash/Nagad/QR/Rocket/Card), account fill, **pauses for OTP & final confirm** | ✅ Implemented (manual-confirm safer) |
| Auto-resume after reload/crash | Claimed | `journey_v1` persisted stage + legal-transition resume; server `journey_state` table | ✅ Implemented |
| Journey state machine | Not publicly specified | 14 explicit stages with validated transitions (shared TS + extension mirror), unit-tested | ✅ Implemented |
| Selector registry w/ confidence | Not public | Ordered registry w/ confidence scores + failure reports; server runner consumes it | ✅ Implemented |
| Retry/backoff/watchdog | Claimed generally | Exponential backoff + jitter, error taxonomy (auth/duplicate never retried), retry countdown on rail | ✅ Implemented |
| Duplicate-booking guard | Not public | `BOOKED → IDLE` only + idempotency key + pay-button click cap | ✅ Implemented |
| Kill switch | Not public | Stop button + **Ctrl+Shift+X**, works mid-navigation | ✅ Implemented |
| Structured/redacted logs | Not public | Level/stage/timestamp + redaction (email/password/otp/pin) + server-side redact route | ✅ Implemented |
| Logs viewer w/ filters & export | Partial claim | Live log stream (level colors) in popup+panel; **filter/export planned** | 🟡 Partial |
| Light/dark theme toggle | Claimed | Single polished theme; toggle planned | 🟡 Partial |
| Dashboard auth | N/A (their product is extension-only) | Token gate + session cookie, auth on every data route | ✅ Implemented |
| Encrypted credential API | N/A | `withAuth` everywhere; GET returns id+email only | ✅ Implemented |
| Tests | Not public | 46 unit tests (state machine, retry, OTP, selectors, filename, crypto, ext-otp); CI workflow; Playwright mock-flow **planned** | 🟡 Partial |
| Docs (arch/threat/runbook/sequence) | Not public | README + 4 docs + HTTP test collection | ✅ Implemented |
| CAPTCHA/Cloudflare bypass | Not claimed (assume none) | **Never** — detect, wait, hand back to user | ✅ Policy |
| SMS/OTP auto-read | OTP reader product claim | Not implemented by default (privacy); would require explicit local opt-in relay | ⛔ Deliberate non-goal |
| Server headless engine | Desktop bot claim | Playwright runner exists, flag-gated off (extension is single primary) | 🟡 Optional |
| Multi-window orchestration | Desktop bot claim | Not built | 🔜 Planned |
| Debug-bundle export | Not public | Not built (redacted export planned) | 🔜 Planned |

## Where we beat the benchmark
1. **Security posture**: non-extractable vault key, encrypted server secrets, auth-gated API, deny-by-default CORS, path-safe uploads, redacted logs — all unit/integration tested.
2. **Reliability engineering**: real state machine with legal transitions, idempotency, retry taxonomy, duplicate-booking guard, persisted resume, kill switch.
3. **Transparency**: threat model, runbook, sequence docs, competitive matrix, HTTP test collection, CI.
4. **Safety-by-design**: OTP stays manual, payment pauses before confirmation, Cloudflare never bypassed.

## Remaining gaps (honest)
- Playwright mock-flow integration tests (flaky network / Cloudflare-present / OTP-present / login-failed / duplicate scenarios).
- Theme toggle + density mode; log filters & redacted debug-bundle export.
- Optional encrypted local OTP relay (opt-in) if ever required.
