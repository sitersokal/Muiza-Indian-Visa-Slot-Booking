import { NextRequest, NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { db } from "@/db";
import { automationSettings } from "@/db/schema";
import { eq } from "drizzle-orm";
import { corsHeaders, handleOptions } from "@/lib/cors";

export function OPTIONS(req: NextRequest) {
  return handleOptions(req);
}

export const GET = withAuth(async (_req: NextRequest) => {
  try {
    const settings = await db.select().from(automationSettings).where(eq(automationSettings.id, 1));
    return NextResponse.json(settings[0] || null, { headers: corsHeaders() });
  } catch {
    return NextResponse.json({ error: "fetch_failed" }, { status: 500, headers: corsHeaders() });
  }
});

export const POST = withAuth(async (req: NextRequest) => {
  try {
    const body = await req.json().catch(() => ({}));
    const data = {
      retryInterval: clamp(body?.retryInterval, 1, 300, 5),
      maxRetries: clamp(body?.maxRetries, 1, 10000, 1000),
      headless: typeof body?.headless === "boolean" ? body.headless : true,
      preferredDate: typeof body?.preferredDate === "string" ? body.preferredDate.slice(0, 50) : null,
      preferredTimeRange:
        typeof body?.preferredTimeRange === "string" ? body.preferredTimeRange.slice(0, 50) : null,
      autoProceedToPayment:
        typeof body?.autoProceedToPayment === "boolean" ? body.autoProceedToPayment : true,
      updatedAt: new Date(),
    };

    const existing = await db.select({ id: automationSettings.id }).from(automationSettings).where(eq(automationSettings.id, 1));
    if (existing.length > 0) {
      await db.update(automationSettings).set(data).where(eq(automationSettings.id, 1));
    } else {
      await db.insert(automationSettings).values({ id: 1, ...data });
    }
    return NextResponse.json({ success: true }, { headers: corsHeaders() });
  } catch {
    return NextResponse.json({ error: "save_failed" }, { status: 500, headers: corsHeaders() });
  }
});

function clamp(v: unknown, min: number, max: number, fallback: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}
