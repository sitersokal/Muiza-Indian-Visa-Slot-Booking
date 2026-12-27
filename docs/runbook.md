# Runbook

## Daily operation
1. Dashboard: set `DASHBOARD_TOKEN` + `ENCRYPTION_KEY` (see `.env.example`).
2. Extension: create/rename profiles, save logins (encrypted), choose 4 webfiles,
   set preferred date + payment method.
3. On IVAC: `Open IVAC & Auto Login` → manual OTP if asked → `Start Full Journey`.
4. Watch the **status rail**: Stage / Next action / Next retry / Cloudflare / Payment.

## Kill switch (works mid-navigation)
- Panel **Stop** button, or
- Keyboard: **Ctrl+Shift+X** on the IVAC tab.
Both set stage `STOPPED`, clear `journeyActive`, and cancel loops.

## Recovery scenarios
| Symptom | Action |
|---|---|
| Journey interrupted by reload | Extension auto-resumes (`journey_v1` stage ≠ IDLE/terminal). If not, press Start again. |
| Cloudflare challenge | Stage shows `CLOUDFLARE_WAIT`. Solve it manually; automation resumes automatically. |
| OTP screen | Stage `OTP_REQUIRED` + sound/notification. Type OTP in the OTP console (or on page), press `Fill OTP on page`. |
| "Already BOOKED" refusal | Duplicate guard. Reset via engine (`IVACEngine.reset()`) or complete/abandon the booking in the portal first. |
| Server runner stuck | `POST /api/automation/stop`; check `data/screenshots` and `/api/automation/logs`. |
| Upload rejected | Raise Upload Delay to 3s; use Manual Upload File 1-4 buttons. |
| Dashboard 401 | Log in again with `DASHBOARD_TOKEN`. |
| Dashboard 503 `auth_not_configured` | Set `DASHBOARD_TOKEN` env and restart (production blocks unauthenticated by design). |

## Data & privacy
- Webfiles: `data/uploads/` — delete after appointment.
- Logs: ring buffer of 100 entries in extension; server logs redacted.
- To wipe extension data: `chrome://extensions` → Remove, then delete site data
  for the extension origin (IndexedDB `ivac_vault` + storage.local).

## Deploy checklist
- [ ] `DASHBOARD_TOKEN` set (long random)
- [ ] `ENCRYPTION_KEY` set (32-byte base64)
- [ ] `ENABLE_SERVER_AUTOMATION` left `false` unless intentionally used
- [ ] `ALLOWED_ORIGINS` empty unless a real cross-origin client exists
- [ ] `npx drizzle-kit push` applied
- [ ] `npx vitest run` + `npx tsc --noEmit` + `npx next build` green
- [ ] HTTPS at the edge; cookies `secure` in production (automatic)
