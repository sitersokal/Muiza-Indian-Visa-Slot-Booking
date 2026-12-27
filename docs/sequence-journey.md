# Sequence — booking journey (extension-led)

```mermaid
sequenceDiagram
  participant U as User
  participant P as Popup
  participant B as Background (vault)
  participant C as Content script (IVAC page)
  participant E as Engine (journey_v1)
  participant IV as IVAC site

  U->>P: Save profile (name/email/password)
  P->>B: savePassword() AES-GCM (non-extractable key)
  B-->>P: stored as p{n}PassEnc (plaintext deleted)

  U->>P: Open IVAC & Auto Login
  P->>C: autoLoginPending + navigate
  C->>B: getCredentials {profile}
  B-->>C: {email,password} (in-memory only)
  C->>IV: fill credentials + submit

  U->>C: Start Full Journey
  C->>E: setStage(SCANNING)
  loop date hunt (no reload)
    C->>IV: scan available dates
    C->>IV: click date → Continue Booking
    alt confirmation prompt
      C->>E: CONFIRMATION_REQUIRED
      C->>IV: auto-advance (Save/Continue/OK)
    else cloudflare challenge
      C->>E: CLOUDFLARE_WAIT
      U->>C: solve challenge manually
      C->>E: SCANNING (resume)
    else payment page
      C->>E: PAYMENT_HANDOFF
      C->>IV: select fixed method + pay click
      alt OTP required
        C->>E: OTP_REQUIRED
        C->>U: sound + notification
        U->>C: type OTP (console) + Fill on page
        C->>IV: submit OTP
      end
    else slot booked
      C->>E: BOOKED (idempotencyKey set)
      C->>U: success alert + invoice
    end
  end

  Note over C,E: page reload → engine resumes from journey_v1
  Note over C: Kill switch Ctrl+Shift+X → STOPPED anytime
```

Server engine (optional, `ENABLE_SERVER_AUTOMATION=true`) follows the same
stage names via `src/shared/state-machine.ts` and persists to `journey_state`;
the two engines are mutually exclusive (`409 already_running`).
