import { NextRequest, NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { db } from "@/db";
import { automationLogs } from "@/db/schema";
import { desc } from "drizzle-orm";
import { corsHeaders, handleOptions } from "@/lib/cors";

export function OPTIONS(req: NextRequest) {
  return handleOptions(req);
}

/** Redacts obvious secrets from log lines before they leave the server. */
function redact(message: string): string {
  return message
    .replace(/(password|passwd|pwd|otp|pin)\s*[:=]\s*\S+/gi, "$1=[redacted]")
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-z]{2,}/gi, (m) => {
      const [u, d] = m.split("@");
      return `${u.slice(0, 2)}***@${d}`;
    });
}

export const GET = withAuth(async (_req: NextRequest) => {
  try {
    const logs = await db.select().from(automationLogs).orderBy(desc(automationLogs.createdAt)).limit(200);
    const safe = logs.map((l) => ({
      id: l.id,
      level: l.level,
      message: redact(l.message),
      details: l.details ?? null,
      createdAt: l.createdAt,
    }));
    return NextResponse.json(safe, { headers: corsHeaders() });
  } catch {
    return NextResponse.json({ error: "fetch_failed" }, { status: 500, headers: corsHeaders() });
  }
});
