import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { webfiles, automationSettings } from "@/db/schema";
import { eq } from "drizzle-orm";
import { withAuth } from "@/lib/auth";
import { loadDecryptedCredentials } from "../../credentials/route";
import { startAutomation } from "@/lib/automation";
import { corsHeaders, handleOptions } from "@/lib/cors";

export function OPTIONS(req: NextRequest) {
  return handleOptions(req);
}

/**
 * Server Playwright engine is FLAG-GATED: extension-led automation is the
 * single primary orchestration engine. Enable explicitly with
 * ENABLE_SERVER_AUTOMATION=true when you want the headless runner instead.
 */
export const POST = withAuth(async (req: NextRequest) => {
  if (process.env.ENABLE_SERVER_AUTOMATION !== "true") {
    return NextResponse.json(
      {
        error: "server_automation_disabled",
        message: "Extension-led engine is primary. Set ENABLE_SERVER_AUTOMATION=true to opt in.",
      },
      { status: 409, headers: corsHeaders() },
    );
  }

  try {
    const body = await req.json().catch(() => ({}));
    const credentialId = Number(body?.credentialId ?? 1);
    const webfileId = Number(body?.webfileId ?? 1);

    const creds = await loadDecryptedCredentials();
    if (!creds || credentialId !== 1) {
      return NextResponse.json(
        { error: "credentials_missing", message: "Save credentials first" },
        { status: 400, headers: corsHeaders() },
      );
    }

    const files = await db.select().from(webfiles).where(eq(webfiles.id, webfileId));
    if (!files.length) {
      return NextResponse.json(
        { error: "webfile_missing", message: "Upload a webfile first" },
        { status: 400, headers: corsHeaders() },
      );
    }

    // Duplicate-booking guard: refuse if a run is already active.
    const settings = await db.select().from(automationSettings).where(eq(automationSettings.id, 1));
    if (settings[0]?.isRunning) {
      return NextResponse.json(
        { error: "already_running", message: "A server run is already active" },
        { status: 409, headers: corsHeaders() },
      );
    }

    startAutomation(creds, { filePath: files[0].filePath }).catch((err) => {
      console.error("server automation error:", err instanceof Error ? err.message : err);
    });

    return NextResponse.json({ success: true, engine: "server-playwright" }, { headers: corsHeaders() });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "start_failed";
    return NextResponse.json({ error: msg }, { status: 500, headers: corsHeaders() });
  }
});
