# Architecture

## Engines (single orchestration contract)

- **Primary:** Chrome MV3 extension (`extension/`) — runs on the user's browser,
  in-page, with user consent. Persisted stage in `chrome.storage.local.journey_v1`.
- **Optional:** server Playwright (`src/lib/automation.ts`) — gated behind
  `ENABLE_SERVER_AUTOMATION=true`. Both engines consume the **same stage names
  and transition rules** from `src/shared/state-machine.ts` and persist to
  `journey_state` (server) / `journey_v1` (extension). They never run at the
  same time: the start API refuses `409 already_running`.

```
┌────────────┐  runtime msgs   ┌──────────────────┐
│ popup.js   │ ◄────────────► │ background.js     │  vault decrypt (memory only)
│ (module)   │                │ (service worker)  │
└─────┬──────┘                └────────┬─────────┘
      │ chrome.storage                 │ getCredentials
      ▼                                ▼
┌─────────────────────────────────────────────────┐
│ content.js  (+ engine.js stage machine,         │
│               otp.js parser, panel/OTP console) │
└──────────────────────┬──────────────────────────┘
                       │ same-origin fetch (dashboard only)
                       ▼
┌─────────────────────────────────────────────────┐
│ Next.js API  (withAuth on every data route)     │
│  /api/auth/*  /api/credentials  /api/webfile/*  │
│  /api/automation/*  /api/journey                │
│  Drizzle → PostgreSQL                           │
└─────────────────────────────────────────────────┘
```

## Extension message protocol (typed by convention)

| Message | Direction | Payload | Response |
|---|---|---|---|
| `getStorage` / `setStorage` | popup/content → bg | `{keys}` / `{data}` | `{success,data}` |
| `addLog` / `getLogs` / `clearLogs` | any → bg | `{level,message}` | `{success,logs[]}` |
| `getCredentials` | content → bg | `{profile}` | `{ok,email,password,name}` — plaintext only in-flight |
| `startFullAuto` / `stop` / `togglePanel` | popup → content | — | `{ok}` |

## Storage schema (extension)

- Profiles: `p{n}Name`, `p{n}Email`, `p{n}PassEnc` (vault), `p{n}File{0..3}{Name,Data,Type}`
- Settings: `speedMode`, `uploadDelay`, `preferredDate`, `payMethod`, `payAccount`,
  `autoAdvance`, `autoPopup`, `autoFill`, `autoPay`, `soundAlert`, `monthSweep`
- Journey: `journey_v1` (stage snapshot), `logs` (ring buffer, 100)
- Legacy keys (`password`, `p{n}Pass`, global `webfile*`) are migrated and removed
  by `migrateLegacySecrets()` / `migrateLegacy()`.

## Server storage layout

```
data/uploads/<ts>_<sanitized>   # webfiles (NOT public)
data/screenshots/<ts>_<name>.png
```
Served only via `GET /api/webfile/download?id=` behind `withAuth`.

## Selector strategy

`src/shared/selectors.ts` is the ordered registry (confidence-scored).
The server runner resolves candidates top-down; the extension mirrors the
same priority order in `content.js` helpers. Failures produce
`SelectorFailure {stage, reason, tried[], at}` for structured logs.

## Reliability

- Retry taxonomy + exponential backoff with jitter: `src/shared/retry.ts`
- `auth` / `duplicate` are **never** retried; duplicates blocked by
  `BOOKED → only IDLE` transition + `idempotencyKey`.
- Cloudflare: detected → `CLOUDFLARE_WAIT` → user solves → resume. Never bypassed.
- Stop/kill: panel Stop button or **Ctrl+Shift+X** sets `STOPPED` even mid-navigation.
