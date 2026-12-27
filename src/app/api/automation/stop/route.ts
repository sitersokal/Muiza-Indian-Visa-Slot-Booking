import { NextRequest } from "next/server";
import { withAuth } from "@/lib/auth";
import { stopAutomation } from "@/lib/automation";
import { corsHeaders, handleOptions } from "@/lib/cors";
import { NextResponse } from "next/server";

export function OPTIONS(req: NextRequest) {
  return handleOptions(req);
}

export const POST = withAuth(async (_req: NextRequest) => {
  try {
    await stopAutomation();
    return NextResponse.json({ success: true }, { headers: corsHeaders() });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "stop_failed";
    return NextResponse.json({ error: msg }, { status: 500, headers: corsHeaders() });
  }
});
