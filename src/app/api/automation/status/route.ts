import { NextRequest, NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { getAutomationStatus } from "@/lib/automation";
import { db } from "@/db";
import { automationSettings } from "@/db/schema";
import { eq } from "drizzle-orm";
import { corsHeaders, handleOptions } from "@/lib/cors";

export function OPTIONS(req: NextRequest) {
  return handleOptions(req);
}

export const GET = withAuth(async (_req: NextRequest) => {
  try {
    const status = getAutomationStatus();
    const settings = await db.select().from(automationSettings).where(eq(automationSettings.id, 1));
    return NextResponse.json(
      {
        isRunning: status.isRunning,
        dbStatus: settings[0]?.isRunning ?? false,
        engine: process.env.ENABLE_SERVER_AUTOMATION === "true" ? "server-playwright" : "extension-primary",
        settings: settings[0] || null,
      },
      { headers: corsHeaders() },
    );
  } catch {
    return NextResponse.json({ error: "status_failed" }, { status: 500, headers: corsHeaders() });
  }
});
