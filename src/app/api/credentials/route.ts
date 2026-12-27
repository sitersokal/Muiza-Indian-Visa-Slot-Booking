import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { credentials } from "@/db/schema";
import { eq } from "drizzle-orm";
import { withAuth } from "@/lib/auth";
import { encryptSecret, isEncrypted } from "@/lib/crypto";
import { corsHeaders, handleOptions } from "@/lib/cors";

export function OPTIONS(req: NextRequest) {
  return handleOptions(req);
}

/**
 * GET — returns id + email ONLY. Password never leaves the server.
 */
export const GET = withAuth(async (_req: NextRequest) => {
  try {
    const rows = await db.select({ id: credentials.id, email: credentials.email }).from(credentials);
    return NextResponse.json(rows, { headers: corsHeaders() });
  } catch {
    return NextResponse.json({ error: "fetch_failed" }, { status: 500, headers: corsHeaders() });
  }
});

/**
 * POST — upsert credentials. Password is encrypted (AES-256-GCM) at rest.
 */
export const POST = withAuth(async (req: NextRequest) => {
  try {
    const body = await req.json();
    const email = typeof body?.email === "string" ? body.email.trim() : "";
    const password = typeof body?.password === "string" ? body.password : "";

    if (!email || !password) {
      return NextResponse.json(
        { error: "email_and_password_required" },
        { status: 400, headers: corsHeaders() },
      );
    }
    if (password.length > 512) {
      return NextResponse.json({ error: "password_too_long" }, { status: 400, headers: corsHeaders() });
    }

    const encrypted = encryptSecret(password);
    const existing = await db.select({ id: credentials.id }).from(credentials).where(eq(credentials.id, 1));

    if (existing.length > 0) {
      await db
        .update(credentials)
        .set({ email, password: encrypted, updatedAt: new Date() })
        .where(eq(credentials.id, 1));
    } else {
      await db.insert(credentials).values({ email, password: encrypted });
    }

    return NextResponse.json(
      { success: true, message: "credentials_saved_encrypted" },
      { headers: corsHeaders() },
    );
  } catch {
    return NextResponse.json({ error: "save_failed" }, { status: 500, headers: corsHeaders() });
  }
});

/** Exported for the automation runner: decrypts only in server memory. */
export async function loadDecryptedCredentials(): Promise<{ email: string; password: string } | null> {
  const rows = await db.select().from(credentials).where(eq(credentials.id, 1));
  if (!rows.length) return null;
  const stored = rows[0].password;
  return { email: rows[0].email, password: isEncrypted(stored) ? (await import("@/lib/crypto")).decryptSecret(stored) : stored };
}
