import { pgTable, serial, varchar, text, timestamp, integer, boolean, jsonb, uniqueIndex } from "drizzle-orm/pg-core";

export const credentials = pgTable("credentials", {
  id: serial("id").primaryKey(),
  email: varchar("email", { length: 255 }).notNull(),
  /** AES-256-GCM ciphertext (enc:v1:...) — never plaintext. */
  password: varchar("password", { length: 2048 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
});

export const webfiles = pgTable("webfiles", {
  id: serial("id").primaryKey(),
  filename: varchar("filename", { length: 255 }).notNull(),
  /** Sanitized basename only; resolved under data/uploads at read time. */
  filePath: varchar("file_path", { length: 500 }).notNull(),
  fileType: varchar("file_type", { length: 100 }).notNull(),
  fileSize: integer("file_size").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

export const automationLogs = pgTable("automation_logs", {
  id: serial("id").primaryKey(),
  level: varchar("level", { length: 20 }).notNull(),
  message: text("message").notNull(),
  details: jsonb("details"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

export const bookingAttempts = pgTable("booking_attempts", {
  id: serial("id").primaryKey(),
  status: varchar("status", { length: 50 }).notNull(),
  date: varchar("date", { length: 50 }),
  time: varchar("time", { length: 50 }),
  message: text("message"),
  screenshotPath: varchar("screenshot_path", { length: 500 }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

export const automationSettings = pgTable("automation_settings", {
  id: serial("id").primaryKey(),
  isRunning: boolean("is_running").default(false),
  retryInterval: integer("retry_interval").default(5),
  maxRetries: integer("max_retries").default(1000),
  headless: boolean("headless").default(true),
  preferredDate: varchar("preferred_date", { length: 50 }),
  preferredTimeRange: varchar("preferred_time_range", { length: 50 }),
  autoProceedToPayment: boolean("auto_proceed_to_payment").default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
});

/**
 * Persisted journey state — resume contract for both engines
 * (extension primary, server Playwright flag-gated).
 */
export const journeyState = pgTable(
  "journey_state",
  {
    id: serial("id").primaryKey(),
    profileId: varchar("profile_id", { length: 64 }).notNull().default("default"),
    stage: varchar("stage", { length: 40 }).notNull().default("IDLE"),
    attempt: integer("attempt").notNull().default(0),
    cycle: integer("cycle").notNull().default(0),
    datesFound: integer("dates_found").notNull().default(0),
    nextRetryAt: integer("next_retry_at"),
    lastError: text("last_error"),
    idempotencyKey: varchar("idempotency_key", { length: 128 }),
    payload: jsonb("payload"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
  },
  (t) => [uniqueIndex("journey_state_profile_uq").on(t.profileId)],
);
