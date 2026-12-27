import { NextRequest, NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { db } from "@/db";
import { bookingAttempts } from "@/db/schema";
import { desc } from "drizzle-orm";
import { corsHeaders, handleOptions } from "@/lib/cors";

export function OPTIONS(req: NextRequest) {
  return handleOptions(req);
}

export const GET = withAuth(async (_req: NextRequest) => {
  try {
    const attempts = await db.select().from(bookingAttempts).orderBy(desc(bookingAttempts.createdAt)).limit(100);
    return NextResponse.json(attempts, { headers: corsHeaders() });
  } catch {
    return NextResponse.json({ error: "fetch_failed" }, { status: 500, headers: corsHeaders() });
  }
});
